-- Milestone 6 — proof of money.
--
--   businesses.holdout_percent  share of due customers deliberately NOT
--                               reminded (default 20, 0 = off, max 50)
--   reminder_assignments        one row per due episode (customer + the
--                               last visit they're due after): which group
--                               they were put in (messaged / held_back),
--                               and when a reminder actually went out
--   money_back_report(...)      return rate messaged vs held back,
--                               customers returned and their ₹, in SQL
--
-- Idempotent: safe to re-run.

alter table public.businesses add column if not exists holdout_percent integer not null default 20;
alter table public.businesses drop constraint if exists businesses_holdout_percent_check;
alter table public.businesses add constraint businesses_holdout_percent_check check (holdout_percent between 0 and 50);

create table if not exists public.reminder_assignments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  -- customer id + date of the last visit they're due after (see
  -- src/lib/proof/holdout.ts dueEpisodeKey)
  episode_key text not null,
  group_name text not null check (group_name in ('messaged', 'held_back')),
  opportunity_type text,
  holdout_percent integer not null,
  assigned_at timestamptz not null default now(),
  messaged_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists reminder_assignments_business_episode_key
  on public.reminder_assignments (business_id, episode_key);
create index if not exists reminder_assignments_business_id_idx on public.reminder_assignments (business_id);
create index if not exists reminder_assignments_business_assigned_idx on public.reminder_assignments (business_id, assigned_at);
create index if not exists reminder_assignments_customer_idx on public.reminder_assignments (customer_id, assigned_at desc);

alter table public.reminder_assignments enable row level security;
drop policy if exists reminder_assignments_select_member on public.reminder_assignments;
create policy reminder_assignments_select_member on public.reminder_assignments
  for select using (public.is_business_member(business_id));
-- Members' requests (recommendations, campaigns, manual sends) record
-- assignments and mark them messaged; the scheduler uses the service role.
drop policy if exists reminder_assignments_insert_member on public.reminder_assignments;
create policy reminder_assignments_insert_member on public.reminder_assignments
  for insert with check (public.is_business_member(business_id));
drop policy if exists reminder_assignments_update_member on public.reminder_assignments;
create policy reminder_assignments_update_member on public.reminder_assignments
  for update using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

-- Group never changes once assigned (the comparison depends on it).
create or replace function public.reminder_assignments_lock_group()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.group_name is distinct from old.group_name or new.episode_key is distinct from old.episode_key then
    raise exception 'A reminder assignment''s group can''t be changed.';
  end if;
  return new;
end;
$$;
drop trigger if exists reminder_assignments_lock_group on public.reminder_assignments;
create trigger reminder_assignments_lock_group before update on public.reminder_assignments
  for each row execute function public.reminder_assignments_lock_group();

-- ---------------------------------------------------------------------------
-- money_back_report — for due episodes assigned in [p_from, p_to):
--   messaged   = assigned 'messaged' AND a reminder actually went out
--   held_back  = assigned 'held_back' (never reminded)
--   not_sent   = assigned 'messaged' but no reminder went out (e.g. the
--                owner said "Not today") — excluded from the comparison
-- A customer "returned" if they had a visit within p_attribution_days
-- after the assignment (after the reminder, for the messaged group). The
-- ₹ is that first return visit's spend (all services on that bill).
-- ---------------------------------------------------------------------------
create or replace function public.money_back_report(
  p_business_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_attribution_days integer default 30
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is not null and not public.is_business_member(p_business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;

  with a as (
    select ra.*,
           case
             when ra.group_name = 'held_back' then 'held_back'
             when ra.messaged_at is not null then 'messaged'
             else 'not_sent'
           end as arm,
           case when ra.group_name = 'messaged' and ra.messaged_at is not null then ra.messaged_at else ra.assigned_at end as start_at
    from public.reminder_assignments ra
    where ra.business_id = p_business_id and ra.assigned_at >= p_from and ra.assigned_at < p_to
  ),
  r as (
    select a.id, a.arm,
           (select min(e.occurred_at) from public.customer_events e
             where e.business_id = p_business_id and e.customer_id = a.customer_id and e.event_type = 'visit'
               and e.occurred_at > a.start_at
               and e.occurred_at <= a.start_at + make_interval(days => p_attribution_days)) as returned_at
    from a
  ),
  rv as (
    select r.*,
           (select coalesce(sum(coalesce(e.amount, 0)), 0) from public.customer_events e
             join a on a.id = r.id
             where e.business_id = p_business_id and e.customer_id = a.customer_id and e.event_type = 'visit'
               and e.occurred_at = r.returned_at) as return_amount
    from r
  )
  select jsonb_build_object(
    'messaged_count', (select count(*) from rv where arm = 'messaged'),
    'messaged_returned', (select count(*) from rv where arm = 'messaged' and returned_at is not null),
    'messaged_return_amount', (select coalesce(sum(return_amount), 0) from rv where arm = 'messaged' and returned_at is not null),
    'held_back_count', (select count(*) from rv where arm = 'held_back'),
    'held_back_returned', (select count(*) from rv where arm = 'held_back' and returned_at is not null),
    'held_back_return_amount', (select coalesce(sum(return_amount), 0) from rv where arm = 'held_back' and returned_at is not null),
    'not_sent_count', (select count(*) from rv where arm = 'not_sent')
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.money_back_report(uuid, timestamptz, timestamptz, integer) from public;
grant execute on function public.money_back_report(uuid, timestamptz, timestamptz, integer) to authenticated, service_role;
