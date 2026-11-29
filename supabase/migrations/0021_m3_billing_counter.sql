-- Milestone 3 — the billing counter.
--
--   businesses.salon_type   salon | parlour | unisex (drives preset price
--                           lists and whether new customers need a gender)
--   customers.gender        female | male | other (optional)
--   services                the business's price list: name, price, default
--                           return days. Every insert/update is copied into
--                           service_baselines, so the opportunity engine
--                           learns the return cycle from the price list.
--   staff_members           names to attribute each bill line to (staff
--                           don't need a login)
--   bills, bill_items       a bill: line items, staff per item, discount,
--                           payment mode (cash / upi / card), total
--   customer_events.bill_id each saved bill creates one `visit` event per
--                           line (same timestamp = one visit) — the events
--                           the opportunity engine already reads
--   create_bill(...)        saves all of the above atomically
--   day_end_report(...)     the day-end totals, aggregated in SQL
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- Business type + customer gender
-- ---------------------------------------------------------------------------
alter table public.businesses add column if not exists salon_type text;
alter table public.businesses drop constraint if exists businesses_salon_type_check;
alter table public.businesses add constraint businesses_salon_type_check
  check (salon_type is null or salon_type in ('salon', 'parlour', 'unisex'));

-- Best guess from the free-text business_type chosen at onboarding.
update public.businesses
set salon_type = case
  when business_type ~* 'unisex' then 'unisex'
  when business_type ~* '(parlou?r|beauty)' then 'parlour'
  when business_type ~* '(salon|barber|hair)' then 'salon'
end
where salon_type is null and business_type ~* '(unisex|parlou?r|beauty|salon|barber|hair)';

alter table public.customers add column if not exists gender text;
alter table public.customers drop constraint if exists customers_gender_check;
alter table public.customers add constraint customers_gender_check
  check (gender is null or gender in ('female', 'male', 'other'));

-- Counter search by phone digits / name.
create index if not exists customers_business_id_phone_idx on public.customers (business_id, phone);

-- ---------------------------------------------------------------------------
-- services (price list)
-- ---------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  price numeric(10, 2) not null default 0 check (price >= 0 and price <= 1000000),
  default_return_days integer check (default_return_days is null or (default_return_days > 0 and default_return_days <= 3650)),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists services_business_id_name_key on public.services (business_id, lower(name));
create index if not exists services_business_id_idx on public.services (business_id);
create index if not exists services_business_id_active_idx on public.services (business_id, active, sort_order);

drop trigger if exists services_set_updated_at on public.services;
create trigger services_set_updated_at before update on public.services
  for each row execute function public.set_updated_at();

alter table public.services enable row level security;
drop policy if exists services_select_member on public.services;
create policy services_select_member on public.services for select using (public.is_business_member(business_id));
drop policy if exists services_insert_owner on public.services;
create policy services_insert_owner on public.services for insert with check (public.is_business_owner(business_id));
drop policy if exists services_update_owner on public.services;
create policy services_update_owner on public.services for update
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
drop policy if exists services_delete_owner on public.services;
create policy services_delete_owner on public.services for delete using (public.is_business_owner(business_id));

-- The price list's return days feed the opportunity engine (tier 1
-- baselines), so there is one place to set them.
create or replace function public.sync_service_baseline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.default_return_days is not null then
    insert into public.service_baselines (business_id, service, expected_return_days)
    values (new.business_id, new.name, new.default_return_days)
    on conflict (business_id, lower(service))
    do update set expected_return_days = excluded.expected_return_days, updated_at = now();
  end if;
  return new;
end;
$$;
revoke all on function public.sync_service_baseline() from public;

drop trigger if exists services_sync_baseline on public.services;
create trigger services_sync_baseline after insert or update of name, default_return_days on public.services
  for each row execute function public.sync_service_baseline();

-- ---------------------------------------------------------------------------
-- staff_members
-- ---------------------------------------------------------------------------
create table if not exists public.staff_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_members_business_id_idx on public.staff_members (business_id, active);

drop trigger if exists staff_members_set_updated_at on public.staff_members;
create trigger staff_members_set_updated_at before update on public.staff_members
  for each row execute function public.set_updated_at();

alter table public.staff_members enable row level security;
drop policy if exists staff_members_select_member on public.staff_members;
create policy staff_members_select_member on public.staff_members for select using (public.is_business_member(business_id));
drop policy if exists staff_members_insert_owner on public.staff_members;
create policy staff_members_insert_owner on public.staff_members for insert with check (public.is_business_owner(business_id));
drop policy if exists staff_members_update_owner on public.staff_members;
create policy staff_members_update_owner on public.staff_members for update
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
drop policy if exists staff_members_delete_owner on public.staff_members;
create policy staff_members_delete_owner on public.staff_members for delete using (public.is_business_owner(business_id));

-- ---------------------------------------------------------------------------
-- bills + bill_items
-- ---------------------------------------------------------------------------
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  bill_number integer not null,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  total numeric(10, 2) not null check (total >= 0),
  payment_mode text not null check (payment_mode in ('cash', 'upi', 'card')),
  notes text,
  billed_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint bills_total_matches check (total = subtotal - discount)
);
create unique index if not exists bills_business_id_bill_number_key on public.bills (business_id, bill_number);
create index if not exists bills_business_id_idx on public.bills (business_id);
create index if not exists bills_business_id_billed_at_idx on public.bills (business_id, billed_at desc);
create index if not exists bills_customer_id_idx on public.bills (customer_id, billed_at desc);

create table if not exists public.bill_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  service_name text not null check (length(trim(service_name)) between 1 and 80),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null default 1 check (quantity between 1 and 50),
  line_total numeric(10, 2) not null check (line_total >= 0),
  -- line_total minus this line's share of the bill discount (what the
  -- visit event records as the amount spent)
  net_amount numeric(10, 2) not null check (net_amount >= 0),
  staff_member_id uuid references public.staff_members(id) on delete set null,
  staff_name text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists bill_items_bill_id_idx on public.bill_items (bill_id);
create index if not exists bill_items_business_id_idx on public.bill_items (business_id);
create index if not exists bill_items_staff_member_id_idx on public.bill_items (business_id, staff_member_id);

alter table public.bills enable row level security;
alter table public.bill_items enable row level security;

drop policy if exists bills_select_member on public.bills;
create policy bills_select_member on public.bills for select using (public.is_business_member(business_id));
drop policy if exists bills_insert_member on public.bills;
create policy bills_insert_member on public.bills for insert with check (public.is_business_member(business_id));
drop policy if exists bills_update_owner on public.bills;
create policy bills_update_owner on public.bills for update
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
drop policy if exists bills_delete_owner on public.bills;
create policy bills_delete_owner on public.bills for delete using (public.is_business_owner(business_id));

drop policy if exists bill_items_select_member on public.bill_items;
create policy bill_items_select_member on public.bill_items for select using (public.is_business_member(business_id));
drop policy if exists bill_items_insert_member on public.bill_items;
create policy bill_items_insert_member on public.bill_items for insert with check (public.is_business_member(business_id));
drop policy if exists bill_items_update_owner on public.bill_items;
create policy bill_items_update_owner on public.bill_items for update
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
drop policy if exists bill_items_delete_owner on public.bill_items;
create policy bill_items_delete_owner on public.bill_items for delete using (public.is_business_owner(business_id));

-- Drift fix: the app has written customer_events.created_by since Phase 15
-- but no migration in this repo created it (a fresh database built from
-- these files failed on "add activity"). No-op where it already exists.
alter table public.customer_events add column if not exists created_by uuid references auth.users(id);

alter table public.customer_events add column if not exists bill_id uuid references public.bills(id) on delete cascade;
create index if not exists customer_events_bill_id_idx on public.customer_events (bill_id) where bill_id is not null;
create index if not exists customer_events_business_type_occurred_idx
  on public.customer_events (business_id, event_type, occurred_at);

-- ---------------------------------------------------------------------------
-- create_bill — one atomic save. SECURITY INVOKER: the caller's RLS
-- applies to every insert. Amounts are recomputed and checked here; the
-- app's per-line discount split (src/lib/counter/bill.ts) must add up.
--
-- p_items: [{"service_id": uuid|null, "service_name": text,
--            "unit_price": number, "quantity": int, "net_amount": number,
--            "staff_member_id": uuid|null, "note": text|null}]
-- ---------------------------------------------------------------------------
create or replace function public.create_bill(
  p_business_id uuid,
  p_customer_id uuid,
  p_items jsonb,
  p_discount numeric,
  p_payment_mode text,
  p_notes text default null
)
returns public.bills
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_subtotal numeric(10, 2);
  v_net numeric(10, 2);
  v_number integer;
  v_item jsonb;
  v_staff_name text;
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A bill needs at least one item.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'A bill can have at most 50 items.';
  end if;
  if p_customer_id is not null and not exists (
    select 1 from public.customers c where c.id = p_customer_id and c.business_id = p_business_id
  ) then
    raise exception 'Customer not found.';
  end if;

  select coalesce(sum(round((i->>'unit_price')::numeric, 2) * coalesce((i->>'quantity')::int, 1)), 0),
         coalesce(sum(round((i->>'net_amount')::numeric, 2)), 0)
    into v_subtotal, v_net
  from jsonb_array_elements(p_items) i;

  if coalesce(p_discount, 0) < 0 or coalesce(p_discount, 0) > v_subtotal then
    raise exception 'Discount must be between 0 and the bill subtotal.';
  end if;
  if v_net <> v_subtotal - coalesce(p_discount, 0) then
    raise exception 'Bill lines do not add up to the total.';
  end if;

  -- Sequential bill numbers per business.
  perform pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':bill_number', 0));
  select coalesce(max(b.bill_number), 0) + 1 into v_number from public.bills b where b.business_id = p_business_id;

  insert into public.bills (business_id, customer_id, bill_number, subtotal, discount, total, payment_mode, notes, created_by)
  values (p_business_id, p_customer_id, v_number, v_subtotal, coalesce(p_discount, 0), v_subtotal - coalesce(p_discount, 0),
          p_payment_mode, nullif(trim(coalesce(p_notes, '')), ''), auth.uid())
  returning * into v_bill;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_staff_name := null;
    if nullif(v_item->>'staff_member_id', '') is not null then
      select s.name into v_staff_name from public.staff_members s
      where s.id = (v_item->>'staff_member_id')::uuid and s.business_id = p_business_id;
    end if;

    insert into public.bill_items (business_id, bill_id, service_id, service_name, unit_price, quantity, line_total,
                                   net_amount, staff_member_id, staff_name, note)
    values (
      p_business_id,
      v_bill.id,
      nullif(v_item->>'service_id', '')::uuid,
      trim(v_item->>'service_name'),
      round((v_item->>'unit_price')::numeric, 2),
      coalesce((v_item->>'quantity')::int, 1),
      round((v_item->>'unit_price')::numeric, 2) * coalesce((v_item->>'quantity')::int, 1),
      round((v_item->>'net_amount')::numeric, 2),
      case when v_staff_name is null then null else (v_item->>'staff_member_id')::uuid end,
      v_staff_name,
      nullif(trim(coalesce(v_item->>'note', '')), '')
    );

    -- One visit event per line, all at the bill's timestamp (the engine
    -- treats same-timestamp events as one visit, but learns each
    -- service's own return cycle).
    if p_customer_id is not null then
      insert into public.customer_events (business_id, customer_id, event_type, service, amount, occurred_at, notes, created_by, bill_id)
      values (p_business_id, p_customer_id, 'visit', trim(v_item->>'service_name'),
              round((v_item->>'net_amount')::numeric, 2), v_bill.billed_at, 'Bill #' || v_number, auth.uid(), v_bill.id);
    end if;
  end loop;

  return v_bill;
end;
$$;

revoke all on function public.create_bill(uuid, uuid, jsonb, numeric, text, text) from public;
grant execute on function public.create_bill(uuid, uuid, jsonb, numeric, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- day_end_report — totals for [p_from, p_to), aggregated in SQL (never
-- capped at 1,000 rows). The app passes the business-local day boundaries.
-- ---------------------------------------------------------------------------
create or replace function public.day_end_report(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;

  with day_bills as (
    select b.* from public.bills b
    where b.business_id = p_business_id and b.billed_at >= p_from and b.billed_at < p_to
  ),
  day_items as (
    select i.* from public.bill_items i join day_bills b on b.id = i.bill_id
  ),
  day_customers as (
    select distinct b.customer_id from day_bills b where b.customer_id is not null
  ),
  first_seen as (
    -- A customer is "new" when they had no visit before this day.
    select dc.customer_id,
           not exists (
             select 1 from public.customer_events e
             where e.business_id = p_business_id and e.customer_id = dc.customer_id
               and e.event_type = 'visit' and e.occurred_at < p_from
           ) as is_new
    from day_customers dc
  )
  select jsonb_build_object(
    'bill_count', (select count(*) from day_bills),
    'total_sales', (select coalesce(sum(total), 0) from day_bills),
    'total_discount', (select coalesce(sum(discount), 0) from day_bills),
    'by_payment_mode', (
      select coalesce(jsonb_object_agg(payment_mode, jsonb_build_object('count', n, 'amount', amount)), '{}'::jsonb)
      from (select payment_mode, count(*) n, sum(total) amount from day_bills group by payment_mode) pm
    ),
    'by_staff', (
      select coalesce(jsonb_agg(jsonb_build_object('staff', staff, 'amount', amount, 'items', items) order by amount desc), '[]'::jsonb)
      from (
        select coalesce(staff_name, 'Not assigned') staff, sum(net_amount) amount, sum(quantity) items
        from day_items group by coalesce(staff_name, 'Not assigned')
      ) s
    ),
    'top_services', (
      select coalesce(jsonb_agg(jsonb_build_object('service', service_name, 'count', n, 'amount', amount) order by n desc, amount desc), '[]'::jsonb)
      from (
        select service_name, sum(quantity) n, sum(net_amount) amount
        from day_items group by service_name order by sum(quantity) desc, sum(net_amount) desc limit 10
      ) t
    ),
    'new_customers', (select count(*) from first_seen where is_new),
    'returning_customers', (select count(*) from first_seen where not is_new),
    'guest_bills', (select count(*) from day_bills where customer_id is null)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.day_end_report(uuid, timestamptz, timestamptz) from public;
grant execute on function public.day_end_report(uuid, timestamptz, timestamptz) to authenticated, service_role;
