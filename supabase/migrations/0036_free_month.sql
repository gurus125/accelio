-- One free month of reminders (Growth features), proving the money first.
--
-- The free month is armed by the owner ("Start my free month"), and its 30
-- days only start when the first reminder actually goes out (WhatsApp setup
-- can take days). If no reminder goes out within 21 days of arming, it ends
-- unused. Afterwards the salon drops back to Free automatically: billing and
-- all customer data stay; reminders stop.
--
-- subscriptions.trial_used_at   when the free month was armed (once per business)
-- free_month_claims             one free month per WhatsApp number (phone_number_id)
-- free_month_updates            which day-7/14/21/25 owner updates were sent
--
-- Written only by the server (service role); owners can read their own rows.
-- Idempotent: safe to re-run.

alter table public.subscriptions add column if not exists trial_used_at timestamptz;

create table if not exists public.free_month_claims (
  phone_number_id text primary key check (length(phone_number_id) between 1 and 64),
  business_id uuid not null references public.businesses(id) on delete cascade,
  claimed_at timestamptz not null default now()
);

create index if not exists free_month_claims_business_id_idx on public.free_month_claims (business_id);

alter table public.free_month_claims enable row level security;

drop policy if exists free_month_claims_select_member on public.free_month_claims;
create policy free_month_claims_select_member on public.free_month_claims
  for select using (public.is_business_member(business_id));

create table if not exists public.free_month_updates (
  business_id uuid not null references public.businesses(id) on delete cascade,
  day integer not null check (day between 1 and 60),
  sent_at timestamptz not null default now(),
  delivered boolean not null default false,
  primary key (business_id, day)
);

create index if not exists free_month_updates_business_id_idx on public.free_month_updates (business_id);

alter table public.free_month_updates enable row level security;

drop policy if exists free_month_updates_select_member on public.free_month_updates;
create policy free_month_updates_select_member on public.free_month_updates
  for select using (public.is_business_member(business_id));
