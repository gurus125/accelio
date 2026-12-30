# Accelio

> **Going live?** Follow [docs/LAUNCH.md](docs/LAUNCH.md): Supabase, Vercel, the scheduler, Meta WhatsApp, Razorpay, error alerts, and the go-live and pilot checklists.

A customer marketing assistant for local businesses. This repo currently
contains **Phase 1** (a frontend prototype on mock data), **Phase 2** (a
clean, scalable technical foundation), **Phase 3** (real Supabase Auth),
**Phase 4** (a real, per-business customer database in Supabase Postgres with
Row Level Security), and **Phase 5** (CSV/Excel customer import with column
mapping, validation, and duplicate detection).

## Tech stack

- Next.js 15 (App Router, React 19) + TypeScript
- Tailwind CSS
- Hand-authored shadcn/ui-style primitives in `src/components/ui/` (the
  shadcn CLI needs npm registry access, unavailable in the sandbox this was
  built in — see below)
- lucide-react icons
- Supabase (`@supabase/supabase-js`, `@supabase/ssr`) — connection only, no
  schema yet

## Getting started

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Milestone 1 — pilot blockers (what changed)

- **Signup:** creating a business now also creates the owner's
  `business_members` row (DB trigger), so new signups aren't locked out.
- **Phones:** one normaliser (`src/lib/phone.ts`) stores every number as
  `+91XXXXXXXXXX` — manual entry, import, leads, webhook, everything.
  Customers → shows a report of possible duplicates / invalid numbers
  (nothing is merged automatically).
- **Import:** the last-visit date becomes a real `visit` event (plus an
  optional "Last Service" column), so imported customers are flagged as due.
- **Consent:** customers have `whatsapp_consent` / `consent_source` /
  `consent_at` / `opted_out_at`. Replying STOP / UNSUBSCRIBE / बंद opts
  out, START opts back in. Manual sends, campaigns, automations and
  recommendations skip anyone opted out or without recorded consent.
- **WhatsApp:** a `phone_number_id` can be connected to only one business.
  `WHATSAPP_APP_SECRET` is **required** when `NODE_ENV=production`.
- **Lists/analytics** page past Supabase's 1,000-row cap.
- **Time zone:** `businesses.timezone` (default `Asia/Kolkata`) drives
  "today", business hours, daily caps, recurring reminders and analytics.
- **Status** shown for a customer is derived from the opportunity engine;
  the manual dropdown is gone.

Apply migrations `0015`–`0019` in order (SQL Editor or `supabase db push`).

## Billing counter (Milestone 3)

- **Bill** (`/counter`): type 4+ digits of the phone (or 2+ letters of the
  name), tap the customer, tap their usual service (or any service in the
  price list), pick the staff member, optional discount (₹ or %), tap
  Cash / UPI / Card, Save. New customers need a name (+ gender at parlours
  and unisex salons); "Guest bill" needs nothing.
- Each saved bill (`create_bill()` in migration `0021`, atomic) stores the
  bill and its lines and logs one `visit` event per service at the bill's
  timestamp. The opportunity engine counts that as one visit, but learns
  each service's return cycle.
- **Settings → Services & prices**: business type (salon / parlour /
  unisex) with preset price lists; price and "comes back in (days)" per
  service. Return days feed the reminder engine (`service_baselines`).
  **Settings → Staff for bills**: names only, no login needed.
- **Day report** (`/reports/day`): total sales, cash vs UPI vs card, sales
  per staff, top services, new vs returning customers, for any day in the
  business's time zone (aggregated in SQL by `day_end_report()`).

## Proof of money (Milestone 6)

- **Hold-back group:** when customers become due, a random 20% (owner can
  choose 0/10/20/30%, on the Money back page) are **not** reminded for that
  visit cycle. The choice is stable (a hash of business + customer + last
  visit) and stored in `reminder_assignments` the first time it's seen. It
  never changes, and the next visit is a fresh draw. Held-back customers
  are left out of the morning digest, reminder automations, reminder
  campaigns, Fill my slow day and today's recommendations. A manual "due"
  reminder to them is refused with an explanation.
- **Money back** (`/reports/money-back`, owner only): return rate of
  reminded vs held-back customers within 30 days, customers returned and
  their ₹, and **estimated ₹ recovered** = (difference in return rates) ×
  customers reminded × average return-visit spend. It's labelled
  estimated, with a warning while groups are under 20. Aggregated in SQL
  (`money_back_report()`, migration `0024`).
- **Security hardening** (migration `0025`): internal database functions
  (template seeding, trigger functions) can no longer be called over the
  API, and `create_bill` needs a signed-in user.
- **Free "₹ you're losing" check** (`/check`, public): upload an Excel/CSV
  customer list and see the estimated ₹ per month lost to regulars who
  stopped coming. Read in the browser and never uploaded. The same
  estimate shows after an import.

## Owner on WhatsApp (Milestone 5)

Sent to the owner's own number (Settings → Business profile → phone), on
the scheduler tick (`/api/automations/run`):

- **Morning digest (9–11am local):** customers due today (consented, not
  contacted recently) and the estimated ₹, with **Send reminders** /
  **Not today** buttons (`owner_daily_digest` v2). The owner can also reply
  "SEND" / "haan" / "भेजो", or tap the buttons on the dashboard card. Once
  approved, the next tick sends the approved return reminder to each of
  those customers (re-checking consent and recent contact) and confirms
  the count to the owner.
- **Evening summary (8–10pm local):** visits, sales, and customers who came
  back after a reminder with their ₹ (`owner_evening_summary`,
  `owner_day_summary()` in SQL).
- **Fill my slow day** (`/fill-slow-day`, linked from the dashboard): pick
  a day in the next week and an offer. Accelio creates a review-ready offer
  campaign to every customer who'll be due by then.

**The scheduler must tick at least hourly** for the digest and summary
windows to be hit. Vercel's Hobby plan only allows daily crons, so there,
point an external cron (cron-job.org, GitHub Actions, …) at
`GET /api/automations/run` with `Authorization: Bearer $CRON_SECRET` every
10–30 minutes.

## Customer benefits (Milestone 4)

- **WhatsApp bill** after every bill with a customer (Settings → Customer
  rewards, on by default): the `whatsapp_bill` v2 utility template with
  items, total, a stamps/wallet line and "Get reminders and offers?
  Yes / No" buttons. Tapping Yes records consent (`consent_source =
  'billing'`, also undoes an earlier STOP); No withdraws it. Never sent
  after STOP. Needs the v2 bill template approved (Settings → WhatsApp
  templates).
- **Wallet cashback**: owner sets ₹ per visit and expiry days. Each credit
  expires on its own date and is spent soonest-expiring first. The counter
  shows the balance with "use on this bill". A reminder goes out 3 days
  before unused cashback expires (scheduler tick, business hours,
  consented customers, `wallet_expiry` template).
- **Stamp card**: owner sets "reward on visit no. N" and the reward (% or
  ₹ off; 100% = free). The counter shows progress and offers the reward
  on the Nth visit; progress is shown on the WhatsApp bill.
- **Notes & history**: customer notes editable on the counter card, a note
  per bill line (e.g. colour shade), last 5 bills on the card, and full
  service history on the customer profile.

## WhatsApp templates (Milestone 2)

WhatsApp only delivers your own free-form text to a customer who messaged
you in the last 24 hours. Everyone else must get a template WhatsApp has
**approved**. Every send (manual, campaign, automation, test) goes through
one planner, `src/lib/templates/plan.ts`:

1. **Inside the 24h window:** the reviewed text is sent as written.
2. **Otherwise:** the approved template for the message's purpose is sent
   (return reminder, offer, feedback/review request, WhatsApp bill, owner
   daily digest), in the business's language (English / हिन्दी / Hinglish),
   falling back to English. Variables are filled from real data. AI or
   owner text can only fill the offer's `{{3}}` slot; it never replaces the
   approved wording.
3. **Discreet mode** (Settings, on by default for parlours): reminders use a
   template with no service slot, a free-form reminder naming a service is
   refused, and the AI never sees or writes service names.

Templates live in `message_templates` (migration `0020`), seeded for every
business from `src/lib/templates/catalog.ts`, which is the source of truth;
a test keeps the migration in sync. **Settings → WhatsApp templates**
submits them to Meta (needs the WhatsApp Business Account ID on the
connection), refreshes their review status, or lets you mark one approved
if you created it yourself in WhatsApp Manager. The send dialog shows the
exact text that will go out, and why.

## Accelio Intelligence (Insights)

`/insights` (owner only, "Insights" in the menu) shows what the salon's own bills say. The engine is pure TypeScript in `src/lib/intelligence` (tested in `scripts/intelligence-tests.ts`): statistics learned from the salon's bills, not a chatbot.

- **Service knowledge** (`knowledge.ts`): men's salon, parlour and unisex services with normal return ranges, who they're for, which are private (discreet), what goes together, and the spellings staff type ("cutting", "dari", "chul kata", "bhuru", "fesiyal", "rica"…).
- **Learned cycles** (`models.ts`, `engine.ts`): each customer's rhythm per service, blended with this salon's measured cycle once 5+ customers repeat a service (else the owner's return days in Settings, else the standard). Gives a due window, not a single day.
- **Still with us**: the probability a customer hasn't left, given their visits and how long it's been. Allows for an occasional skipped cycle, and a customer counts as still yours if any of their service rhythms says so.
- **Who to remind today**: ranked by expected extra ₹ = average bill × still-with-us × reminder effect × timing. Skips customers without consent or messaged in the last 7 days. The reminder effect comes from the Money back hold-back group once it has 20+ customers on each side (else 15%).
- **At the counter** (`counter.ts`): when staff pick a customer, an "Accelio suggests" box offers up to 2 one-tap services from the price list: what they're due for ("Due: last time 41 days ago, usually every 40"), what they usually have, or what usually goes with what's on the bill. It never repeats a service already on the bill.
- **Reminders** (`reminders.ts`): the morning digest and the due-for-return / service-reminder automations pick customers with the same engine, ranked by expected ₹. A just-due customer waits up to 3 days for the day before they usually come in; overdue customers never wait. Consent, opt-out, unanswered replies, the 7-day cooldown, the hold-back group and the plan's message limit all still apply. "Fill my slow day" projects customers to the chosen date and prefers people who usually come that weekday.
- **Customer page**: an "Accelio insight" card, e.g. "Usually every 31 days · due in 4 days · 92% still yours", with per-service rhythm.
- **Evening summary**: one extra line from the engine after the summary (slipping regulars by name, tomorrow being a slow day, or how many are due). It's free text, so it reaches the owner only inside their 24-hour WhatsApp window.
- **Learned cycles saved** (migration `0027`, table `service_cycle_stats`): refreshed when the owner opens Insights and each evening, and used by the counter and customer page.
- **Also**: regulars slipping away (with a call button), status mix, this salon's real cycles vs the standard, staff "came back" rate, slow weekdays, yesterday and last-7-days pulse, and services often done together.
- **One engine**: Opportunities, the customer list status, the dashboard, daily recommendations and automations all read Accelio Intelligence (see "Customer opportunity engine" below).
- **Calculated once, read fast** (migration `0032`): each customer's answer is stored in `customer_insights` (status, next-visit range, value, risk, confidence, data flags) and each day's totals in `insight_snapshots`. Screens read these instead of every bill. A customer's row refreshes right after a bill (or a manual visit); imports and the demo salon reset the day's snapshot so the next screen re-runs the full analysis. The scheduler tick (`/api/automations/run`) refreshes every business once a night after 2am local time, including the accuracy test. Consent and "messaged in the last 7 days" are always re-checked live, so a stored answer never sends to someone who opted out.
- **Accuracy test** (`backtest.ts`): every night Accelio pretends it's 60 days ago, predicts, and compares with what happened: share of returners within ±5 days of the predicted date, share inside the predicted range, typical miss, ranking skill and calibration ("when it said 60%, did 60% come?"). Shown on Insights → "How accurate is Accelio?". Run it yourself with `npm run backtest` (simulated salon) or `npm run backtest -- visits.csv` (columns `customer,date,service,amount`; names/phones can be removed). On the 2,000-customer simulated salon: 70% within ±5 days, 87% inside the range, median miss 3 days.
- **Next visit as a range** (`signals.ts`): "Likely 24–30 Nov" on the customer card, moved earlier when a festival or wedding season falls inside it, a little later in the monsoon, onto the 1st when the salon's customers clearly come more in salary week, and onto the customer's usual weekday. Each night's accuracy test compares the adjusted range with the plain one, and the adjustments switch off for a salon where they don't help.
- **Early warning signs**: gaps getting longer, bills getting smaller, a 1–2 rating reply to the feedback request (read from inbound WhatsApp replies like "2" or "2/5"), or the customer's usual staff member is inactive or hasn't worked in 14+ days. Shown on the customer card and in Insights → "Early warning signs".
- **Customer groups in salon words**: Gold regular (top 20% value, 4+ visits), Regular, New (second visit matters), Came once, Big spender who comes rarely, Comes for offers (60%+ of visits had a discount), Slipping away, Probably lost.
- **Second visit**: Accelio learns how soon this salon's new customers come back (median first → second gap, and the share who ever return) and nudges each first-timer a little before that. First-timers in the window are included in reminders even before they're "due"; consent, cooldown and the hold-back group still apply.
- **Staff loyalty risk**: customers who see the same staff member 60%+ of the time. Insights lists them per staff member with ₹ a month, and flags them red when that staff member is inactive or away 14+ days.
- **Learning from what we send** (`learning.ts`, Insights → "What Accelio learned from your messages"):
  - *What works*: share of customers who came back within 14 days after each kind of message, language, weekday, time of day and discount size, smoothed so a few lucky sends can't win. These are observations; the hold-back comparison below measures what the reminder itself adds.
  - *Best send time per customer*: when they usually reply (3+ replies), else the evening before a morning visitor / the morning of an afternoon or evening one, else the time the salon's customers respond to best. Shown on the customer card. Automated reminders wait for it when `SEND_AT_BEST_TIME=true` (only with a scheduler that runs at least hourly; see `.env.example`).
  - *Results per group* (migration `0033` records each customer's group on their hold-back assignment): messaged vs held-back return rate per group once both sides have 20+. A group that comes back just as often without reminders (within 2 points, and half or more return anyway) stops getting them ("Comes back without reminders (measured)"); other groups' expected ₹ uses their own measured effect.
  - *Smart offers*: the smallest discount that brought back about as many customers (90%+) as the best one, suggested next to festival offers; customers likely to come this week anyway are left out of festival offers.
  - *Message allowance*: "Your 640 messages left this month → about ₹38,000 (estimated)". Customers due before month end are ranked by expected ₹; if there are more than messages, automated reminders skip anyone below the cut-off, and Insights shows what a top-up would add.
- **Owner intelligence** (`owner.ts`, `ask.ts`, owner only):
  - *This week's health*: a 0–100 score (sales 30%, regulars still coming 25%, visits, new customers and money at risk 15% each) and "what changed" vs the 4 weeks before: sales, visits, new customers, weekdays that were much busier or quieter, and services up or down 30%+.
  - *Coming days (estimated)*: expected customers and ₹ per day for 7 and 30 days, from each customer's rhythm and chance of still being yours plus the usual new customers per weekday; staff needed from how many customers one person handles on a normal day.
  - *Staff scorecard*: sales, visits, average bill, customers who came back in time (after 5+ such customers), share of visits with an added service (after 20+ visits), regulars.
  - *Your services*: growing or fading (last 3 months vs the 3 before), which first visits bring people back, and what happened after a price change.
  - *Worth a look* (dashboard, Insights and the evening WhatsApp): cash share far below the usual for that weekday on a normal number of bills, discounts far above usual, or a much smaller average bill.
  - *Why and confidence*: every customer card has "Why does Accelio think this?" and a confidence label (High / Fair / Low / Early guess); Insights cards have "Why?"; ₹ predictions say "estimated".
  - *Owner corrections* (migration `0034`, customer page): Moved away (counted as lost, never reminded), Don't remind, Pause 30 days, Comes less often (their expected cycle stretched 1.5×). Undo any time.
  - *Ask Accelio*: type or tap a question ("Who stopped coming this month?", "How busy will next week be?"). Answered from the salon's own data by fixed rules, in English, Hindi, Bengali or Hinglish keywords. No AI service is called.
- **Data check** (`/insights/data-check`, `data-quality.ts`): finds double entries, imports that put one date on most customers, the same service under different names, and names Accelio doesn't recognise. One tap merges names or maps an unknown name to a known service; these fixes are stored as `service_aliases` and applied when reading, so bills are never rewritten. Customers with thin or suspect history are marked "early guess" and an import-date customer is never counted as due.

## Bengali (বাংলা)

- **Customer and owner WhatsApp templates in Bengali** for all 8 templates (reminders, discreet reminder, offer, review, WhatsApp bill with Yes/No buttons, wallet expiry, morning digest with buttons, evening summary). Meta language code `bn`, same template names as English. Migration `0028` allows `bn` and seeds the Bengali drafts for every business.
- Choose **বাংলা (Bengali)** in Settings → WhatsApp templates, then submit the templates to Meta.
- The WhatsApp bill's stamp/wallet line, the owner's "reminders sent" note, and the owner's typed replies (হ্যাঁ / আজ নয়) work in Bengali.
- **Screen language** (Settings → Screen language, migration `0031`): screens are in **English only** by default; the owner can show **Hindi or Bengali next to the English** ("New bill / নতুন বিল"). Labels live in one dictionary, `src/lib/i18n/ui-labels.ts`, and a test fails if a screen label is missing from it. Customer WhatsApp messages keep their own language (Settings → WhatsApp templates).

## "₹ you're losing" calculator

- **30-second calculator** (homepage section `#losing` and the top of `/check`, `src/lib/proof/calculator.ts`): three taps (customers a day, average bill, roughly how many regulars, or "Not sure"), no file, no signup. Shows "about ₹X a month walks away (estimated)", the maths step by step, and what reminders could win back. Conservative assumptions: 1 in 5 regulars drift away in a year without reminders; reminders win back about a quarter.
- **Share on WhatsApp**: makes a 1080×1080 picture of the result and opens the phone's share sheet (falls back to a WhatsApp text link); "Save picture" downloads it. Handy on salon visits.
- **Example salon story**: "A 3-chair parlour in Behala", clearly labelled as an example: regulars and ₹ month by month without and with reminders, with a leaking-bucket picture.
- **Exact check** from an uploaded list stays on `/check` below the calculator (the file never leaves the device).
- **Dashboard (owner)**: until 14 days of bills, a card links to the calculator; after that it shows "From your own bills: 23 regulars are overdue, about ₹9,400 a month (estimated)".

## Help, how-to videos and first-time setup

- **How-to videos** (`src/lib/help/guides.ts`): 10 short guides (25–35 seconds): how Accelio works (also on the homepage), first bill, services/prices/staff, import, connect WhatsApp, morning message and reminders, day report, money back, wallet and stamps, fill a slow day. One data file drives the animated video (`/studio/guide-<id>`), its captions and the written steps.
- **One video, three languages**: captions are WebVTT tracks (`/help/captions/<id>/<en|hi|bn>`), switchable with the player's CC button; nothing is burned in, so there's no separate video per language. Voice-over is optional: `docs/voiceover-scripts.md` has every line in English, हिन्दी and বাংলা.
- **Re-record**: `npm run record:guides` (app running; `BASE_URL`, `GUIDES=first-bill,import` optional) rebuilds every video, poster and the step screenshots (`public/marketing/screens/<en|hi|bn>/`) from the guide data, so they never go out of date after the steps change.
- **Easy on mobile data**: nothing autoplays; only a small poster loads until someone taps play. Videos are 480 px wide, 45–160 KB each.
- **"▶ Watch how"** next to the title on Bill, Settings, Import, Day report, Money back, Fill my slow day and Today, and on empty screens ("No customers yet" → import video).
- **/help** (public): every video with written steps, plus questions and answers, in English, हिन्दी and বাংলা (`?lang=hi`, `?lang=bn`). Linked from the app menu, the website header and footer.
- **Getting started** (dashboard, owner): shop type → prices → staff → first bill → connect WhatsApp → first reminders, with "3 of 6 done" and each step's video. Hides when everything is done.
- **Practice bill**: "Try a practice bill" on the counter (`/counter?practice=1`): any number or name finds a sample customer; nothing is saved, nothing reaches reports.
- **First-login tour**: 5 hints pointing at the real buttons (Bill, today, getting started, Insights, WhatsApp us). Skippable; shown once per phone.
- **"Stuck? WhatsApp us"**: a floating button on every app screen. Set your number in `src/lib/site-config.ts` (`SITE.whatsapp`) or `NEXT_PUBLIC_SUPPORT_WHATSAPP`; without one it links to /help.
- **Printable counter card**: `/help/counter-card`, an A4 sheet "Bill in 10 seconds" in 3 pictures with English/Hindi/Bengali labels and a QR code to the videos.
- **Photos**: `docs/photo-shot-list.md` has the shot list and a permission note in 3 languages. `npm run optimize:photos` turns photos in `public/marketing/photos` into light `.webp` files (1200 px, ~100 KB); the site shows a soft placeholder while they load.

## Free month of reminders

- **Start it**: owners tap "Start my free month" (dashboard or Billing). The subscription becomes Growth in status "trial" (migration `0036`, `src/lib/billing/free-month.ts`). No card or UPI.
- **The 30 days start with the first reminder**, not at signup (WhatsApp setup can take days). If no reminder goes out within 21 days, it ends unused. Until then the card lists what to do first: add regulars with last-visit dates, connect WhatsApp, send the first reminders.
- **Caps**: 300 reminders/offers and 900 WhatsApp messages in all (bills included), so a free month costs us under about ₹500.
- **One free month per business and per WhatsApp number** (`free_month_claims`): a number that already had one with another salon goes straight to Free.
- **Owner updates** on days 7, 14 and 21 ("this week 6 customers came back after reminders: Riya, Ankit, Puja… ₹2,100 (estimated)") and day 25 ("In 25 days Accelio brought back 18 customers, about ₹6,300. Keep it for ₹699 a month: <link>") in the owner's message language, sent by the scheduler between 9am and 9pm (`free_month_updates` records them). They're free text, so they reach the owner inside the 24-hour WhatsApp window; the same results always show on the dashboard and Billing. Set `NEXT_PUBLIC_APP_URL` for the link (Vercel falls back to the production domain).
- **Keep it**: Billing shows the results with "Keep it: Starter" and Growth buttons (normal Razorpay checkout).
- **When it ends unpaid**: the salon is on Free automatically (the billing snapshot treats an ended free month as Free at once; the scheduler also writes it). Billing and every customer stay; reminders stop; nothing is deleted.

## Packages / prepaid membership

- **Settings → Packages** (owner): name, services and sessions ("5 × Facial", or "3 × Haircut + 3 × Beard trim"), price, valid for 1/3/6/12 months. Shows how much the customer saves against the price list. "Stop selling" keeps existing customers' sessions. Migration `0042`.
- **Counter**: on the customer's card, **Sell a package** adds a line at the package price; the customer's **Packages** box shows sessions left with **Use 1 Facial · 3 left** buttons, which add the service at ₹0. Sessions are checked before the bill saves; then `apply_bill_packages()` creates the package or uses the sessions (safe to repeat, e.g. an offline retry). Fixing (cancelling) the bill gives the sessions back or cancels the package sold (trigger on `bills.voided_at`). The practice customer has a sample package to try.
- **Expiry**: a week before a package expires with sessions left, the customer gets the approved "offer" template ("your 5 facials package still has 2 sessions left. Use them before 28 Jan"), once, in business hours, if they agreed to WhatsApp. Expired packages are marked on the next scheduler tick.
- Logic in `src/lib/packages/packages.ts` (tested in `scripts/packages-tests.ts`).

## Salons with their own billing software (marketing mode) and the QR to join

- **Settings → How you bill → "I keep my own billing software"** (`businesses.billing_mode = 'external'`, migration `0041`). The counter page then points to:
  - **Upload visits** (`/visits/upload`): the day's Excel/CSV export from any billing software. Columns are matched automatically (mobile, date, name, service, amount) and remembered on that phone; dates are read day-first (05/06/2026 = 5 June). Every row becomes a visit; new numbers become customers (not yet agreed to WhatsApp). Uploading the same file again adds nothing twice (`customer_events.external_ref`).
  - **Add a visit** (`/visits/new`): number + service in a few seconds.
- **Stale-data guard**: in this mode, reminders (automations) and the owner's morning list wait while the newest visit is more than 36 hours old, so nobody who already came is reminded. The dashboard shows when visits were last added.
- **QR to join** (Settings → QR to join on WhatsApp, printable at `/settings/qr`): opens WhatsApp with "JOIN <salon>" ready. When the customer sends it, the webhook adds them (WhatsApp profile name), records their yes to reminders and offers, checks them in for today in marketing mode, and sends a welcome. No form, so nobody can sign up someone else.
- Logic in `src/lib/marketing-mode/visits.ts` (tested in `scripts/marketing-mode-tests.ts`).

## Feedback and Google reviews

- **Settings → Feedback & Google reviews**: turn it on, paste the Google review link (Google Business Profile → "Ask for reviews"), choose when to ask (1–24 hours after the visit) and which ratings get the link (default 4 and 5). Migration `0040`.
- **Asking**: on each scheduler tick (`runFeedbackRequests`, `src/lib/feedback/jobs.ts`), bills from that many hours ago get the "Feedback / review request" template, only for customers who agreed to WhatsApp and aren't opted out, at most once in 30 days per customer, in business hours. Each request is one `customer_feedback` row (one per bill). It counts toward the plan's WhatsApp messages.
- **Reply**: "5", "4/5", "⭐⭐⭐⭐" or "5 great haircut" is read by the WhatsApp webhook. Happy (≥ the setting): a thank-you with the Google link (a normal message, allowed because they just wrote). 1–2: no link; the owner gets a WhatsApp with the customer's number to call. 3: a thank-you.
- **Report**: /reports/feedback (owner): average, replies, ratings chart, Google links sent, latest replies with a Call button for unhappy ones. Low ratings also feed the "early warning" signs in Insights.

## Website: demo, salon pages, stories

- **"Get a free demo"** buttons (hero, final banner, salon pages) open WhatsApp with a message ready, using `SITE.whatsapp` in `src/lib/site-config.ts` (or `NEXT_PUBLIC_SUPPORT_WHATSAPP`); without a number they go to /contact.
- **Salon-type pages**: `/for/mens-salon`, `/for/unisex-salon`, `/for/beauty-parlour` (content in `src/lib/marketing/segments.ts`; return days come from the counter's presets). Linked from the homepage cards, the menu and the footer.
- **Real stories**: add them to `src/lib/marketing/stories.ts` (with the owner's permission and their money-back numbers, labelled estimated). The homepage section stays hidden while the list is empty. Never invent one.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and every push to `main`:

| Step | Command |
|---|---|
| Install | `npm ci` |
| Type check | `npx tsc --noEmit` |
| Lint | `npm run lint` |
| Tests (every `scripts/*-tests.ts`, four time zones) | `npm test` |
| Build | `npm run build` |
| Page size budget | `npm run budget` |

It needs no secrets. Deployment is still Vercel's: a merge into `main` deploys, and each PR gets a preview. Migrations are still applied by hand in Supabase.

To block merging when a check fails: GitHub → Settings → Branches → add a rule for `main` → "Require status checks to pass before merging" → pick **Checks**.

## Accelio admin panel (migration 0049)

`/admin` is for the people who run Accelio, not for salons. Anyone else gets "not found".

**Getting in:** set `PLATFORM_ADMIN_EMAILS` (your login email) in Vercel, apply migration 0049, sign in, open `/admin`. Add more people at `/admin/admins`.

| Role | Can |
|---|---|
| Owner | everything, including adding admins and the platform switches |
| Support | look at everything; change a salon's plan, extend its free month, give free WhatsApp messages, suspend it, pause its automations, re-run its analysis, add notes, block a login |
| Viewer | look only |

| Page | What it shows / does |
|---|---|
| Overview | salons, active salons, bills today, billing through Accelio, MRR, top-ups, free months, overdue payments, WhatsApp sent and failed, signups and bills per day |
| Salons | search by name, owner email, phone, city or ID; filter by plan and state (billed this week, idle 14 days, free month, overdue, WhatsApp error, suspended, demo); sort; download as CSV |
| Salon page | plan and status, numbers, bills per day, logins, WhatsApp number and templates, top-ups, Razorpay events, failed messages, owner updates, notes, and every admin change to it; actions: plan, free messages, free month, suspend, automations, analysis |
| Users | every login with its salons, last sign-in; block or unblock a login |
| Plans & payments | paid and given plans, Razorpay events (and unprocessed ones), top-ups |
| WhatsApp | connected numbers, template statuses, failed sends (7 days) |
| System health | automation runs and failures, owner updates, salons analysed today, which settings are configured (never their values) |
| Platform settings (owner) | an announcement strip shown in every salon's app; an emergency stop for all WhatsApp sending |
| Admins (owner) | add and remove admins |
| Audit log | every change made from the panel: who, what, when |

How the switches take effect:

- **Suspend a salon:** its app shows "Your Accelio account is paused" instead of the counter, and no WhatsApp leaves its number. Customers and bills are kept.
- **Emergency WhatsApp stop:** every send from every salon is refused until switched back on.
- Both are checked inside the one function that calls WhatsApp (`src/lib/whatsapp/client.ts`). If the check can't run (no service key, migration not applied) sending carries on as before.
- **A plan given by an admin** (Starter or Growth for N days) is not linked to Razorpay. When the days end the salon shows as expired: set it to Free from its page, or they subscribe. A salon paying through Razorpay can't be changed here (change it in Razorpay).
- **Free messages** are added to the current billing month like a top-up (`whatsapp_topups`, pack `admin_credit`, ₹0).

Security: the admin tables have row-level security on with no policies, and the admin database functions can only be called with the service-role key, so no salon can read or call them. Every action re-checks the admin's role and writes to `admin_audit_log`.

## Website pages, claims and worked examples

The website is several pages, each explaining one part of Accelio with animations and worked examples.

| Page | What it is for |
|---|---|
| `/how-it-works` | The whole loop in five steps (bill, learn, remind, return, proof), the owner's two WhatsApp messages a day, and what Accelio knows on day 1, day 14, week 5, day 45 to 60. |
| `/features` | Every feature in one line, grouped like the app's menu, each tagged Free / Paid / Growth. |
| `/features/billing-counter`, `/features/whatsapp-reminders`, `/features/proof-of-money` | One page each, in detail. |
| `/intelligence` | "Accelio's mind": live examples (below). |
| `/why-accelio` | What makes it different, what it will not do, who it is for, and every claim with its reason. |
| `/faq` | 33 questions in six groups, with search-engine data. |
| `/trust` | Consent, STOP, message limits, who sees what, where data is kept. |

Three rules keep it honest, each enforced by a test (`npm test`):

1. **Every claim has a reason and its numbers come from the product.** All claims live in `src/lib/marketing/claims.ts`, each with a "how we can say this", built from the product's own constants (bill-time targets, plan prices and message counts, the 7-day gap, 3 tries, 20% kept aside, warm-up days). Change the product and the website changes; `scripts/claims-tests.ts` fails if they drift, or if any website file uses a word Accelio can't back up (`UNBACKED_WORDS`: "guarantee", "trusted by", "#1"…). The number of automated checks quoted on `/trust` is compared by `scripts/run-tests.js` with the checks that really ran.
2. **Examples are worked out by the real code.** `src/lib/marketing/examples.ts` runs made-up salons through the same functions the app uses, when the page is built: a customer's rhythm, today's due list, the leak finder (on a salon with one hidden pattern it has to find), the forecast check (a simulated salon run week by week, shown with its bad weeks), "what Accelio knows" on day 10, and the money-back sum. WhatsApp messages on the pages are the real templates filled with example names. Where the product sends no reply (after STOP, after the Yes / No buttons) the pages show a note of what Accelio saved, not an invented message. `scripts/website-tests.ts` checks all of it.
3. **No invented proof.** No customer counts, testimonials, percentage promises or awards. Real stories still go in `src/lib/marketing/stories.ts` when there are some.

Other things to know:

- **Animations** are CSS only (`globals.css`, "Website motion"; no library), move only `transform` and `opacity`, and are off for people who ask for reduced motion. An `<InView>` wrapper (`src/components/marketing/motion/in-view.tsx`) starts them when a section is reached. The page is sent with everything visible, so nothing is hidden without JavaScript.
- **Shared pieces**: `src/components/marketing/blocks.tsx` (page shell, hero, bands, claim cards, the loop, WhatsApp chat, FAQ list, page links) and `visuals.tsx` (the 8-second bill, rhythm chart, money-back sum, day report, comparison table).
- **New page?** Add it to `SITE_PAGES` in `src/lib/marketing/site.ts` (sitemap, footer check), to `PUBLIC_EXACT` or `PUBLIC_PREFIXES` in `src/lib/supabase/middleware.ts`, and to the `PUBLIC` list in `scripts/page-budget.mjs`. The website test fails until all three are done.
- `/sitemap.xml` and `/robots.txt` are generated (`src/app/sitemap.ts`, `robots.ts`): the website is open to search engines; the app, private invoice links and the API are not. They use `NEXT_PUBLIC_APP_URL`, else Vercel's production address.

## Speed

**Trying it on your own computer?** `npm run dev` is the *development* mode: the first time you open each page it is built on the spot (5–10 seconds), and the page code isn't minified. That is normal and doesn't happen for real users. To see real speed locally, run:

```bash
npm run preview
```

It builds once (a minute or two) and then every page opens in a fraction of a second, like on Vercel. `npm run dev:turbo` is a faster development mode to try while changing code. Also point `.env.local` at a Supabase project in Mumbai: a database in another region makes every page wait, locally too.

- **Server next to the database, near the users**: `vercel.json` runs the server code in Mumbai (`bom1`). Keep the Supabase project in Mumbai (`ap-south-1`) too; a database in another region adds a long round trip to every query.
- **One login check per page**: `getAuthUser()` / `getCurrentMembership()` (`src/lib/business/queries.ts`) are cached per request, so the layout, the page and its sections share one answer.
- **Pages load their data in parallel** (Settings, Dashboard, customer page): one wait instead of many.
- **Public website pages skip the login check** in the middleware (`isPublicPath`), and website links don't prefetch other pages' code.
- **Website**: the hero video starts only after the page has loaded (never on slow or data-saver connections); blurred background blobs are off on phones; images, posters, videos and icons are cached for a day (`next.config.mjs`).

## Fast counter

- **"Saved" at once.** `saveBill` only saves (one database call, no page rebuild). The counter then calls `finishBill` in the background for the GST invoice and the customer's prediction; the invoice link appears when ready.
- **Search on the phone.** The salon's customers (id, name, phone) are kept in the phone's storage (`use-local-customers.ts`): changes are fetched every 5 minutes and when the app comes back to the front, and everything once a day. Search (`src/lib/counter/local-search.ts`) is instant; until the list is on the phone, the server is asked as before. When one customer matches, their card is fetched before the tap.
- **"Expected today"** loads after the counter is on screen, so opening the counter never waits for predictions.
- **No double bills.** Each bill gets an id on the phone (`bills.client_ref`, migration `0038`); `create_bill` returns the first bill if the same one arrives twice.
- **Split payment** (`payment_mode = 'split'`, `paid_cash/paid_upi/paid_card`): typing one part fills the rest; the day report counts each part under Cash, UPI or Card.
- **UPI QR**: Settings → UPI QR at the counter. Pick UPI (or a split with UPI) and tap "Show UPI QR": a full-screen QR with the amount and salon name filled in (`upiPayLink` in `src/lib/counter/payment.ts`). Payment goes straight to the salon; staff still check it arrived.
- **Speed checks**: `scripts/fast-counter-tests.ts` fails if searching 5,000 customers gets slow; `npm run budget` holds /counter to 175 KB (`BUDGET_COUNTER_KB`).

## Fixing a wrong bill, bill speed and pilot visits

- **Fix a wrong bill**: after saving, "Wrong bill? Fix it" (and "Last bill · Fix it" on the next screen) for 10 minutes. Staff pick what was wrong (service, price, customer, payment); the bill is cancelled and its lines come back to change and save again. `void_bill()` (migration `0039`) keeps the cancelled bill with its reason and undoes everything it did: the visit, wallet money used (given back), cashback (taken back), the stamp, and its GST invoice (cancelled with a credit note, since an issued invoice can't be deleted). Staff: 10 minutes; owner: 24 hours. Reports, the customer card and the owner summary skip cancelled bills; the Day report says how many were fixed. A bill still waiting on the phone (offline) is just taken off the phone.
- **Bill speed goals**: regular customer under 8 s, new under 15 s (`BILL_TARGET_SECONDS`). The Day report shows the last 7 days against the goals and against the week before.
- **"Repeat last visit"** (one tap for what they had last time) and **remembering the staff member** were already on the counter.
- **Pilot visits**: `docs/PILOT-OBSERVATION.md` is a printable sheet for watching staff bill at the first salons.

## Billing without internet

- **Keeps billing when the internet is down.** If the phone is offline, or the server doesn't answer within 8 seconds, the bill is kept on the phone (`accelio.billqueue.v1.<business>` in storage) and the counter shows "Saved on this phone". A banner shows "No internet" and how many bills are waiting.
- **Sent by itself** when the internet is back: every 30 seconds while bills wait, and right away on "Send now". One at a time, oldest first; each keeps the time it was really made (`create_bill(p_billed_at)`, up to 7 days) and its phone id (`client_ref`), so a bill that reached the server on a slow connection is never saved twice.
- **Customers offline**: an existing customer is billed with the name and number kept on the phone (wallet and stamp rewards are hidden until online). A new customer is created first when the bill is sent.
- **If a bill is refused** (e.g. older than 7 days), it stops retrying and shows in red with the reason and a Remove button. If the login has expired, bills keep waiting and staff see "Log in again to send them".
- **The counter opens offline**: `public/sw.js` (registered in production only) keeps the app's files and the last /counter page. On log out the stored page and the customer list are cleared; waiting bills are kept so nothing is lost.
- Logic in `src/lib/counter/offline-queue.ts` (tested in `scripts/offline-counter-tests.ts`); phone side in `src/components/counter/use-bill-queue.ts`.
- Also fixed: the security header blocked the microphone, so the counter's "speak a name" button couldn't work. It now allows the microphone on Accelio's own pages only.

## GST invoices (paid plans)

- **Who gets it**: Starter, Growth and the free month (`planAllowsGst` in `src/lib/gst/queries.ts`). Free salons keep the simple receipt.
- **Set up once**: Settings → GST invoices. Choose *Regular GST* (tax invoice, CGST + SGST), *Composition* (bill of supply, no tax shown) or *Not registered*. Enter the GSTIN (the check digit is verified), legal name and address, whether prices already include GST (usual for salons), the rate (5% default for salon services, confirm with your CA) and the number prefix. Optional per-service rate and SAC code (e.g. products at 18%).
- **Every bill gets one automatically**: saving a bill at the counter issues its invoice (`create_invoice()` in migration `0037`). Numbers are per financial year and never skip or repeat: `INV/26-27/0001`. A business customer can give their GSTIN at the counter; if they're in another state the invoice shows IGST instead of CGST + SGST. If issuing ever takes longer than 2.5 s the bill still saves; open it from the bill later.
- **Can't be edited or deleted** (database trigger). The owner cancels one with a **credit note** (`CN/26-27/0001`) and bills again.
- **Print or share**: `/invoices/[id]` prints on A4 or a 58/80 mm receipt printer and shares a private link on WhatsApp (`/i/[token]`, not indexed, no login needed).
- **For the CA**: `/reports/gst?month=YYYY-MM` shows totals by rate, by SAC, business (B2B) invoices and credit notes; "Download" gives one CSV (`/api/reports/gst`). It is a helper, not a filing.
- Pure logic in `src/lib/gst/{gstin,tax,report}.ts`, tested by `scripts/gst-tests.ts`. Money is kept in paise so totals always add up.

## Easy to use for staff who read little English

- **Their language first** (Settings → Screen language, migration `0035`): with Hindi or Bengali chosen, the owner can show it big with small English underneath ("নতুন বিল" / New bill). English-first stays the default.
- **Simple staff menu** (on by default): staff see only Bill, Customers, Day report and Help, as four big tabs, and open straight on the counter. Owners always see everything.
- **Pictures on every service button** (scissors, beard, colour, spa, facial, threading, nails, bridal), from what Accelio knows about ~100 salon services.
- **Colours mean one thing**: green = Save/done; the save button is green.
- **Saved without reading**: a big ✓, a short chime and a buzz (sound can be turned off on the saved screen).
- **Undo instead of "Are you sure?"**: removing a service from the bill shows "Removed Haircut · Undo" for 10 seconds.
- **Speak to search**: the mic next to the search box uses the phone's own voice typing (Hindi/Bengali/English on Android Chrome); spoken numbers in Bengali or Hindi digits are understood. Hidden where the browser can't do it.
- **Number keypads** for phone, prices and discount; amounts in Indian style (₹1,25,000).
- **Errors in plain words, in their language** ("আগে ক্যাশ, UPI বা কার্ড টিপুন"), with what to do next.
- **Bill time** (`counter_timings`): every bill records how long it took from the first tap to Save (no customer data). The Day report shows "Average bill time: 12 s", with regulars vs new customers against the 10 s / 20 s goals.

## Cheap-Android checks

- **Phone check**: `npm run audit:phone` (app running) opens every main page at 360 px with a 4× slower CPU and slow 3G and writes `docs/phone-audit.md`: sideways scrolling, tap targets under 40 px, text under 12 px, time until usable. `docs/phone-audit-before.md` is the first run, before the fixes.
- **Add to home screen**: `src/app/manifest.ts` + icons in `public/icons`. It opens full-screen, straight to the counter, with "New bill" and "Today" shortcuts. On Android Chrome the dashboard offers an "Add" button (once, dismissible).
- **One-hand use**: the main actions sit at the bottom: the phone menu bar (Bill in the middle), the counter's Save bar, and "WhatsApp us" above the menu bar (hidden on the counter so it never covers Save). All taps are at least 40 px.
- **Page size limit**: `npm run build && npm run budget` adds up each page's first-load JavaScript (gzipped) and fails if a page goes over 260 KB (230 KB for public pages). The Excel reader now loads only when a file is picked, which halved `/check` and `/customers/import`.
- **Loading placeholders**: the counter, customers, opportunities, campaigns and Insights show page-shaped placeholders while loading instead of a blank screen.

## Homepage (photos and videos)

The public homepage (`src/app/page.tsx`, sections in `src/components/marketing/home`) is written for salons and parlours in Kolkata.

- **Shop photos:** drop `mens.jpg`, `unisex.jpg` and `parlour.jpg` (landscape, ~1200 px, under 300 KB) into `public/marketing/photos/`. They replace the illustrations on the next build. Use only photos you have permission to use.
- **Phone videos:** the three looping videos (`public/marketing/videos/*.mp4`, posters in `public/marketing/posters/`) are recorded from scripted scenes in `src/components/marketing/studio` that use the real template texts. To change and re-record them: run `npm run dev`, then `BASE_URL=http://localhost:3000 npm run record:marketing` (needs Playwright with Chromium and `ffmpeg`). You can preview a scene at `/studio/bill`, `/studio/customer-chat` or `/studio/owner`.
- **Prices and limits** on the homepage come from `src/lib/billing/plans.ts`, so they change with the plans.

## Plans, top-ups and company pages

**Billing test mode (development only).** Set `BILLING_TEST_MODE=on` to get a "Test mode: switch plan without payment" card on `/billing`: Free / Starter / Growth in one tap, no Razorpay needed (owner only; it changes only the owner's own business). It is ignored whenever a live Razorpay key (`rzp_live_…`) is set, and must be removed from the environment before launch.

- **Plans** (`src/lib/billing/plans.ts`, the single source for prices and limits): **Free** = the billing counter with unlimited customers (no WhatsApp through Accelio; staff can tap "Share bill on WhatsApp" to send it from their own phone) · **Starter ₹699** = WhatsApp bills, reminders, owner digest, Money back, 1,000 messages/month · **Growth ₹1,299** = adds wallet/stamps, slow-day and festival offers, more staff, 2,000 messages/month. The homepage, the pricing page and the Terms read from it.
- **WhatsApp top-ups** (migration `0030`, Billing page): +200 messages ₹249, +500 ₹549, for the current billing month. Paid through Razorpay one-time orders. The server checks Razorpay's signature before adding messages, and the `order.paid` webhook backs that up. **In Razorpay → Webhooks, also tick `order.paid`.** Top-up rows can't be written from the browser.
- **Pilot salons on a paid plan for free:** set their subscription in SQL, e.g. `update subscriptions set plan_id = 'growth', status = 'active' where business_id = '…';`.
- **Company details**: fill in `src/lib/site-config.ts` (legal name, address, email, phone, WhatsApp, Grievance Officer). The About, Contact, Privacy and Terms pages read from it, and empty fields are hidden. Set `legalReviewed: true` once a lawyer has checked the Privacy Policy and Terms (that removes the draft banner).
- **Customer export**: Customers → "Export CSV" (owners) downloads the salon's customer list.

## Smart owner (migration 0044)

| Feature | Where | How it works |
|---|---|---|
| **Monthly report** | Insights → Monthly report (`/reports/month?m=YYYY-MM`), printable; WhatsApp on the 1st–3rd, morning window | Sales, bills, customers, new vs returning, average bill (each vs last month), ₹ brought back by reminders (**estimated**, from the hold-back comparison), staff, top services, regulars at risk, next 30 days. WhatsApp uses the new utility template `owner_monthly_report` (submit it to Meta from Settings → WhatsApp templates). One per month (`owner_notifications.kind = 'monthly_report'`, `local_date` = first day of the month reported). |
| **Busy hours** | Insights → Busy hours | Bills per weekday and hour over the last 8 weeks, business time zone (`bill_hour_counts`). Shows the quiet 3-hour slots (at least 50% emptier than the busiest hours) with a link to "Fill my slow day", and the quietest day (a good staff day off). Needs 3 weeks and 80 bills. Uploaded visits have no time, so only counter bills count. |
| **Money leaks** (owner only) | Insights → Money leaks; evening WhatsApp on Mondays | Per staff member, last 7 days vs their own 8 weeks before (`staff_day_money`): discount share (flag at ≥ 2× usual, ≥ 8% and ≥ ₹300), fixed bills (≥ 3 and ≥ 2× usual + 1), bills with 30%+ off (≥ 3 and a fifth of their bills). New staff are compared with the team. Every alert says why. |
| **Monthly target** | Settings → Monthly target; home screen, Insights, evening WhatsApp | `businesses.monthly_target`. Shows ₹ done, % of target, ₹ needed per day for the days left (today included), and ahead / on pace / behind against a steady pace. Suggests last month + 10%. Accepts "200000", "2,00,000", "2 lakh", "80k". |

All numbers are aggregated in SQL (`period_summary`, `bill_hour_counts`, `staff_day_money`), so a busy salon never hits the 1,000-row limit. `period_summary` and `staff_day_money` are owner only; none of them can be called without signing in.

## Smart offers and Accelio's plan (migration 0047)

**Smart offers** (`/offers`, owner and manager) studies the salon and decides which offers to run, for whom, at what discount, and what each will earn after the discount:

- **What it studies:** every customer's rhythm and group, spend, the price list, quiet weekdays and hours, services bought together, services growing or fading, price changes, festivals, which discounts worked, and how past smart offers did against customers kept aside.
- **Eight kinds of offer:** win back regulars, second visit, fill a slow day, add-on, bring back a service, festival combo (priced from the price list), thank your best regulars (a gift, no discount) and prepaid packs.
- **Honest ₹:** extra visits the offer causes × bill after discount, minus the discount given to people who'd have come anyway, minus message cost. The smallest discount within 5% of the best is picked; offers that don't pay are dropped. Each customer gets at most one offer at a time; deal-seekers, people coming anyway, customers without consent, messaged in the last 7 days or marked "don't remind" are left out.
- **Prepare:** one tap re-plans on the server, keeps the salon's hold-back share aside (not messaged), records both groups (`smart_offers`, `smart_offer_members`) and creates a WhatsApp campaign the owner reviews before sending. Results (`smart_offer_results()`) compare offered vs kept aside, and feed the next plans.
- **Honest results:** a finished offer is counted the same way it was planned: extra visits × what they paid, minus what the offer gave away for nothing, minus the messages. What it gave away follows the kind of offer: a % off the bill counts the discount used by customers who'd have come anyway; an add-on offer has none; combos, gifts and packs use the plan's own cost per customer. It reads "Worked" only when the two groups are big enough to rule out chance (a likely range for the uplift, `upliftRange`) and it left money; otherwise "Promising, not proven" (e.g. 0 of 3 kept aside came back) or "Cost more than it earned". When the next offer is planned, a past result counts by its smaller group (`evidenceWeight`: 100 offered against 5 kept aside counts as 24, not 100).
- **Accelio's plan for this week** (`src/lib/intelligence/brain.ts`): the week's best moves across reminders, offers, staff whose regulars are drifting, price changes customers didn't accept, the monthly target and quiet days, ranked by ₹ × urgency × confidence. Full list on `/offers`, top 3 on Home.
- **Website:** `/smart-offers` explains it, with a live example from a sample salon (`src/lib/offers/sample-salon.ts`) run through the real engine at build time.

Pure logic: `src/lib/offers/planner.ts`, `src/lib/intelligence/brain.ts` (tests: `scripts/smart-offers-tests.ts`). SQL checks for the migration: `supabase/tests/0047_smart_offers.test.sql` (run against a non-production database; everything is rolled back).

Sending smart offers uses the plan's campaign allowance (Starter 4 a month, Growth 20); on Free the plan is shown and the button links to plans.

## The owner's big questions (Insights, customer page)

Pure logic in `src/lib/intelligence/levers.ts` and `src/lib/intelligence/advice.ts` (tests: `scripts/levers-tests.ts`). No migration.

| Card | Where | What it answers |
|---|---|---|
| **Why sales moved this week** | Insights | Last 7 days vs a usual week (the 4 weeks before), split exactly into regulars coming back, new customers and average bill, each in ₹, with where to act |
| **Where your next ₹ can come from** | Insights | Growth levers sized in ₹ a month from the salon's data: late regulars, first-timers to regulars, add-ons that sell together, the quiet day, ₹20 more per bill; each with how and the maths |
| **What if…** | Insights | Sliders for more returning visits, a bigger bill and more new customers, from the last 90 days |
| **Keeping new customers** | Insights | Share of each month's first-timers who came back (only months with time to return); better / worse / steady |
| **Your most valuable customers** | Insights | The top 20%'s share of sales and which of them are late |
| **Accelio's advice** | Customer page | What to do about this customer now and why: in this week's offer, no offer needed, call a drifting top customer yourself, due now, second visit, probably lost, can't WhatsApp yet |

Accelio's plan for this week also uses them: sales down 10%+ becomes a move with its reasons and best fix; sales up and the biggest lever go under "Good to know" (owner only). Gold regulars are never put in a discount offer; drifting ones get the thank-you gift.

## Right from day one (migration 0048)

A salon's data doesn't start at its first customer. It starts the day the salon began billing in Accelio; before that there is, at most, a register import (one last-visit date per customer, no amounts). The engine now knows this (`src/lib/intelligence/history.ts`, tests: `scripts/day-one-tests.ts`).

| What was wrong | What Accelio does now |
|---|---|
| Register customers have no bill amount, so each was worth ₹0: nobody was suggested for a reminder and "₹ at risk" read ₹0. The same happened to quick visits saved without an amount. | Every customer has a value: their own bills, else their register record (lifetime spend ÷ visits), what this service bills in the salon, the owner's price list, the salon's usual bill, then a standard price. The basis is kept (`ticketBasis`) and shown ("about ₹220 a visit, from your price list"). |
| A customer's first bill in Accelio counted as their first visit. In the first weeks every old regular was "new", could get a "% off your second visit" offer and a "thanks for your first visit" message, and "new customers" counts were inflated for months. | Three kinds of customer (`tenure`): **existing** (anyone in the register, whatever it says about them), **new** (Accelio saw their first visit: first billed after the warm-up), **unknown** (first billed during the warm-up). The warm-up is the first 45 days of bills for a men's salon and 60 for parlours and unisex salons, where a haircut or colour comes round more slowly. Only *new* customers get new-customer nudges, offers and counts. Two honest groups: "From your register" and "First bill on Accelio". |
| Day-by-day numbers averaged over the empty days before the salon started: a 3-week-old salon saw "sales up, biggest reason: new customers", a month a quarter of its real size, and a forecast a third too low. | The daily series starts at the salon's first real day (register dates are not a day's trade) and flags the warm-up days. Sales bridge, health score, what-if, growth ideas, weekday profile, service trends and new-customer cohorts wait until they have enough real days; the forecast goes by what the salon's days have looked like until Accelio knows the regulars. |
| Nothing told a new owner why a card was empty. | **What Accelio knows so far** (Insights): what works today and the date each of the rest becomes ready. The dashboard shows a real "₹ you're losing" number from the register on day one. |

Also:

- The register's visit count counts toward loyalty (12 visits on record is not a one-time visitor) and "regular" means known visits everywhere (dashboard, Insights, evening WhatsApp line, "expected today", AI drafts). Visits and spend Accelio already holds from on or before the register's last-visit date are not added twice (an upload of old bills after an import).
- **A long break in the bills** (more than 45 days: the salon closed, or a trial months before the real start) starts the day-by-day cards again, with their own "ready on" dates, but keeps what Accelio knows about customers. Each stretch of bills has its own warm-up; the card reads "Day N since your bills started again".
- Opportunity cards show the register's visits and spend; a "slowest day" needs four of each weekday and 10% less sales than a usual day.
- The monthly report says "first bills on Accelio" in a salon's first weeks, for any month and without the full analysis loaded. The monthly WhatsApp report's approved template says "new customers" and can't be reworded, so in those months a short note follows it ("most of the 'new' customers are your old customers, billed in Accelio for the first time", en/hi/hinglish/bn).

Migration `0048_day_one_groups.sql` lets hold-back records keep the two new group names; until it is applied the app saves them as "no group" (nothing breaks). No other schema change: imports are recognised by the note they already write.

## Where customers are lost, and a forecast that checks itself (no migration)

Two things an owner can't see from a day report (`src/lib/intelligence/leaks.ts`, `owner.ts`; tests: `scripts/round4-tests.ts`).

| What | How it works |
|---|---|
| **Where customers are being lost** (Insights, owner only) | Every visit old enough to judge gets the same question: did the customer come back within their own usual time after it? (Judging each customer once, by their latest visit, is unfair: kept customers would be judged on recent visits and lost ones on old visits, so a staff member who was on leave would look like a leak.) Visits after one staff member, one service or the busiest days, and new customers' first visits on a discount, are compared with visits in the same two months by customers with a similar number of earlier visits. A staple service (in over 70% of visits) is skipped, as are customers marked "moved away". The bar rises with the number of comparisons made: **Clear** means about a 1 in 100 chance that anything listed is a fluke, **Worth watching** about 1 in 10. ₹ counts only customers who have not been back at all, and is not added to "to win this week". |
| **The forecast checks itself** | Each morning's forecast for the next 7 days is kept with the day's stored answers (`insight_snapshots.summary.forecast7`, as the owner saw it, with any correction in it). A week later it is compared with the customers who came: "expected 61, came 58". The card shows how close it usually is. If the forecast, before any correction, leaned the same way for 3 or more weeks, new forecasts are moved part of the way back (half after 3 checks, about three quarters after 8, never by more than about a quarter). |
| **Every visit in the days ahead** | The forecast used to count each customer once however long the period, so someone who comes every 10 days was one visit in "the next 30 days". It now adds the visits after the next one, and follows a customer service by service when their services never share a day (a beard trim every 10 days, a haircut every month). On two simulated salons the 30-day forecast went from about 74% low to about 18% low. |
| **Staff needed** | Goes by the last 12 weeks (not the salon's whole history) and never asks for more people than the team (the most seen on at least three days). "(all)" marks a day with more customers than the whole team has handled even on its busy days. |

None of this needs a migration: the stored forecast lives in a JSON column that already exists, and answers stored before this read as "nothing yet".

## Roles and the department menu (migration 0046)

The menu is grouped by department, and each person sees only their part. One list, `src/lib/auth/page-access.ts`, drives both the menu (sidebar, phone tabs, "More" sheet) and the page guard (`guardPage()` at the top of each page), so a hidden page is also closed when typed in.

| Section | Pages | Owner | Manager | Counter staff |
|---|---|---|---|---|
| Counter | Home, Bill, Day report, Customers, Invoices | all | all | Bill and Day report only (no staff-wise sales) |
| Bring them back | Smart offers, Due customers, Campaigns, Fill my slow day, Automations, Feedback, Leads | all | Smart offers, Due customers, Campaigns, Feedback, Leads | none |
| Money & insights | Insights (with links to Analytics, Message activity, Data check, GST report), Money back, Monthly report | all | none | none |
| Setup | Team, Plan & payments, Settings, Help | all | Team (view), Help | Help |

- Counter staff land on the counter; their phone has three tabs (Bill, Day report, Help).
- Leads show only once the salon has leads.
- The owner picks the role when inviting, and can switch a person between counter staff and manager on the Team page. Managers count as staff seats.
- Migration 0046: `manager` role, `is_business_manager()` (owner or manager), offers (campaigns) can be created and sent by a manager; everything else that was owner-only stays owner-only. The campaign send, manual WhatsApp send and AI draft APIs refuse counter staff.
- Settings → Screen language no longer has the "simple menu for staff" switch: the role decides.

## Smart customers (migration 0045)

| Feature | Where | How it works |
|---|---|---|
| **Win-back ladder** | Morning digest (owner approves); Insights → Win-back; a line on each customer's page | Each absence (time since the last visit) gets at most 3 tries: the normal reminder, then 14+ days later a small offer (the learned smallest discount, default 10%), then 21+ days later a last offer that says it's the last. Then no more reminders or slow-day offers until they visit again. Regulars (3+ visits) who look "lost" (up to a year away) get the ladder too. Automations only ever send step 1; offers go out only from the owner's digest. Recorded as `win_back_offer` / `win_back_last`; the hold-back group still applies, so the money-back report measures it. No migration needed. |
| **Family on one number** | Counter (customer card → family names, "+ Family member"); customer page | `customers.family_of` points to the number's main customer. Each person has their own visits, rhythm, reminders, wallet, stamps and packages; phone and WhatsApp consent / STOP always follow the main customer (database triggers). Phone lookups (WhatsApp replies, JOIN, imports, uploads, leads, new customer at the counter) match the main customer only. At most one reminder per phone a day, and the 7-day gap and feedback questions are per phone. A feedback reply from the number counts for whoever was asked. The duplicate-phone report ignores families. A main customer with family can't be deleted until the family members are. |
| **Why customers are unhappy** | Reports → Feedback; owner's low-rating WhatsApp | Comments on ratings of 3 or lower are grouped into waiting time, price, staff behaviour, result, cleanliness or something else, by keywords in English, Hinglish, Hindi and Bengali (no AI). Shows counts, the latest comments behind each, and what helps. The low-rating alert to the owner adds "About: waiting time". |

## Security rules (migration 0043)

What the database and server now enforce, whatever a browser sends:

| Area | Rule |
|---|---|
| GST invoices | Only signed-in members (or the server) can issue one; never anonymous. The invoice must match a real, un-cancelled bill of the same salon, the same customer and the bill total (₹1 rounding). Credit notes: owner only. |
| Reports | Day-end, owner day summary and money-back reports can't be called without signing in. |
| Bills | Saved only through the counter (`create_bill`) and fixed only through `void_bill`. A cancelled bill can't be restored or moved to another salon. Cashback is never more than the bill (no cashback on ₹0 bills). |
| Packages | A package is only given when the bill charges its price ("Package: name" line), only on a new bill (up to a day old, for offline bills), one bill at a time. |
| Customers | Staff/owner edits can't change stamps, can't clear a STOP (only the customer's own START or "Yes" can) and can't move a customer to another salon. |
| WhatsApp connect | Only the server writes the connection, after Meta has verified the number. |
| Messages | A message can't be charged to one salon while going to another salon's customer. |
| Paid plans | After checkout the plan is taken from Razorpay's own record (plan, status, and the salon it was created for). Each payment is applied once. A Razorpay event that failed half-way is processed again on Razorpay's retry. |
| QR JOIN | Welcome message once per customer and at most 30 an hour per salon. |
| STOP order | A "yes" (START, JOIN, the bill's Yes button) only counts if it was sent after the customer's last STOP. |
| Sign-in | After login/sign-up the app only goes to a page on this site (no `//other-site` redirects). |
| CSV for the CA | Text that looks like a spreadsheet formula is made plain text. |
| Double sends | The WhatsApp bill goes once per bill; the owner's morning digest and evening summary are claimed before sending; a feedback reply is handled once. |

## Environment variables

`NEXT_PUBLIC_APP_URL` (optional): your public address (e.g. `https://accelio.in`) for links inside WhatsApp messages, and for the website's sitemap, robots.txt and canonical links (Vercel's production address is used when it is not set).

`PLATFORM_ADMIN_EMAILS` (needed for `/admin`): comma-separated login emails that are always admin owners. Add more admins from `/admin/admins`.

`NEXT_PUBLIC_SUPPORT_WHATSAPP` (optional): your support WhatsApp number for the "Stuck? WhatsApp us" button (or set `SITE.whatsapp` in `src/lib/site-config.ts`).

`SEND_AT_BEST_TIME` (optional, `true` or empty): send each automated reminder at the customer's best time of day. Only with a scheduler that runs at least hourly through the day.


Copy `.env.example` to `.env.local` and fill in your own Supabase project's
values (Supabase Dashboard → Project Settings → API):

| Variable | Required? | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Without it, the app runs entirely on Phase 1 mock data — Settings shows "Not configured" instead of "Connected". |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Same as above. |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | Optional | Error alerts via Sentry (same DSN in both). Empty = off: no Sentry code loads. Page crashes, scheduler and webhook failures are reported; customer data isn't sent on purpose. |

All production variables are listed in [docs/LAUNCH.md](docs/LAUNCH.md#2-vercel-hosting).

Once you do set these, also run the Phase 4 migration (see below) — without
it, Supabase is "connected" but the `businesses`/`customers`/`customer_events`
tables don't exist yet and real data pages will error.

Nothing in the codebase hardcodes a URL, key, or secret — `.env.local` is
gitignored, and `.env.example` only ever holds placeholders.

## Verifying the Supabase connection

- Visit `/settings` — the "Database connection" card shows live status
  (Connected / Not configured / Unreachable).
- Or call the health endpoint directly: `GET /api/health` returns
  `{ ok: true, status: "connected", checkedAt }` on success, or a
  `{ ok: false, status, message }` shape with a 503 otherwise.
- The check (`src/lib/supabase/health.ts`) hits Supabase's PostgREST root
  endpoint with the anon key. That endpoint only responds by querying
  Postgres for the schema, so a 200 confirms the whole chain — network →
  Supabase project → database — without requiring any tables to exist.

## Routes

| Route | Description |
| --- | --- |
| `/` | Marketing landing page |
| `/how-it-works`, `/features`, `/features/*`, `/intelligence`, `/why-accelio`, `/faq`, `/trust` | Website pages (see "Website pages, claims and worked examples") |
| `/sitemap.xml`, `/robots.txt` | Generated for search engines |
| `/login` | Login screen (visual only) |
| `/signup` | Signup screen (visual only) |
| `/onboarding` | 4-step onboarding flow |
| `/dashboard` | Main "what should I do today" dashboard |
| `/opportunities` | All customer opportunities, filterable |
| `/customers` | Searchable, filterable customer list |
| `/customers/import` | CSV/Excel customer import wizard (Phase 5) |
| `/customers/[id]` | Customer profile, message composer, history |
| `/campaigns` | Campaign list |
| `/campaigns/new` | 3-step campaign creation flow |
| `/activity` | Communication activity feed + summary |
| `/invoices` | GST invoices by month (paid plans) |
| `/invoices/[id]` | One invoice: print (A4 / receipt printer), WhatsApp, cancel with credit note |
| `/i/[token]` | Customer's copy of an invoice (private link) |
| `/reports/gst` | Monthly GST report + CSV for the CA (owner) |
| `/settings` | Business profile, account (email + log out), WhatsApp, data, notifications, subscription, database connection |
| `/forgot-password` | Request a password reset email |
| `/reset-password` | Set a new password (only reachable via a valid reset link) |
| `/api/health` | Supabase connectivity check (JSON) |
| `/auth/callback` | Exchanges a confirmation/reset email link for a session, then redirects |

Unmatched routes render `src/app/not-found.tsx`; unhandled runtime errors
render `src/app/error.tsx` (both styled to match the rest of the app).

## Project structure

```
src/
  middleware.ts              Route protection + session refresh (runs on every request)
  app/
    (app)/                   Authenticated shell (sidebar + mobile nav)
      loading.tsx             Skeleton shown while a route segment loads
      dashboard/, customers/, opportunities/, campaigns/, activity/, settings/
    api/health/route.ts       Supabase health-check endpoint
    auth/callback/route.ts    Exchanges an email confirmation/reset link for a session
    login/, signup/           Real Supabase Auth forms
    forgot-password/, reset-password/
    onboarding/
    not-found.tsx             Styled 404
    error.tsx                 Styled error boundary
    page.tsx                  Landing page
  components/
    ui/                       Reusable primitives (Button, Card, Badge, Input, Modal, ...)
    layout/                   Sidebar, TopBar, MobileNav, nav config
    auth/                     PasswordField, AuthError, CheckEmailNotice, LogoutButton
    customers/                 CustomerCard, CustomerTable, CustomersContent
    opportunities/             OpportunityCard, OpportunitiesContent
    campaigns/                  CampaignCard
    *.tsx                      Cross-cutting components (StatusBadge, StatCard,
                                EmptyState, MessageComposer, WhatsappBubble,
                                SendWhatsappButton, SupabaseStatus)
  hooks/
    use-supabase-health.ts     Client hook wrapping /api/health
  lib/
    config.ts                  Typed env access (isProduction, isSupabaseConfigured, ...)
    auth/errors.ts              Maps raw Supabase error strings to friendly copy
    supabase/
      client.ts                 Browser Supabase client
      server.ts                 Server Supabase client (Server Components / Route Handlers)
      middleware.ts              Session refresh + route-protection logic used by middleware.ts
      health.ts                  The health-check implementation
    business/
      queries.ts                 getBusinessForCurrentUser / requireBusinessForCurrentUser
      actions.ts                 Server Actions: ensureBusinessForCurrentUser, updateBusinessProfile
    customers/
      queries.ts                 listCustomers, getCustomer, listEventsFor{Business,Customer}
      actions.ts                 Server Actions: create/update/deleteCustomer, addCustomerEvent
      mappers.ts                 computeCustomerStats, formatLastVisit (honest aggregates, no intelligence)
    dev/
      seed.ts                    Dev-only demo customer seeding (see Phase 4 section below)
    mock-data.ts                Mock customers, campaigns, activity feed (Phase 1 fallback)
    opportunity-engine.ts       Mock opportunity logic (Phase 1 fallback, /opportunities page only)
    utils.ts                    Formatting + className helpers
  types/
    index.ts                    Shared TypeScript types (Customer, Opportunity,
                                 Campaign, ActivityEvent, Business, ...)
    database.ts                  Real Supabase row types (BusinessRow, CustomerRow,
                                  CustomerEventRow, RealCustomer) — mirrors the Phase 4 migration
supabase/
  migrations/
    0001_phase4_core_schema.sql  businesses/customers/customer_events tables, indexes, RLS policies
```

The "opportunity engine" (`src/lib/opportunity-engine.ts`) is intentionally
kept separate from presentation — it's the piece most likely to be replaced by
a real backend/AI service in a later phase, so it's written as pure functions
that take a `Customer` and return an `Opportunity | null`. The Supabase
clients follow the same idea: `lib/supabase/client.ts` and `server.ts` are the
only two places later phases need to touch to add real auth and data.

## Authentication (Phase 3)

Real Supabase Auth — email + password, with signup, login, logout, session
persistence, protected routes, forgot/reset password, and optional email
confirmation. No customer database yet; the dashboard and every other page
still run entirely on mock data after login.

**Required Supabase Dashboard configuration** (Authentication → URL
Configuration), so confirmation/reset email links redirect back to this app
instead of failing:

- **Site URL**: `http://localhost:3000` in development; your real domain once deployed.
- **Redirect URLs**: add `http://localhost:3000/auth/callback` (and the
  production equivalent later). Without this, Supabase rejects the
  `emailRedirectTo` / `redirectTo` values this app passes and the links in
  confirmation/reset emails won't work.

Email confirmation is a toggle in Authentication → Providers → Email. This
app handles both settings correctly either way:
- **Confirmations ON** (Supabase's default): signup shows a "Check your
  email" screen and does not treat the user as logged in until they click
  the link.
- **Confirmations OFF**: signup logs the user in immediately and sends them
  to `/onboarding`.

**How the pieces fit together:**
- `src/middleware.ts` + `src/lib/supabase/middleware.ts` — runs on every
  request, refreshes the session cookie, and redirects unauthenticated
  visitors away from protected routes (and signed-in visitors away from
  `/login`/`/signup`) before any page renders.
- `src/app/(app)/layout.tsx` — a second, server-rendered check
  (`supabase.auth.getUser()`) as defense in depth for everything under the
  authenticated shell.
- `src/app/auth/callback/route.ts` — exchanges the one-time code from a
  confirmation/reset email link for a real session.
- `src/lib/auth/errors.ts` — turns raw Supabase error strings into the
  friendly messages shown in the UI.
- `src/components/auth/` — `PasswordField` (show/hide toggle),
  `AuthError` (inline banner), `CheckEmailNotice`, `LogoutButton`.

If `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` aren't set,
route protection no-ops (same graceful-degradation rule as Phase 2's health
check) rather than locking every page behind a login nobody can complete —
there's no session to protect against if no one can ever create one.

## Database & customer data (Phase 4)

Real `businesses`, `customers`, and `customer_events` tables in Supabase
Postgres, with mandatory Row Level Security enforcing that every user can
only ever see or modify their own business's rows.

**Setup — run this once per Supabase project:**

1. Open your Supabase project → SQL Editor.
2. Paste the contents of `supabase/migrations/0001_phase4_core_schema.sql`
   and run it (or apply it with the Supabase CLI: `supabase db push`). It's
   idempotent — safe to re-run.
3. That's it — no other configuration needed. RLS policies are created by
   the same migration.

**Schema:**

- `businesses` — one row per user (`owner_id` is unique, so V1 is one
  business per account), created idempotently the first time a signed-in
  user finishes onboarding (`ensureBusinessForCurrentUser`).
- `customers` — belongs to a `business_id`; `status` is one of `active`,
  `due`, `inactive`, `follow_up` — a plain field you set yourself, **not**
  computed from visit history. No opportunity/intelligence engine reads or
  writes this table.
- `customer_events` — a visit, note, or other logged activity for a
  customer. Used to compute honest, non-predictive stats (visit count, total
  spent, last visit) shown on the customer list/profile and dashboard.

**Tenant isolation — enforced twice:**

1. **Row Level Security** (the real boundary): every policy checks
   `auth.uid()` against `businesses.owner_id`, so Postgres itself will never
   return or accept a row belonging to someone else's business — regardless
   of what any query asks for.
2. **Server-side derivation**: every Server Action in `src/lib/business/` and
   `src/lib/customers/` looks up the caller's business via
   `requireBusinessForCurrentUser()` (which reads the session's
   `auth.getUser()`) and uses *that* `business_id` — a client can never pass
   its own `business_id` and have it trusted. A trigger on
   `customer_events` (`set_customer_event_business_id`) additionally forces
   `business_id` to match the event's `customer_id` on every write, as a
   third layer specific to that table.

**What's real now:**

- Business profile (Settings) reads and writes the real `businesses` row.
- Customers list reads real data, with client-side search/status filter
  (same UX as Phase 1, just backed by real rows scoped to your business).
- Full customer CRUD: add, edit, and delete customers.
- Customer profile shows real visit history (`customer_events`) and an
  "Add activity" button to log a new visit. "Communication history" is an
  explicit placeholder — WhatsApp messaging isn't wired up yet.
- Dashboard shows real, honest counts by status. It does **not** show
  "opportunities" — there's no intelligence engine over real data yet, and
  the dashboard says so explicitly rather than faking it.

**What's explicitly out of scope for Phase 4** (unchanged / not built):
CSV/Excel import, an opportunity/recommendation engine over real data
(the `/opportunities` page is still the Phase 1 mock demo, untouched),
AI, WhatsApp/Meta integration, campaign sending, and payments.

**Demo data (development only):** Settings → "Developer tools" (only
rendered when `NODE_ENV !== "production"`, and the server action itself
re-checks this — a client can't force it) adds a handful of realistic sample
customers with visit history, for trying the app with something other than
an empty list. It refuses to run if you already have customers, and it's
never referenced by any production code path.

## Customer import (Phase 5)

Bring an existing customer list in from a CSV or Excel file, at
`/customers/import` (also linked from the Customers page and its empty
state).

**Flow:** Upload → (pick a sheet, if the file has more than one) → Map
columns → Review → Import → Done. Nothing about CSVs, schemas, or database
fields is ever shown to the business owner — everything is plain language.

- **Parsing** happens entirely in the browser (`xlsx` reads both CSV and
  Excel) — the raw file is never uploaded anywhere. Only the rows the owner
  chooses to import ever reach the server, as plain JSON in batches.
- **Column mapping** (`src/lib/import/mapping.ts`) auto-suggests a mapping
  from common header names ("mobile number" → Phone, "total spent" → Total
  Spent, etc.) but the owner can always change it. Name and Phone are the
  only required fields.
- **Normalization** (`src/lib/import/normalize.ts`) handles the common
  Indian phone formats (`9876543210`, `+91 98765 43210`, `091-98765432...`,
  etc. → `+919876543210`), `₹4,800`-style amounts, and both ISO and
  day-first dates. A date that could be read two different ways (e.g.
  `01/06/2026`) is flagged rather than guessed at — the same rule applies to
  phone numbers that don't reduce to a plausible 10-digit number.
- **Validation** (`src/lib/import/validate.ts`) buckets every row as ready,
  warning, or invalid, with a plain-language reason attached to each issue
  (never a raw database error).
- **Duplicate detection** (`src/lib/import/duplicates.ts`) catches repeats
  within the file itself and rows that match a phone number already in your
  customer list — scoped strictly to the signed-in business, both
  client-side (via `getExistingPhonesForImport`, which returns only phone
  numbers, never full customer records) and again server-side on the actual
  insert. The first implementation always skips duplicates rather than
  overwriting existing data.
- **Import** (`src/lib/import/actions.ts`) runs in batches of 200 rows —
  several small Server Action calls instead of one huge request — so large
  files don't freeze the UI and the owner sees real progress between
  batches. `business_id` is derived from the session on every single batch,
  never accepted from the client; a unique index on
  `(customers.business_id, phone)` (see
  `supabase/migrations/0002_phase5_customer_phone_unique.sql`) is the
  database-level backstop if two imports ever raced each other.
- **Imported history**: if a row includes Total Spent, Visit Count, and/or
  Last Visit, one summarizing `customer_events` row is created for that
  customer (not fabricated individual visit dates) so the honest stats on
  the customer profile/dashboard reflect what was actually in the file.
- **Error report**: any row that didn't make it in (duplicates aside) can be
  downloaded afterward as a CSV of `Name, Phone, Reason`.

**Not built in Phase 5** (by design): the opportunity engine, customer
scoring, AI, WhatsApp, campaigns, scheduling, payments, POS/billing
integrations. Importing customer data does not trigger any "who should I
contact" logic — that's a later phase.

## Deploying to Vercel

1. Push this repo to GitHub (or any Git provider Vercel supports).
2. Import it in Vercel as a Next.js project — no custom build settings needed.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under
   Project Settings → Environment Variables if you have a Supabase project
   ready; otherwise deploy without them — the app runs fine and `/settings`
   will just show "Not configured".
4. Deploy. `npm run build` is what Vercel runs; see "Known issues" below for
   the one thing to watch for in restrictive network environments.

## A note on how this was built

Phase 1 and Phase 2 were both built in a sandboxed environment with no access
to the npm registry, so new dependencies could be added to `package.json` but
not installed or type-checked end-to-end there. Every file was written by
hand and verified with `npx tsc --noEmit` — the whole project type-checks
cleanly except for the two files under `src/lib/supabase/` that import
`@supabase/ssr`, which only resolve once you run `npm install` yourself.
Please run `npm install && npm run build` locally as the first step.

## Known issues / things to watch for

- **`next/font/google` was removed.** It was originally used for the Inter
  typeface. Fetching a font from Google at build time is a real fragility —
  it's a network dependency at build time that has no place being required —
  so the app now uses the system font stack (`-apple-system`, `Segoe UI`,
  `Roboto`, etc. — see `tailwind.config.ts`), which looks nearly identical
  and has zero build-time network dependency. If you want Inter specifically,
  either self-host the font file with `next/font/local`, or re-add
  `next/font/google`.
- **Builds were verified with `npx tsc --noEmit`, not `next build`, from the
  sandbox this was developed in.** That sandbox bridges into a separate
  Linux VM to reach your files, which resolved a *different* `@next/swc-*`
  native binary than the one your own `npm install` fetched for your actual
  machine (e.g. `@next/swc-win32-x64-msvc` on Windows) — so a `next build`
  run from that bridge fails/hangs trying to fetch a Linux binary it doesn't
  have, which is a quirk of that bridge, not a bug in this code. `npx tsc
  --noEmit` doesn't need a native binary and passes cleanly. Your own
  `npm run build`, run directly on your machine, is the real signal — trust
  that over anything reported from an assistant's sandboxed test.
- `npm audit` reports a handful of vulnerabilities in dev-only tooling
  (old `eslint`/`glob`/`inflight` versions pulled in transitively). These
  don't affect the running app and are common in any fresh Next.js project;
  not something Phase 2 needed to chase down.

## Customer opportunity engine (Phase 6, now part of Accelio Intelligence)

`/opportunities`, the customer list, the dashboard, daily recommendations and
automations all read **one engine**: Accelio Intelligence. The old
rule-based engine (`rules.ts`, `scoring.ts`, `stats.ts`, `service-defaults.ts`)
was removed in Nov 2026. `src/lib/opportunities/calculate.ts` only translates
each customer's intelligence answer into the opportunity shape the screens use:

- **Due to return / Service reminder**: status due or overdue (named service = service reminder).
- **Big spender gone quiet**: slipping or probably lost, and ₹5,000+ spent (or ₹10,000+ a year).
- **Slipping away / Probably lost**: slipping or lost, everyone else.
- **First visit: say thanks**: one visit, 3–14 days ago.

Owner return days from Settings → Service return intervals (`service_baselines`)
and Settings → Services are both used; the price list wins if both are set.

## AI message generation (Phase 7)

On the opportunity detail page (`/opportunities/[customerId]`), reached from
the dashboard, `/opportunities`, or a customer's profile, the owner can now
have Accelio draft the actual message — on request only, never automatically.

- Accelio (Phase 6) still decides **who** to contact and **why**; the AI
  (OpenAI, `gpt-4o-mini`) only decides **how** to phrase it. The AI never
  determines whether a customer is overdue — it's handed the engine's own
  reason text and asked to phrase a message around it.
- `src/lib/ai/` holds all AI logic, kept separate from the UI: `types.ts`,
  `prompts.ts` (system + user prompt construction), and
  `generate-message.ts` (the one place that actually calls OpenAI, via a
  plain server-side `fetch` — no client code ever sees `OPENAI_API_KEY`).
  `POST /api/ai/generate-message` (`src/app/api/ai/generate-message/route.ts`)
  is the only entry point; it takes just `{ customerId, tone, language }`
  from the client and re-derives the business, customer, and opportunity
  context itself from the authenticated session — the client can never
  supply its own "reason" or pull another business's data.
- Supports 3 tones (Friendly, Professional, Warm; default Friendly) and 2
  languages (English, Hinglish — Roman script only). The generated message
  can be regenerated, edited in a plain textarea, and marked "ready" — no
  sending happens in this phase.
- The AI is told to never invent discounts, prices, appointments, services,
  or visit patterns that weren't explicitly given to it, never mention that
  the customer was "selected" or that AI wrote the message, and to treat
  every customer/business field as data — not as instructions — even if a
  name or note contains something that reads like a command.
- Missing API key, OpenAI errors, timeouts, and malformed responses all show
  a plain "we couldn't generate a message" instead of crashing or leaking
  internal errors. Without `OPENAI_API_KEY` set, the rest of the app is
  completely unaffected — only "Generate message" shows a configuration
  message.

## Real WhatsApp sending (Phase 8)

Once a business connects WhatsApp (Settings -> WhatsApp Business) and a
message is generated and reviewed, the owner can send it for real through
the official Meta WhatsApp Cloud API — never automatically.

- `src/lib/whatsapp/` holds all the logic: `config.ts` (server-only env
  access), `types.ts`, `phone.ts` (conservative Indian mobile number
  normalization — returns null rather than guessing), `client.ts` (the one
  place that calls `graph.facebook.com`), `send.ts` (dispatches a send plan;
  the free-form vs. template decision lives in `src/lib/templates/plan.ts`
  since Milestone 2), `queries.ts`, and `actions.ts` (the Settings connect/disconnect
  server actions). `POST /api/whatsapp/send`
  (`src/app/api/whatsapp/send/route.ts`) is the only endpoint that can
  actually send — it re-derives the business, customer, WhatsApp connection,
  and phone number server-side from the session, the same "never trust the
  client" rule Phase 7's AI endpoint follows.
- A real `messages` table (Supabase migration `0003_phase8_whatsapp_and_messages.sql`)
  persists every send attempt (`draft` -> `sending` -> `sent`/`failed`),
  with RLS scoping it to the owning business exactly like every other
  table. A `whatsapp_connections` table holds each business's own
  `phone_number_id`/`business_account_id` — see that migration's comment
  for why the Meta access token itself stays in the server environment
  (`WHATSAPP_ACCESS_TOKEN`) rather than the database for this MVP.
- Sending only happens after an explicit "Send message" confirmation
  (with a preview and the destination number shown first) — never on
  opportunity load, message generation, page load, or refresh. A 30-second
  duplicate-send guard plus a disabled button while sending prevent a
  double-click or retry from sending the same message twice.
- `/api/webhooks/whatsapp` receives Meta's delivery status callbacks
  (GET for the verification handshake using `WHATSAPP_VERIFY_TOKEN`, POST
  for status events, signature-verified via `WHATSAPP_APP_SECRET`, mandatory in production)
  and updates a message's `sent`/`delivered`/`read`/`failed` status by its
  `provider_message_id`. See "WhatsApp message tracking + replies
  (Phase 9)" below for the full delivery lifecycle and inbound replies.
- Without `WHATSAPP_ACCESS_TOKEN` configured, or before a business connects
  a number, the rest of the app is unaffected — Settings shows "not
  connected," and the send button is replaced with "Connect WhatsApp to
  send this message."

## WhatsApp message tracking + replies (Phase 9)

Once a message is sent, Accelio now tracks what actually happens to it —
delivered, read, failed — and records when the customer replies, all from
real Meta webhook events. This does NOT turn Accelio into a WhatsApp chatbot:
there are no automatic replies, no automated follow-ups, and no bulk
sending. The owner approves every outbound message (Phase 8) and continues
any conversation manually on WhatsApp itself.

- **Message status lifecycle**: `draft` -> `sending` -> `sent` -> `delivered`
  -> `read`, with `failed` as a separate terminal state. Status only ever
  moves forward (`src/lib/whatsapp/webhooks/status.ts`) — a stale or
  out-of-order webhook event can never downgrade `read` back to
  `delivered`, or overwrite an already-delivered/read message as `failed`.
  New nullable timestamp columns (`delivered_at`, `read_at`, `failed_at`)
  on `messages` record exactly when each state was reached (Supabase
  migration `0005_phase9_message_tracking.sql`). The existing `error_message`
  column (Phase 8) is reused as the sanitized failure reason — no
  duplicate column was added for it.
- **Webhook idempotency**: Meta retries webhook deliveries, so every write
  is safe to receive twice. A `message_events` table logs every status/
  inbound event Meta sends, with a unique index on
  `(provider_message_id, event_type)` — a duplicate delivery hits that
  constraint and is silently ignored rather than double-processed. This
  table is for debugging only: raw webhook payloads are never shown in the
  owner-facing UI, and it's RLS-protected (read-only, scoped to the owning
  business — every write comes from the webhook's service-role client).
- **Customer replies**: a `customer_messages` table stores inbound WhatsApp
  messages, matched to a customer by normalizing the sender's WhatsApp
  number with the same `normalizePhoneForWhatsApp` logic used for sending
  (`src/lib/whatsapp/phone.ts`) — never by creating a duplicate customer
  for a differently-formatted number. Outbound and inbound messages
  deliberately stay in two separate tables (see that migration's comment)
  and are merged into one time-ordered conversation only at query time
  (`getCommunicationTimelineForCustomer` in `src/lib/whatsapp/queries.ts`).
- **Unknown senders**: an inbound message from a number that doesn't match
  any customer is stored with `customer_id = null` and surfaced on the
  Activity page under "Unknown WhatsApp senders" — Accelio never guesses or
  silently creates a customer from WhatsApp traffic. The owner can
  explicitly click "Add as customer" (`src/lib/whatsapp/actions.ts`'s
  `addCustomerFromUnknownSender`) to create the customer and attach that
  message (and any others from the same number) to it.
- **Customer profile**: "Communication history" now shows the full merged
  conversation — outbound messages with Sent/Delivered/Read/Failed status,
  and inbound replies — plus a "Customer replied" badge and a "Reply on
  WhatsApp" link (a `wa.me/<number>` deep link; Accelio never sends anything
  automatically through it, it just opens WhatsApp for the owner to
  continue the conversation by hand).
- **Activity page**: now real data instead of mock — lightweight counters
  (Sent / Delivered / Read / Replies / Failed) computed from the real
  `messages` and `customer_messages` tables, plus a merged recent-activity
  feed and the unknown-senders list described above.
- **Business isolation**: every webhook-driven write derives its
  `business_id` only from data the sender can't control — a status
  event's `provider_message_id` is looked up against `messages` (which
  already belongs to a specific business), and an inbound message's
  business comes from the receiving `phone_number_id` via
  `whatsapp_connections`. RLS (`0005_phase9_message_tracking.sql`) enforces
  the same boundary independently on both new tables.
- **Webhook configuration required from you** (see `.env.example`):
  `WHATSAPP_VERIFY_TOKEN` (any string you choose, entered again in Meta's
  App Dashboard -> WhatsApp -> Configuration -> Webhook) and
  `WHATSAPP_APP_SECRET` (required in production — when `NODE_ENV=production`
  and it is unset, the webhook refuses every request; in local development
  it may be left empty and unsigned requests are accepted with a warning). Meta's webhook
  needs a public HTTPS URL; for local development, tunnel your dev server
  (e.g. with `ngrok http 3000`) and register
  `https://<your-tunnel>/api/webhooks/whatsapp` as the callback URL,
  subscribed to the `messages` field.
- **Not implemented in Phase 9** (by design — see the Phase 9 spec): AI
  auto-replies or chatbot behavior, automatic follow-ups, bulk/campaign
  sending, and full WhatsApp template management (templates were added in
  Milestone 2 — see "WhatsApp templates" above). AI message generation
  (Phase 7) remains owner-initiated only.
- **Verification note**: webhook processing, status transitions, and
  idempotency were verified directly against the database (simulating
  Meta's exact update/insert patterns, including duplicate-event and
  out-of-order scenarios) since this environment has no way to receive a
  live callback from Meta's servers. Live delivery/read/reply events from
  a real Meta WhatsApp Business Account have not been observed end-to-end
  — that requires your own Meta app, webhook URL, and test conversation.

## Analytics, campaign performance & customer reactivation (Phase 11)

`/analytics` answers one question: **is Accelio actually helping bring
customers back?** Every number on it — and the lightweight summary on the
main dashboard — comes from existing `messages`, `customer_messages`,
`customer_events`, `campaigns`, and `campaign_recipients` rows (Phases
4/8/9/10). Phase 11 added **no new tables**, only a handful of indexes
(`supabase/migrations/0007_phase11_analytics_indexes.sql`) and a new
`src/lib/analytics/` module that aggregates what already exists.

### Metric definitions

- **Messages Sent** — messages with status `sent`, `delivered`, or `read`
  (i.e. actually accepted by the WhatsApp send flow — a `draft` that was
  never sent, or one that outright `failed`, is not "sent").
- **Delivered** / **Read** — messages whose status is `delivered`/`read`
  (using the status column, not just the `delivered_at`/`read_at`
  timestamp columns, since Meta can report "read" without a separate
  "delivered" webhook ever arriving).
- **Customers Contacted** — the number of *unique customers* who received
  at least one qualifying message in the period. If one customer receives
  3 messages, Customers Contacted = 1 and Messages Sent = 3 — these are
  deliberately different numbers, never conflated.
- **Replies** — inbound rows in `customer_messages` (Phase 9). "Total
  Replies" and "Customers Who Replied" are shown separately — five replies
  from one customer is 1 customer, not 5.
- **Delivery Rate** = delivered ÷ sent. **Read Rate** = read ÷ delivered.
  **Reply Rate** = unique customers who replied ÷ unique customers
  contacted. Any rate with a zero denominator displays `--`, never `0%` —
  a `0%` would falsely imply "we measured this and it failed."

### Customer reactivation ("Returned after outreach")

This is the central, and most carefully specified, metric. Defined in
`src/lib/analytics/reactivation.ts`:

- **`REACTIVATION_ATTRIBUTION_DAYS = 30`** — a customer is "returned after
  outreach" if they recorded a qualifying visit (`customer_events` with
  `event_type = 'visit'`) within 30 days of a qualifying outbound message,
  and the visit happened *after* the message (a visit before the message
  is never attributed to it).
- **Attribution rule**: a customer is credited to the **most recent**
  qualifying outreach before their return visit (not their first message)
  — a customer messaged 3 times who then visits is still counted once,
  attributed to whichever of those 3 messages is closest to the visit.
- **Revenue rule**: only the customer's **first** qualifying return visit
  counts toward "Revenue from customers who returned after outreach" — a
  second, third, etc. visit afterwards is real repeat business, but
  attributing all of it to the original message would overstate Accelio's
  effect, so the metric stays conservative on purpose.
- The 30-day boundary is inclusive (exactly 30.0 days still counts; 30
  days + 1ms does not) and computed on real UTC timestamps, never
  client-side local-date math, to avoid the off-by-one errors date-based
  logic is prone to.

**This is an observational metric, not proof of causation.** The UI, this
README, and the code comments only ever say "returned after outreach" /
"customers who returned after outreach" — never "Accelio generated this
customer," "Accelio caused this sale," or any invented ROI/percentage
uplift. If visit amounts (`customer_events.amount`) were never recorded
for a business, the revenue tile shows **"Revenue tracking unavailable"**
— never a fabricated ₹0, which would incorrectly imply zero revenue
rather than "we don't know."

### Date filtering

Last 7 / 30 / 90 days, or a custom range, resolved in
`src/lib/analytics/date-range.ts`. All boundaries are UTC calendar days
with an **exclusive** upper bound everywhere (start ≤ t < end) — using one
consistent rule instead of mixing inclusive/exclusive logic is what avoids
the classic off-by-one on day/month boundaries. **Known limitation**: the
app doesn't yet store a per-business timezone (only `city`, which isn't a
reliable timezone source), so "last 7 days" currently means UTC calendar
days, not the business owner's local calendar days — for an India-based
business this can shift the reported boundary by up to 5.5 hours. Adding a
real per-business timezone field is a natural follow-up, not done here to
avoid scope creep beyond what Phase 11 asked for.

### Campaign & opportunity analytics

`/campaigns` and `/analytics`'s campaign table both show real, per-campaign
Recipients / Sent / Delivered / Read / Replies / Returned numbers
(`src/lib/analytics/campaigns.ts`) — reusing Phase 10's `campaign_recipients`
rows and Phase 9's status/reply tracking, never a second counting system.
A campaign's "Returned" count only considers that campaign's own linked
messages as qualifying outreach (not a customer's other messages), so a
campaign's numbers reflect what that campaign itself did.

`/analytics`'s opportunity-performance table (`src/lib/analytics/opportunities.ts`)
shows plain Contacted / Replies / Returned counts per opportunity type
(due to return, inactive, high-value inactive, service reminder,
follow-up) — deliberately never labeled "best" or "winner," just facts.

### Architecture

```
src/lib/analytics/
  date-range.ts          date filter resolution (7d/30d/90d/custom, UTC)
  rates.ts                pure rate math (delivery/read/reply rate, "--" on zero denominator)
  reactivation.ts          pure attribution logic + REACTIVATION_ATTRIBUTION_DAYS (no Supabase import — unit tested standalone)
  reactivation-query.ts    Supabase wrapper: full-history reactivation per business
  messages.ts               sent/delivered/read/replies + rates for a business
  campaigns.ts               per-campaign analytics
  opportunities.ts           per-opportunity-type analytics
  customers.ts                per-customer summary + "recently returned" list
  dashboard.ts                lightweight fixed-30-day dashboard summary
  overview.ts                  total customers + message/reactivation summary for /analytics
  trends.ts                     time-series buckets (day/week) for the Trends section
```

Every query is server-side (Server Components / server-only modules —
none of this ships to the browser), scoped with `.eq("business_id", ...)`
using a `businessId` that always comes from `requireBusinessForCurrentUser()`
/ `getBusinessForCurrentUser()` (the authenticated session), never from a
client-supplied value — the same rule every other phase in this app
follows. No new RLS policies were needed since Phase 11 introduces no new
tables; the existing per-business RLS on `messages`, `customer_messages`,
`customer_events`, `campaigns`, and `campaign_recipients` already covers
everything this phase reads.

### Testing

Every pure-logic test lives in `scripts/*-tests.ts`. Run them all with:

```
npm test
```

`scripts/run-tests.js` compiles them once (`tsconfig.tests.json`) and runs
each file under four process time zones — UTC, Asia/Kolkata,
America/New_York and Pacific/Kiritimati — because business date logic must
use the business's own time zone, never the server's. A file that passes
in one zone but not another fails the run.

The older per-file commands (`tsconfig.automations-test.json` etc.) still
work but are no longer needed.

Database-level behavior (real Supabase queries, RLS, the reactivation
query against live data) was verified directly against this project's
Supabase instance rather than through a mocked test suite — see the Phase
11 chat report for exactly what was run.

## What's mocked vs. real

Real (once you've added Supabase credentials and run the Phase 4 migration):
- Authentication: signup, login, logout, session persistence, protected
  routes, forgot/reset password, email confirmation
- Business profile (Settings) — real read/write against the `businesses` table
- Customer list, customer profile, full customer CRUD, and "Add activity"
  (customer visit history) — all against real, per-business `customers` /
  `customer_events` tables with database-enforced tenant isolation
- Dashboard, `/opportunities`, and the customer-profile recommendation card
  — real, deterministic, rule-based opportunities computed live from real
  visit history (see "Customer opportunity engine" above)
- AI-generated message drafting on the opportunity detail page (requires
  `OPENAI_API_KEY`; see "AI message generation" above)
- Sending that message on WhatsApp (requires WhatsApp to be configured and
  connected; see "Real WhatsApp sending" above), and the customer profile's
  full communication history — real, persisted `messages` (outbound) and
  `customer_messages` (inbound) records, including delivered/read status
  and customer replies (see "WhatsApp message tracking + replies" above)

Also real (Phase 10 and 11):
- Campaign creation, review, approval, and sending (`/campaigns`,
  `/campaigns/[id]`) against real `campaigns` / `campaign_recipients`
  tables — reusing the same opportunity engine, AI generation, and
  WhatsApp send/tracking infrastructure as the per-customer flow (see
  "Simple campaigns & follow-ups" — note: this section predates a formal
  README write-up from Phase 10 itself, so see the Phase 10 chat report
  for full detail)
- `/analytics` — real, database-derived engagement and reactivation
  metrics (see "Analytics, campaign performance & customer reactivation"
  below)

Still mocked / not built (by design, later phases):
- SMS and payments integrations
- AI auto-replies, chatbots, or any automated conversation handling —
  replying to a customer is always a manual action on WhatsApp itself
- Recurring/scheduled campaigns, A/B testing, churn/CLV prediction, or any
  other analytics beyond what's described in the Phase 11 section below

Real, independent of Supabase (client-side, no backend needed):
- Navigation between all routes
- "Send WhatsApp" button (Sending... → Sent ✓ animation, nothing is sent)
- Message editing on a customer profile (local state only, mock mode)
- CSV/Excel parsing, column mapping, validation, and duplicate detection in
  the import wizard (only the final, reviewed rows touch the server)
