-- 0040 — Feedback after each visit, and Google reviews.
--
--  * Settings: feedback on/off, the salon's Google review link, how long
--    after the visit to ask (hours), and the lowest rating that gets the
--    review link (default 4).
--  * customer_feedback: one row per request (at most one per bill; the
--    scheduler doesn't ask the same customer again within 30 days). The
--    customer's 1-5 reply fills rating/comment; review_link_sent_at and
--    owner_alerted_at record what Accelio did next.
-- Written by the scheduler and the WhatsApp webhook (service role);
-- members read it. Idempotent.

alter table public.businesses add column if not exists feedback_enabled boolean not null default false;
alter table public.businesses add column if not exists google_review_url text;
alter table public.businesses drop constraint if exists businesses_google_review_url_check;
alter table public.businesses add constraint businesses_google_review_url_check
  check (google_review_url is null or (google_review_url ~ '^https://' and length(google_review_url) <= 300));
alter table public.businesses add column if not exists feedback_delay_hours integer not null default 3;
alter table public.businesses drop constraint if exists businesses_feedback_delay_hours_check;
alter table public.businesses add constraint businesses_feedback_delay_hours_check check (feedback_delay_hours between 1 and 48);
alter table public.businesses add column if not exists review_min_rating integer not null default 4;
alter table public.businesses drop constraint if exists businesses_review_min_rating_check;
alter table public.businesses add constraint businesses_review_min_rating_check check (review_min_rating between 3 and 5);

create table if not exists public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  bill_id uuid references public.bills(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  requested_at timestamptz not null default now(),
  rating integer check (rating is null or rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 1000),
  rated_at timestamptz,
  review_link_sent_at timestamptz,
  owner_alerted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists customer_feedback_bill_key on public.customer_feedback (bill_id) where bill_id is not null;
create index if not exists customer_feedback_business_idx on public.customer_feedback (business_id, requested_at desc);
create index if not exists customer_feedback_customer_idx on public.customer_feedback (customer_id, requested_at desc);
alter table public.customer_feedback enable row level security;
drop policy if exists customer_feedback_select_member on public.customer_feedback;
create policy customer_feedback_select_member on public.customer_feedback
  for select using (public.is_business_member(business_id));
