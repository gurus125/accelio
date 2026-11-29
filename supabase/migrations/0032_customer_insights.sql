-- Accelio Intelligence, calculated once and read fast.
--
-- customer_insights: one row per customer with the engine's latest answer
--   (status, next visit range, value, risk, confidence, data flags) plus the
--   full explanation as JSON. Refreshed for one customer after each bill and
--   for everyone once a night (and on the first screen opened each day).
-- insight_snapshots: one row per business per day: counts by status, ₹ at
--   risk, the business-level summary and the nightly accuracy test, so the
--   owner can see "slipping: 14 last week -> 9 this week".
-- service_aliases: the owner's "this name means that service" choices from
--   the data check ("hair cut" -> "Haircut").
--
-- Idempotent: safe to re-run.

create table if not exists public.customer_insights (
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  status text check (status is null or status in ('early', 'due_soon', 'due', 'overdue', 'slipping', 'lost')),
  occasions integer not null default 0 check (occasions >= 0),
  last_visit_at timestamptz,
  next_due_from date,
  next_due_to date,
  still_with_us real,
  return_this_week real,
  expected_year_value numeric(12, 2) not null default 0,
  monthly_at_risk numeric(12, 2) not null default 0,
  reminder_potential numeric(12, 2) not null default 0,
  focus_service text check (focus_service is null or length(focus_service) <= 120),
  confidence text not null default 'thin' check (confidence in ('high', 'medium', 'low', 'thin')),
  data_flags text[] not null default '{}',
  detail jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default now(),
  primary key (business_id, customer_id)
);

create index if not exists customer_insights_business_id_idx on public.customer_insights (business_id);
create index if not exists customer_insights_business_status_idx on public.customer_insights (business_id, status);
create index if not exists customer_insights_business_due_idx on public.customer_insights (business_id, next_due_from);
create index if not exists customer_insights_customer_idx on public.customer_insights (customer_id);

alter table public.customer_insights enable row level security;

drop policy if exists customer_insights_select_member on public.customer_insights;
create policy customer_insights_select_member on public.customer_insights
  for select using (public.is_business_member(business_id));

-- Staff refresh a customer's row after billing them; the nightly job uses the service role.
drop policy if exists customer_insights_insert_member on public.customer_insights;
create policy customer_insights_insert_member on public.customer_insights
  for insert with check (public.is_business_member(business_id));

drop policy if exists customer_insights_update_member on public.customer_insights;
create policy customer_insights_update_member on public.customer_insights
  for update using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

drop policy if exists customer_insights_delete_member on public.customer_insights;
create policy customer_insights_delete_member on public.customer_insights
  for delete using (public.is_business_member(business_id));

create table if not exists public.insight_snapshots (
  business_id uuid not null references public.businesses(id) on delete cascade,
  day date not null,
  status_counts jsonb not null default '{}'::jsonb,
  customers_with_visits integer not null default 0,
  monthly_at_risk numeric(12, 2) not null default 0,
  retention_score real,
  data_quality_score integer check (data_quality_score is null or data_quality_score between 0 and 100),
  summary jsonb not null default '{}'::jsonb,
  backtest jsonb,
  computed_at timestamptz not null default now(),
  primary key (business_id, day)
);

create index if not exists insight_snapshots_business_id_idx on public.insight_snapshots (business_id);

alter table public.insight_snapshots enable row level security;

drop policy if exists insight_snapshots_select_member on public.insight_snapshots;
create policy insight_snapshots_select_member on public.insight_snapshots
  for select using (public.is_business_member(business_id));

drop policy if exists insight_snapshots_insert_member on public.insight_snapshots;
create policy insight_snapshots_insert_member on public.insight_snapshots
  for insert with check (public.is_business_member(business_id));

drop policy if exists insight_snapshots_update_member on public.insight_snapshots;
create policy insight_snapshots_update_member on public.insight_snapshots
  for update using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

create table if not exists public.service_aliases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  -- normalized spelling as typed ("hair cut")
  alias text not null check (length(alias) between 1 and 120),
  -- the service it means ("Haircut")
  service_name text not null check (length(service_name) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (business_id, alias)
);

create index if not exists service_aliases_business_id_idx on public.service_aliases (business_id);

alter table public.service_aliases enable row level security;

drop policy if exists service_aliases_select_member on public.service_aliases;
create policy service_aliases_select_member on public.service_aliases
  for select using (public.is_business_member(business_id));

drop policy if exists service_aliases_insert_owner on public.service_aliases;
create policy service_aliases_insert_owner on public.service_aliases
  for insert with check (public.is_business_owner(business_id));

drop policy if exists service_aliases_update_owner on public.service_aliases;
create policy service_aliases_update_owner on public.service_aliases
  for update using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

drop policy if exists service_aliases_delete_owner on public.service_aliases;
create policy service_aliases_delete_owner on public.service_aliases
  for delete using (public.is_business_owner(business_id));
