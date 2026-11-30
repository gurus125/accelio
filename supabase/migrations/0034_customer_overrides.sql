-- Owner corrections to Accelio Intelligence.
--
-- One row per customer when the owner tells Accelio something the bills
-- can't: "moved away", "don't remind", "pause reminders until…", or "comes
-- less often than you think". The engine applies them on every run:
-- moved-away customers count as lost and are never reminded; don't-remind
-- and pause block reminders; comes-less-often stretches their expected cycle.
--
-- Idempotent: safe to re-run.

create table if not exists public.customer_overrides (
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  kind text not null check (kind in ('moved_away', 'do_not_remind', 'pause', 'comes_less_often')),
  until date,
  note text check (note is null or length(note) <= 200),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (business_id, customer_id)
);

create index if not exists customer_overrides_business_id_idx on public.customer_overrides (business_id);
create index if not exists customer_overrides_customer_idx on public.customer_overrides (customer_id);

alter table public.customer_overrides enable row level security;

drop policy if exists customer_overrides_select_member on public.customer_overrides;
create policy customer_overrides_select_member on public.customer_overrides
  for select using (public.is_business_member(business_id));

-- Owners decide; staff can see why someone isn't being reminded.
drop policy if exists customer_overrides_insert_owner on public.customer_overrides;
create policy customer_overrides_insert_owner on public.customer_overrides
  for insert with check (public.is_business_owner(business_id));

drop policy if exists customer_overrides_update_owner on public.customer_overrides;
create policy customer_overrides_update_owner on public.customer_overrides
  for update using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

drop policy if exists customer_overrides_delete_owner on public.customer_overrides;
create policy customer_overrides_delete_owner on public.customer_overrides
  for delete using (public.is_business_owner(business_id));
