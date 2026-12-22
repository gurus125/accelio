-- Smart offers (founder, 13 Dec 2026: "build this properly").
--
-- Accelio studies the salon (src/lib/offers/planner.ts) and recommends
-- offers. When the owner (or a manager) prepares one, it is stored here with
-- its audience split into:
--   offered   : get the WhatsApp offer (through a normal campaign, reviewed
--               before sending)
--   held_back : a share kept aside on purpose and NOT messaged, so the
--               offer's real effect can be measured
--
--   smart_offers         one row per prepared offer
--   smart_offer_members  who was offered / held back
--   smart_offer_results  offered vs held back: who came back and ₹, per offer
--
-- Idempotent: safe to re-run.

create table if not exists public.smart_offers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  plan_key text not null,
  offer_type text not null,
  title text not null,
  offer_text text not null,
  discount_percent numeric(5, 2) not null default 0,
  mechanic jsonb not null default '{}'::jsonb,
  expected jsonb not null default '{}'::jsonb,
  why jsonb not null default '[]'::jsonb,
  valid_from date not null,
  valid_to date not null,
  holdout_percent integer not null default 20,
  campaign_id uuid references public.campaigns(id) on delete set null,
  status text not null default 'prepared',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.smart_offers drop constraint if exists smart_offers_type_check;
alter table public.smart_offers add constraint smart_offers_type_check
  check (offer_type in ('win_back', 'second_visit', 'slow_day', 'cross_sell', 'revive_service', 'festival', 'gold_thanks', 'prepaid_pack'));
alter table public.smart_offers drop constraint if exists smart_offers_status_check;
alter table public.smart_offers add constraint smart_offers_status_check check (status in ('prepared', 'sent', 'cancelled'));
alter table public.smart_offers drop constraint if exists smart_offers_discount_check;
alter table public.smart_offers add constraint smart_offers_discount_check check (discount_percent >= 0 and discount_percent <= 90);
alter table public.smart_offers drop constraint if exists smart_offers_holdout_check;
alter table public.smart_offers add constraint smart_offers_holdout_check check (holdout_percent >= 0 and holdout_percent <= 50);
alter table public.smart_offers drop constraint if exists smart_offers_dates_check;
alter table public.smart_offers add constraint smart_offers_dates_check check (valid_to >= valid_from);
alter table public.smart_offers drop constraint if exists smart_offers_text_check;
alter table public.smart_offers add constraint smart_offers_text_check check (char_length(offer_text) between 3 and 300 and char_length(title) between 1 and 200);

create index if not exists smart_offers_business_created_idx on public.smart_offers (business_id, created_at desc);
create index if not exists smart_offers_business_type_idx on public.smart_offers (business_id, offer_type);
-- The same recommended offer can't be prepared twice for the same day (a double tap).
create unique index if not exists smart_offers_one_per_plan_day
  on public.smart_offers (business_id, plan_key, valid_from) where status <> 'cancelled';

create table if not exists public.smart_offer_members (
  offer_id uuid not null references public.smart_offers(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  group_name text not null,
  segment text,
  primary key (offer_id, customer_id)
);
alter table public.smart_offer_members drop constraint if exists smart_offer_members_group_check;
alter table public.smart_offer_members add constraint smart_offer_members_group_check check (group_name in ('offered', 'held_back'));
create index if not exists smart_offer_members_business_idx on public.smart_offer_members (business_id);
create index if not exists smart_offer_members_customer_idx on public.smart_offer_members (customer_id);

alter table public.smart_offers enable row level security;
alter table public.smart_offer_members enable row level security;
revoke all on public.smart_offers from anon;
revoke all on public.smart_offer_members from anon;

drop policy if exists smart_offers_select on public.smart_offers;
create policy smart_offers_select on public.smart_offers
  for select using (public.is_business_member(business_id));
drop policy if exists smart_offers_insert on public.smart_offers;
create policy smart_offers_insert on public.smart_offers
  for insert with check (
    public.is_business_manager(business_id)
    and (campaign_id is null or campaign_id in (select c.id from public.campaigns c where c.business_id = smart_offers.business_id))
  );
drop policy if exists smart_offers_update on public.smart_offers;
create policy smart_offers_update on public.smart_offers
  for update using (public.is_business_manager(business_id))
  with check (
    public.is_business_manager(business_id)
    and (campaign_id is null or campaign_id in (select c.id from public.campaigns c where c.business_id = smart_offers.business_id))
  );

drop policy if exists smart_offer_members_select on public.smart_offer_members;
create policy smart_offer_members_select on public.smart_offer_members
  for select using (public.is_business_member(business_id));
drop policy if exists smart_offer_members_insert on public.smart_offer_members;
create policy smart_offer_members_insert on public.smart_offer_members
  for insert with check (
    public.is_business_manager(business_id)
    and offer_id in (select o.id from public.smart_offers o where o.business_id = smart_offer_members.business_id)
    and customer_id in (select c.id from public.customers c where c.business_id = smart_offer_members.business_id)
  );

-- Offered vs held back for each of the business's offers: who came back
-- (any visit from the day it was prepared to the day after it ended, in the
-- salon's time zone) and the ₹ those visits brought. Runs as the caller, so
-- row level security limits it to their own business.
create or replace function public.smart_offer_results(p_business_id uuid)
returns table (
  offer_id uuid,
  offered integer,
  offered_returned integer,
  held_back integer,
  held_returned integer,
  offered_sales numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with offers as (
    select o.id, o.created_at,
      ((o.valid_to + 2)::timestamp at time zone coalesce(nullif(b.timezone, ''), 'Asia/Kolkata')) as ends_at
    from public.smart_offers o
    join public.businesses b on b.id = o.business_id
    where o.business_id = p_business_id and o.status <> 'cancelled'
  ),
  member_visits as (
    select m.offer_id, m.customer_id, m.group_name,
      count(e.id) > 0 as returned,
      coalesce(sum(e.amount), 0) as sales
    from public.smart_offer_members m
    join offers o on o.id = m.offer_id
    left join public.customer_events e
      on e.customer_id = m.customer_id
     and e.business_id = p_business_id
     and e.event_type = 'visit'
     and e.occurred_at >= o.created_at
     and e.occurred_at < o.ends_at
    where m.business_id = p_business_id
    group by m.offer_id, m.customer_id, m.group_name
  )
  select
    mv.offer_id,
    count(*) filter (where mv.group_name = 'offered')::integer,
    count(*) filter (where mv.group_name = 'offered' and mv.returned)::integer,
    count(*) filter (where mv.group_name = 'held_back')::integer,
    count(*) filter (where mv.group_name = 'held_back' and mv.returned)::integer,
    coalesce(sum(mv.sales) filter (where mv.group_name = 'offered'), 0)
  from member_visits mv
  group by mv.offer_id;
$$;
revoke all on function public.smart_offer_results(uuid) from public;
revoke execute on function public.smart_offer_results(uuid) from anon;
grant execute on function public.smart_offer_results(uuid) to authenticated, service_role;
