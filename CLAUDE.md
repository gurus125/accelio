# Accelio — instructions for Claude Code

Read this whole file before doing any work. It records decisions the founder has already made.

## Product (decided)

Accelio is a **free billing counter for salons and beauty parlours that brings customers back on WhatsApp and proves the money it recovered.**

- Target: independent men's/unisex salons and shop-based beauty parlours in India, 2–6 staff, a few hundred regulars, currently using a paper register. NOT chains, NOT restaurants, NOT other segments yet.
- The codebase is still named "Reelo" — rename all user-facing text to "Accelio" (Reelo is an unrelated competitor).
- Core loop: staff bill the customer in Accelio (phone-number first) → visit is logged → Accelio learns each customer's return cycle per service → due customers get a WhatsApp reminder → return visits are measured against a hold-back group → owner sees ₹ recovered.
- Plans (updated by the founder, Nov 2026): Free (billing counter with unlimited customers, day-end report, share bills from your own WhatsApp) · ₹699/month "Starter" (WhatsApp bills, reminders, daily owner WhatsApp digest, money-back report; 1,000 WhatsApp messages included) · ₹1,299/month "Growth" (wallet/stamps, slow-day and festival offers, staff accounts; 2,000 messages included). Extra WhatsApp messages via paid top-ups. Numbers live in `src/lib/billing/plans.ts`.

## Out of scope — do not build

Inventory, payroll, appointment calendar, multi-branch, customer-facing app, marketplace, cross-business loyalty, AI chatbots/auto-replies, new business segments. Leave existing leads widget, Razorpay billing and team code in place but do not extend them unless a milestone says so.

## Stack and engineering rules

- Next.js 15 App Router (React 19) + TypeScript + Tailwind + Supabase (Postgres, Auth, RLS). Deployed on Vercel. Keep this stack; no rewrites. (Upgraded from 14 on 10 Dec 2026 for security fixes; page `params`/`searchParams`, `cookies()` and `headers()` are async.)
- Every schema change = a NEW file in `supabase/migrations/` (next number in sequence), idempotent (`if not exists`, `create or replace`, `drop policy if exists` + `create policy`). Never edit old migrations.
- Every new business-owned table: `business_id` column, RLS enabled, policies using `public.is_business_member(business_id)` / `public.is_business_owner(business_id)`, indexes on `business_id` and common filters.
- Never commit secrets. `.env.local` is gitignored; add any new variable to `.env.example` with an empty value and document it in README.
- Store timestamps in UTC; all business logic that depends on "today", hours or dates must use the business timezone (default `Asia/Kolkata`), never the server's local time.
- Phones: always normalise to `+91XXXXXXXXXX` (10-digit Indian mobile) before saving or matching — manual entry, import, billing and WhatsApp webhooks must use one shared function.
- Queries that can exceed 1,000 rows must paginate or aggregate in SQL (Supabase API caps responses at 1,000 rows).
- UI must work fast on a cheap Android phone: large tap targets, mobile-first, Hindi/English labels where shown to staff.
- Pure logic goes in `src/lib/**` without Supabase imports so it can be unit-tested. Add tests for new logic (existing pattern in `scripts/*-tests.ts`; adding `vitest` is allowed).
- You cannot reach the live Supabase project, WhatsApp or OpenAI from the cloud. Do NOT try to apply migrations or call live services. List migrations the founder must apply in each PR.

## Workflow for every milestone

1. Create a branch `milestone-N-short-name` from `main`.
2. Commit in small, clearly described steps.
3. Before opening the PR run: `npm ci`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run budget` (page size limit), and all test scripts. All must pass. The same checks run in GitHub Actions (`.github/workflows/ci.yml`) on every PR.
4. Open a PR (do not merge) with: what changed, migrations to apply (in order), new env variables, how to test manually, and anything you could not verify.
5. Update the checklist in this file (tick done items) in the same PR.

## Known bugs from the audit (13 Nov 2026)

1. New signups get stuck: nothing inserts the owner's `business_members` row, but all RLS/queries require it.
2. WhatsApp: no template configured → app sends free-form text, which WhatsApp only allows within 24h of the customer's last message. Only one template with 2 variables is supported.
3. `whatsapp_connections.phone_number_id` is not unique across businesses (one business could send as another; inbound replies could be misrouted).
4. Import saves history as `event_type = 'other'`; the opportunity engine only counts `'visit'`, so imported customers are never flagged.
5. No consent / opt-out for customers (only leads). No STOP handling on inbound messages.
6. Manual customer entry stores phone as typed; import stores `+91…` → duplicates.
7. `listCustomers` / `listEventsForBusiness` and analytics load all rows without pagination (1,000-row cap).
8. `customers.status` is a manual dropdown, separate from the computed engine.
9. Date logic uses server local time (`recurring-schedules`, `automations/safety.ts` "today"); 2 recommendation tests fail outside UTC.
10. `WHATSAPP_APP_SECRET` optional → webhook accepts unsigned requests; make it required in production.
11. Both `next.config.js` (ESM syntax in .js) and `next.config.mjs` exist — keep one.
12. Vercel cron runs every 10 minutes; Hobby plan only allows daily crons — document and make the scheduler work with an external cron too.

## Milestones (do them in order, one PR each)

### Milestone 1 — Pilot blockers
- [x] Owner membership: migration with trigger on `businesses` insert creating the owner `business_members` row + backfill for existing businesses without one.
- [x] Shared phone normaliser used everywhere; migration to normalise existing phones and a report (not auto-merge) of duplicates.
- [x] Import creates a real `visit` event for the last visit date (with service if provided); keep summary note.
- [x] Customer consent fields (`whatsapp_consent`, `consent_source`, `consent_at`, `opted_out_at`); inbound STOP/UNSUBSCRIBE sets opt-out; all sends and automations skip opted-out / non-consented customers.
- [x] Unique `phone_number_id` across active connections.
- [x] Pagination / SQL aggregation for customer, event and analytics queries.
- [x] Business-timezone date helpers; fix recurring schedules and daily caps; all tests pass in any TZ.
- [x] Customer status derived from the engine (remove manual dropdown or make it a separate "tag").
- [x] Webhook signature required when `NODE_ENV=production`; single next.config; rename Reelo → Accelio in UI.

### Milestone 2 — WhatsApp templates done properly
- [x] `message_templates` table (name, category: marketing/utility, language, body with variables, status) seeded with: return reminder, offer, feedback/review request, WhatsApp bill, owner daily digest.
- [x] Send logic: free-form only inside the 24h customer service window, otherwise an approved template with mapped variables. AI drafts may only fill template variables.
- [x] Parlour "discreet" mode: reminders never name the service.
- [x] Hindi, English and Hinglish versions.

### Milestone 3 — Billing counter (the core new feature)
- [x] Business type (salon / parlour / unisex) with preset service price lists and default return days (e.g. haircut 28, beard 10, colour 45, threading 18, waxing 25, facial 30); owner can edit.
- [x] Billing screen: phone search (match after 4 digits, or name) → existing customer card (last visit, usual services, wallet, stamps, preferred staff, notes) → one-tap usual services; new customer needs only name (+ gender for parlour/unisex); "Guest" bill without a number.
- [x] Bill: line items, staff per item, discount, payment mode (cash/UPI/card), total. Tables `bills`, `bill_items`. Each saved bill creates the visit event(s) used by the engine.
- [x] Day-end report: total sales, cash vs UPI vs card, sales per staff, top services, new vs returning customers.
- [x] Target: repeat-customer bill in ~10 seconds, new customer ~20 seconds.

### Milestone 4 — Customer benefits
- [x] WhatsApp bill (utility template) after each bill, with a "Get reminders and offers? Yes/No" button that records consent.
- [x] Wallet cashback (owner sets ₹ per visit and expiry days) applied at billing; expiry reminder.
- [x] Stamp card (owner sets "Nth visit free/discount"); progress shown on the WhatsApp bill.
- [x] Customer notes / service history (e.g. colour shade) on the customer card.

### Milestone 5 — Owner on WhatsApp
- [x] Daily morning digest to the owner's number: customers due today and estimated ₹; reply/button to approve sending reminders.
- [x] Evening summary: visits today, customers who returned after reminders, ₹.
- [x] "Fill my slow day" action: pick a day, offer to due customers.

### Milestone 6 — Proof of money
- [x] Hold-back group: a configurable share (default 20%) of due customers is randomly NOT messaged and recorded.
- [x] Money-back report: return rate messaged vs held back, customers returned, ₹ recovered (labelled "estimated").
- [x] Free "₹ you're losing" check from an imported customer list.

### Founder list (29 Nov 2026): intelligence and app experience

Approved by the founder ("build all 46"). One PR per group, in order.

Engine: trust
- [x] One engine: Opportunities, customer list, dashboard, recommendations and automations read Accelio Intelligence; old rule engine removed.
- [x] Accuracy test (backtest) nightly + `npm run backtest`; shown on Insights.
- [x] Calculate once, read fast: `customer_insights` + `insight_snapshots`, refreshed per bill and nightly; week-over-week trend.
- [x] Data check: double entries, one-date imports, name variants, unknown services; owner fixes stored as `service_aliases`; thin data marked.

Engine: predictions
- [x] Next-visit date range adjusted for season, salary week and usual weekday.
- [x] Early warning signs (longer gaps, smaller bills, low rating, favourite staff gone).
- [x] Customer groups in salon words.
- [x] New customer → second visit nudge timing.
- [x] Staff loyalty risk.

Engine: learning
- [x] Learn what works (message type, language, weekday, time, discount) and best send time.
- [x] Results per group (uplift by segment); skip people who'd come anyway.
- [x] Smart offers (smallest discount that works).
- [x] Message allowance optimiser.

Owner intelligence and trust
- [x] Weekly health score and "what changed".
- [x] 7/30-day forecast.
- [x] Fair staff scorecard.
- [x] Service insights.
- [x] Unusual-day alerts (owner only).
- [x] "Why" and confidence on every number.
- [x] Owner corrections ("moved away", "don't remind").
- [x] Owner question box (rule-based, no AI chatbot).

App experience
- [x] "₹ you're losing" calculator (no file), example salon story, WhatsApp share card, upload check kept, real number on dashboard.
- [x] Photo shot list + permission note, auto app screenshots, light images.
- [x] How-it-works film, how-to video library with en/hi/bn captions, "Watch how" buttons, self re-recording, data-light playback.
- [x] Getting-started checklist, practice bill, first-login tour, "WhatsApp us", /help, printable counter card.
- [x] Cheap-Android audit and fixes, add to home screen, one-hand use, page size budget and loading placeholders.

### GST invoices (founder, 30 Nov 2026: "for paid plans", "build it")
- [x] Settings → GST (regular / composition / none, GSTIN check, legal name, address, prices incl. GST, rate, prefix, per-service rate/SAC).
- [x] Gap-free per-FY numbering, invoice per bill at the counter, B2B GSTIN with IGST for other states, locked invoices, credit-note cancel.
- [x] Print A4 / thermal, WhatsApp share link, invoices list, monthly GST report + CSV for the CA. Paid plans and the free month only.

### Fastest, smoothest billing counter (founder, 30 Nov 2026: "build all")
Targets: regular customer under 8 s, new customer under 15 s, "Saved" under 0.5 s, works with no internet, a double tap never makes two bills.

Step 1: fast
- [x] "Saved" shows at once; GST invoice and prediction update run right after (no page rebuild on save).
- [x] Customer list kept on the phone: search as you type; likely card fetched ahead; "expected today" loads after the screen.
- [x] UPI QR with the amount filled in (Settings → UPI ID).
- [x] Split payment (cash + UPI + card), counted per part in the day report.
- [x] No double bills (`bills.client_ref`); speed test for search on 5,000 customers; tighter page-size limit for /counter.

Step 2: never stops
- [x] Offline billing: bills saved on the phone, sent when back online, real bill time kept; app opens without internet.

Step 3: easiest
- [x] Fix a wrong bill within 10 minutes; weekly bill-time trend; pilot observation guide.

### App navigation and website (founder, 30 Nov 2026)
- [x] App: side menu and page title stay on screen while scrolling; back arrow on detail pages and phone pages outside the bottom tabs; phone "More" as a sheet above the bottom bar.
- [x] Website: clearer story (facts strip, Bill / Remind / See the money, tabbed feature tour with example screens, register vs Accelio), better hero poster, "Start free" on the phone header and a sticky bar, sections never left blank.

### Speed (founder, 30 Nov 2026: "make it fast as much as possible")
- [x] Server region Mumbai (`vercel.json`), one auth check per request, parallel page loads, no auth check on public pages, lighter homepage (lazy video, no blur animations on phones, no prefetch, asset caching).

### Lessons from the reference site (founder, 30 Nov 2026: "build all")
- [x] Website: "Get a free demo" (WhatsApp), pages for men's salons / unisex salons / beauty parlours, real-stories slot (shows nothing until a real story is added).
- [x] Feedback after each visit + Google review request for happy customers; owner alerted on low ratings.
- [x] QR join at the counter + marketing mode for salons that keep their own billing software (repeat upload, quick visit, stale-data guard).
- [x] Packages / prepaid membership (sell, use a session at the counter, balance on the customer card, expiry reminder).

### Security review (founder, 1 Dec 2026: "build")
- [x] Migration 0043: invoices/credit notes closed to anonymous users and checked against the bill; reports never anonymous; packages need a paid line; no cashback above the bill; bills only via create_bill/void_bill; customer stamps/STOP guarded; events/messages tied to their customer's business; WhatsApp connection written only by the server.
- [x] Paid plan taken from Razorpay's subscription, one-time use; failed Razorpay events retried; JOIN welcome limits; STOP ordering; safe sign-in redirect; CSV formula guard; no double WhatsApp bill / owner digest / feedback reply.

### Smart business and customer intelligence (founder, 3 Dec 2026: "build all seven")
- [x] Monthly proof report: page (printable, any month) + WhatsApp on the 1st (new utility template `owner_monthly_report`).
- [x] Win-back ladder for lost regulars (3 tries, then stop; measured against the hold-back group).
- [x] Busy-hours map: quiet slots to fill, quietest day for staff off.
- [x] Money leaks per staff (owner only): discounts, fixed bills, 30%+ off bills vs their usual.
- [x] Family on one number: several people on one phone, each with their own history and reminders.
- [x] Monthly target: Settings, home screen, Insights, evening WhatsApp.
- [x] Why customers are unhappy: low-rating comments grouped into reasons (en/hi/bn keywords, no AI chatbot).

### Roles by department (founder, 4 Dec 2026: "build")
- [x] Menu grouped into Counter / Bring them back / Money & insights / Setup; one access list (`src/lib/auth/page-access.ts`) for menu and page guard.
- [x] Roles owner / manager / counter staff (migration 0046); invite with a role, switch role on Team; managers can run offers.
- [x] Counter staff: counter only (Bill, Day report without staff-wise sales, Help), land on the counter, no customer list; Analytics/Activity moved under Insights; Leads shown only when used.

### Quality pass (founder, 9 Dec 2026: "keep improving, fix the bugs, do testing")
- [x] End-to-end run on the test project as owner, manager and counter staff (signup → onboarding → bills → every page); fixes: new owners land on setup, salon + type saved in one call, "Adding…" blocks a double tap on a new customer, no "WhatsApp not sent" line when WhatsApp isn't connected, Team explains staff logins per plan, role checks on customer/import/lead/inbox actions, staff can open the GST invoice from the counter.

### Security upgrade (founder, 10 Dec 2026: "build")
- [x] Next.js 14.2.35 → 15.5.29 and React 19 (critical/high advisories only fixed in 15.5+); Sentry 8 → 11 with all data collection off; PostCSS patched; xlsx 0.20.3 from SheetJS's CDN; npm audit 46 → 5 (all in ESLint, dev-only).

### Smart offers and Accelio's mind (founder, 13–20 Dec 2026: "build this properly", "business intelligence should be very best")
- [x] Offer planner: studies sales, prices, customer rhythm and groups, quiet days/hours, bought-together services, fading services, price changes, festivals, discount learning and past offer results; 8 offer kinds; smallest discount that works; ₹ net of discount to people coming anyway; one offer per customer; guardrails (consent, cooldown, deal-seekers, coming anyway, owner blocks); en/hi/hinglish/bn lines; discreet mode.
- [x] Migration 0047: `smart_offers`, `smart_offer_members` (offered vs held back), `smart_offer_results()`; prepare = server re-plan + hold-back + campaign to review; results feed the next plans.
- [x] Accelio's plan for this week (ranked moves across reminders, offers, staff, price, target, quiet days) on `/offers` and Home; `/offers` page; menu "Smart offers" (old "Offers" now "Campaigns").
- [x] Website page `/smart-offers` with a live example from a sample salon run through the real engine.

### Business intelligence, round 2 (founder, 20 Dec 2026: "keep improving accelio business intelligence")
- [x] Why sales moved (exact split: returning visits, new customers, average bill), growth levers sized in ₹ a month, what-if sliders, keeping new customers by month, top-customer concentration (Insights).
- [x] Accelio's advice on every customer page; sales-down move and biggest lever in Accelio's plan; gold regulars never get a discount offer.

### Business intelligence, round 3: right from day one (founder, 27 Dec 2026: "keep improving accelio business intelligence")
- [x] Every customer has a ₹ value even with no bill (register import, quick visit): own bills, register, salon's bills for the service, price list, usual bill, standard price; basis shown. Imported customers now get reminders and count in ₹ at risk.
- [x] Engine knows where a salon's real data starts and a warm-up (45 days men's salon, 60 parlour/unisex; again after a break of 45+ days in the bills): customers are existing (anyone in the register) / new / unknown; only new ones get second-visit nudges, offers, "first visit" thanks and new-customer counts. Groups "From your register" and "First bill on Accelio" (migration 0048).
- [x] Day-by-day numbers use real days only (sales bridge, health, what-if, growth ideas, forecast, weekdays, service trends, new-customer cohorts, monthly report); "What Accelio knows so far" card on Insights with ready-on dates; real dashboard number from the register on day one.
- [x] Offer results say how sure they are and count the cost of each kind of offer the way its plan did ("Worked" / "Promising, not proven" / "Cost more than it earned"); a past result counts by its smaller group when planning the next offer.
- [x] Independent review of the round: 10 findings fixed in the same PR (register one-timers in new-customer figures, double counting with uploads, long closures, parlour warm-up, offer costs per kind, monthly report caveat without the full analysis).

### Business intelligence, round 4, and a multi-page website (founder, 28 Dec 2026: "keep improving accelio business intelligence and make it multiple page website with a lot of marketing claims, how accelio works, animations, explanations")
- [x] Where customers are being lost (Insights, owner only): after one staff member, one service, the busiest days or a discount, compared with similar customers; "Clear" / "Worth watching" / "No place stands out"; a clear one joins Accelio's plan.
- [x] The forecast checks itself: each morning's 7-day forecast is kept and compared a week later; the card shows how close it was; a steady lean is corrected part of the way. No migration (kept in `insight_snapshots.summary`).
- [x] Forecast counts every visit in the days ahead (it counted each customer once), follows services that never share a day one by one, and "staff needed" goes by the last 12 weeks and never exceeds the team.
- [x] Website pages: `/how-it-works`, `/features` and three feature pages, `/intelligence` (live examples from the real engine), `/why-accelio`, `/faq`, `/trust`; menu, footer, homepage links, sitemap and robots.txt.
- [x] Every website claim has a reason and takes its numbers from the product's constants (`src/lib/marketing/claims.ts`); tests fail if they drift or if a page uses a word Accelio can't back up. No invented customer counts, testimonials or promises.
- [x] Scroll animations in CSS only (transform/opacity, off for reduced motion, nothing hidden without JavaScript).

### Admin panel and tagline (founder, 29 Dec 2026: "build the accelio admin panel to manage accelio from backend", tagline "Accelerate your business")
- [x] `/admin` for Accelio staff (migration 0049): roles owner / support / viewer, first admin from `PLATFORM_ADMIN_EMAILS`, admins managed in the panel; every change in an audit log.
- [x] Overview, salons (search, filters, CSV), salon page (plan, free messages, free month, suspend, automations, analysis, notes), users (block login), plans & payments, WhatsApp, system health, platform settings (announcement in every app, emergency WhatsApp stop), audit log.
- [x] Suspension and the WhatsApp stop enforced in the WhatsApp client; suspended salons see a notice in the app.
- [x] Tagline "Accelerate your business": page titles, homepage, footer, login/signup, app description, logo files with the tagline in `public/brand`.

### CI (founder, 30 Dec 2026: "build the ci pipeline")
- [x] GitHub Actions (`.github/workflows/ci.yml`): on every pull request and push to `main`: `npm ci`, type check, lint, all tests in four time zones, build, page size budget. No secrets needed; deployment stays with Vercel.

### Later (do not start without founder approval)
Register photo import (AI vision), referrals, birthdays, season campaigns, booking link, direct billing-software integrations.
