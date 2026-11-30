# Launching Accelio: step-by-step guide

Do these in order. Steps marked **(you)** need your accounts, documents or decisions; everything else is already in the code. Allow about **1–2 weeks** in total, most of it waiting for Meta.

---

## 0. Accounts you need

| Service | What for | Plan to start with |
|---|---|---|
| **Supabase** | Database, login | **Pro (~$25/month)**: the free plan pauses after a week without activity and has no point-in-time backups. Not acceptable once a salon bills in it. |
| **Vercel** | Hosting the app | Hobby is free but only allows a **daily** scheduled job (see step 3). **Pro ($20/month)** removes that limit. |
| **Meta (Facebook) Business** | WhatsApp Business API | Free account; you pay Meta per message (step 4). |
| **Razorpay** | Paid plans (₹699 / ₹1,299) | Free account, KYC needed. |
| **Email sender** (Resend, Brevo, Postmark…) | Signup and password emails | Free tier is enough for a pilot. |
| **Domain** (e.g. accelio.in) | Your address | ~₹800/year. |
| Sentry (optional) | Error alerts | Free tier. |

---

## 1. Supabase (database)

1. **(you)** Create the production project in the **Mumbai (ap-south-1)** region, and upgrade it to **Pro**.
2. **Back up first** if this project already has data: Database → Backups, or `pg_dump`.
3. **Apply migrations in order** in the SQL Editor: every file in `supabase/migrations/`, **lowest number first**, each one fully. They're all safe to re-run. If the project already has the early ones, start from the first one it's missing. You can check with: `select * from public.service_cycle_stats limit 1;` (0027), `select is_demo from businesses limit 1;` (0029), and so on.
4. **Authentication → URL configuration**: Site URL = `https://your-domain`. Add `https://your-domain/**` to the redirect URLs.
5. **Authentication → SMTP (important)**: Supabase's built-in email only sends a few emails per hour, so signups get stuck waiting for confirmation. **(you)** Add your email sender's SMTP details (from address e.g. `hello@your-domain`).
6. Copy from Project Settings → API:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`;
   - the publishable / anon key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`;
   - the **service_role / secret** key → `SUPABASE_SERVICE_ROLE_KEY`. Server only: never put it in a `NEXT_PUBLIC_` variable, and never share it.

## 2. Vercel (hosting)

1. **(you)** Import the GitHub repo `gurus125/accelio` in Vercel. Framework: Next.js (detected).
2. **Region: Mumbai (bom1)**, next to the database. This is already set in `vercel.json` (`"regions": ["bom1"]`); check Settings → Functions shows Mumbai after the first deploy. If the server and the database are far apart (e.g. USA and Sydney), every page waits for several long round trips and the app feels slow.
3. **Settings → Environment Variables** (Production):

| Variable | Required | Where it comes from |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | step 1.6 |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | step 1.6 (scheduler, webhooks, invites, billing) |
| `CRON_SECRET` | yes | any long random string (e.g. from a password manager) |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | yes, for WhatsApp | step 4. **`WHATSAPP_APP_SECRET` is required in production**: without it, webhooks are refused. |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID` | optional | pre-fill the Settings form only |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_ID_STARTER`, `RAZORPAY_PLAN_ID_GROWTH` | for paid plans | step 5 |
| `OPENAI_API_KEY` | optional | AI-written offer text |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | optional | step 6 |

4. **(you)** Settings → Domains: add your domain and follow the DNS instructions.
5. Deploy. Open `https://your-domain/api/health`: it should show `"ok": true`.

## 3. Scheduler (morning digest, reminders, evening summary)

The scheduler must run **at least every hour** (every 10–15 minutes is best), or the 9–11 am digest and 8–10 pm summary windows can be missed.

- **Vercel Pro**: nothing to do. `vercel.json` already runs `/api/automations/run` every 10 minutes.
- **Vercel Hobby**: Vercel refuses a schedule more frequent than daily. Change `vercel.json`'s `"schedule"` to a daily time such as `"25 3 * * *"` (or delete the `crons` block), then use a free external scheduler:
  1. **(you)** At [cron-job.org](https://cron-job.org), create a job: URL `https://your-domain/api/automations/run`, every **10 minutes**, method GET.
  2. Under "Advanced → Headers", add `Authorization` with the value `Bearer <your CRON_SECRET>`.
  3. Run it once and check that the response is `200`.

## 4. WhatsApp Business (Meta)

Accelio sends from **each salon's own WhatsApp number**, using **one Meta access token** (yours). So each salon's number is added under **your** WhatsApp Business Account, with you acting as their provider.

1. **(you)** [business.facebook.com](https://business.facebook.com): create the business portfolio "Accelio" and complete **Business verification** (GST certificate or company documents, plus a website on your domain). This takes **2–7 days**.
2. **(you)** [developers.facebook.com](https://developers.facebook.com) → Create app → type **Business** → add the **WhatsApp** product, linked to your business portfolio.
3. **Permanent token:** Business settings → Users → **System users** → add an Admin system user → Assign assets (your app and your WhatsApp account) → **Generate token** with `whatsapp_business_messaging` and `whatsapp_business_management`, set to never expire. Put it in `WHATSAPP_ACCESS_TOKEN`.
4. **App secret:** App settings → Basic → App secret. Put it in `WHATSAPP_APP_SECRET`.
5. **Webhook:** WhatsApp → Configuration → Webhook:
   - Callback URL: `https://your-domain/api/webhooks/whatsapp`;
   - Verify token: the same random string as `WHATSAPP_VERIFY_TOKEN`;
   - Subscribe to **messages**.
6. **For each salon (you, with the owner):**
   - Add their number in WhatsApp Manager → Phone numbers. The number must **not** be in use on the WhatsApp app (move it off the app first, or use a new number).
   - Set the **display name** to the salon's name; Meta approves it (usually within a day).
   - In the salon's Accelio account: **Settings → WhatsApp Business**, paste the Phone number ID and WhatsApp Business Account ID.
7. **Templates:** in each salon's Accelio account, go to **Settings → WhatsApp templates**, choose the language (English, Hindi, Hinglish or বাংলা) and tap **Submit to WhatsApp for approval**. Approval takes minutes to a day. Until a template is approved, Accelio uses it only inside the 24-hour reply window.
8. **Costs:** Meta charges per message. In India, marketing messages (reminders, offers) cost roughly ₹0.8 and utility messages (bills, owner digest) roughly ₹0.12. Check Meta's current rate card.

## 5. Razorpay (paid plans)

1. **(you)** Create the account and complete **KYC** (PAN, bank account, business documents).
2. Subscriptions → **Plans**: create "Accelio Starter" ₹699 monthly and "Accelio Growth" ₹1,299 monthly. Copy the plan IDs into `RAZORPAY_PLAN_ID_STARTER` and `RAZORPAY_PLAN_ID_GROWTH`. Ask your CA whether prices include GST.
3. Settings → API keys: put them in `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, and the key ID in `NEXT_PUBLIC_RAZORPAY_KEY_ID`.
4. Settings → **Webhooks**:
   - URL: `https://your-domain/api/webhooks/razorpay`;
   - secret: put it in `RAZORPAY_WEBHOOK_SECRET`;
   - events: all `subscription.*` (activated, authenticated, charged, completed, updated, pending, halted, cancelled, paused, resumed).
5. Test with Razorpay **test mode** keys first, then switch to live keys.

## 6. Error alerts (optional, recommended)

1. **(you)** At sentry.io, create a **Next.js** project.
2. Put its DSN in **both** `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`, then redeploy.
3. Page crashes, scheduler failures and webhook failures are now emailed to you. If the variables are empty, no Sentry code loads at all. Customer data isn't sent on purpose.

---

## Go-live checklist

- [ ] Supabase on Pro, Mumbai region, backup taken, **all migrations applied** in order
- [ ] SMTP set; a test signup gets its confirmation email within a minute
- [ ] Vercel env vars set (Production); `/api/health` shows `"ok": true`
- [ ] Scheduler ticking every 10–15 minutes (Vercel Pro cron or cron-job.org); response `200`
- [ ] Meta business verified; system user token, app secret and webhook set and verified
- [ ] At least one salon number added and its display name approved
- [ ] Templates submitted and **approved** in the salon's language
- [ ] Razorpay plans and webhook set (test mode tested)
- [ ] `BILLING_TEST_MODE` removed from Vercel (the "switch plan without payment" card must not show on /billing)
- [ ] Privacy policy and Terms reviewed by a lawyer (drafts are in the app)
- [ ] Sentry DSN set (optional)
- [ ] A test bill sends a WhatsApp bill; replying "Yes" records consent; replying STOP opts out

## First day at each pilot salon

- [ ] Owner signs up (their own account) and sets the shop type (men's / parlour / unisex)
- [ ] Price list checked: Settings → Services & prices (presets are a starting point)
- [ ] Staff added: Settings → Staff
- [ ] Old customer list imported (Customers → Import, Excel/CSV)
- [ ] WhatsApp connected and templates approved; WhatsApp bills turned on
- [ ] Owner's phone saved in the business profile (morning digest and evening summary)
- [ ] Sit at the counter for the first busy evening; time a repeat-customer bill (target about 10 seconds)
- [ ] Check after one week: Insights → Who to remind; Money back after 4–6 weeks
