-- Easy to use, for staff who read little English.
--
-- businesses.screen_language_first: show Hindi/Bengali big with small
--   English under it (default false: English first, as before).
-- businesses.staff_simple_menu: staff see only Bill, Customers, Day report
--   and Help (default true). Owners always see everything.
-- counter_timings: how long each bill took at the counter (seconds), so the
--   owner sees "Average bill time: 12 s" and we see where staff get stuck.
--   No customer data, just timings.
--
-- Idempotent: safe to re-run.

alter table public.businesses add column if not exists screen_language_first boolean not null default false;
alter table public.businesses add column if not exists staff_simple_menu boolean not null default true;

create table if not exists public.counter_timings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  bill_id uuid references public.bills(id) on delete set null,
  kind text not null check (kind in ('repeat', 'new', 'guest')),
  seconds integer not null check (seconds between 1 and 3600),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists counter_timings_business_id_idx on public.counter_timings (business_id);
create index if not exists counter_timings_business_created_idx on public.counter_timings (business_id, created_at desc);

alter table public.counter_timings enable row level security;

drop policy if exists counter_timings_select_member on public.counter_timings;
create policy counter_timings_select_member on public.counter_timings
  for select using (public.is_business_member(business_id));

drop policy if exists counter_timings_insert_member on public.counter_timings;
create policy counter_timings_insert_member on public.counter_timings
  for insert with check (public.is_business_member(business_id));
