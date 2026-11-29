-- Accelio Intelligence: each salon's learned return cycle per service.
--
-- The intelligence engine measures how often this salon's customers
-- really come back for each service (median of each customer's own median
-- gap, once 5+ customers have repeated it). It's saved here when the owner
-- opens Insights and when the morning digest runs, so the billing counter
-- can use the salon's own numbers without re-reading every bill.
--
-- Idempotent: safe to re-run.

create table if not exists public.service_cycle_stats (
  business_id uuid not null references public.businesses(id) on delete cascade,
  -- Engine service key: "haircut_men", "threading_eyebrows", "custom:nose wax", "general"
  service_key text not null check (length(service_key) between 1 and 120),
  label text not null check (length(label) between 1 and 120),
  standard_days integer check (standard_days is null or standard_days between 1 and 3650),
  owner_days integer check (owner_days is null or owner_days between 1 and 3650),
  -- null until enough customers have repeated the service
  salon_days integer check (salon_days is null or salon_days between 1 and 3650),
  customers_measured integer not null default 0 check (customers_measured >= 0),
  computed_at timestamptz not null default now(),
  primary key (business_id, service_key)
);

create index if not exists service_cycle_stats_business_id_idx on public.service_cycle_stats (business_id);

alter table public.service_cycle_stats enable row level security;

drop policy if exists service_cycle_stats_select_member on public.service_cycle_stats;
create policy service_cycle_stats_select_member on public.service_cycle_stats
  for select using (public.is_business_member(business_id));

-- Written from the owner's Insights page (the scheduler uses the service role).
drop policy if exists service_cycle_stats_insert_owner on public.service_cycle_stats;
create policy service_cycle_stats_insert_owner on public.service_cycle_stats
  for insert with check (public.is_business_owner(business_id));

drop policy if exists service_cycle_stats_update_owner on public.service_cycle_stats;
create policy service_cycle_stats_update_owner on public.service_cycle_stats
  for update using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

drop policy if exists service_cycle_stats_delete_owner on public.service_cycle_stats;
create policy service_cycle_stats_delete_owner on public.service_cycle_stats
  for delete using (public.is_business_owner(business_id));
