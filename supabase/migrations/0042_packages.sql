-- 0042 — Packages / prepaid membership ("5 facials for ₹2,500, valid 6 months").
--
--  * packages: what the salon sells (owner defines; services and sessions).
--  * customer_packages + customer_package_items: what a customer bought,
--    with sessions remaining per service, and when it expires.
--  * package_redemptions: each session used, on which bill.
--  * apply_bill_packages(bill, sell, use): run right after a bill is saved
--    at the counter: creates the packages sold on it and uses sessions.
--    Safe to call twice for the same bill (does nothing the second time).
--  * When a bill is fixed (voided), a trigger gives back the sessions it
--    used and cancels the packages it sold.
-- Idempotent.

create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  price numeric(10, 2) not null check (price >= 0),
  validity_days integer not null default 180 check (validity_days between 1 and 1095),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 10),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists packages_business_idx on public.packages (business_id);
alter table public.packages enable row level security;
drop policy if exists packages_select_member on public.packages;
create policy packages_select_member on public.packages for select using (public.is_business_member(business_id));
drop policy if exists packages_insert_owner on public.packages;
create policy packages_insert_owner on public.packages for insert with check (public.is_business_owner(business_id));
drop policy if exists packages_update_owner on public.packages;
create policy packages_update_owner on public.packages for update using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

create table if not exists public.customer_packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  package_id uuid references public.packages(id) on delete set null,
  bill_id uuid references public.bills(id) on delete set null,
  name text not null,
  price_paid numeric(10, 2) not null default 0,
  bought_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'used_up', 'expired', 'cancelled')),
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists customer_packages_business_idx on public.customer_packages (business_id);
create index if not exists customer_packages_customer_idx on public.customer_packages (customer_id, status);
create index if not exists customer_packages_expiring_idx on public.customer_packages (business_id, expires_at) where status = 'active';
create unique index if not exists customer_packages_bill_package_key on public.customer_packages (bill_id, package_id) where bill_id is not null;
alter table public.customer_packages enable row level security;
drop policy if exists customer_packages_select_member on public.customer_packages;
create policy customer_packages_select_member on public.customer_packages for select using (public.is_business_member(business_id));

create table if not exists public.customer_package_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_package_id uuid not null references public.customer_packages(id) on delete cascade,
  service_name text not null,
  total integer not null check (total between 1 and 100),
  remaining integer not null check (remaining >= 0),
  constraint customer_package_items_remaining_le_total check (remaining <= total)
);
create index if not exists customer_package_items_business_idx on public.customer_package_items (business_id);
create index if not exists customer_package_items_package_idx on public.customer_package_items (customer_package_id);
alter table public.customer_package_items enable row level security;
drop policy if exists customer_package_items_select_member on public.customer_package_items;
create policy customer_package_items_select_member on public.customer_package_items for select using (public.is_business_member(business_id));

create table if not exists public.package_redemptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_package_id uuid not null references public.customer_packages(id) on delete cascade,
  item_id uuid not null references public.customer_package_items(id) on delete cascade,
  bill_id uuid references public.bills(id) on delete set null,
  quantity integer not null default 1 check (quantity between 1 and 10),
  created_at timestamptz not null default now()
);
create index if not exists package_redemptions_business_idx on public.package_redemptions (business_id);
create index if not exists package_redemptions_bill_idx on public.package_redemptions (bill_id);
alter table public.package_redemptions enable row level security;
drop policy if exists package_redemptions_select_member on public.package_redemptions;
create policy package_redemptions_select_member on public.package_redemptions for select using (public.is_business_member(business_id));

create or replace function public.apply_bill_packages(p_bill_id uuid, p_sell uuid[], p_use jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_pkg public.packages;
  v_cp_id uuid;
  v_item jsonb;
  v_use jsonb;
  v_row public.customer_package_items;
  v_cp public.customer_packages;
  v_qty integer;
  v_sold integer := 0;
  v_used integer := 0;
begin
  select * into v_bill from public.bills where id = p_bill_id;
  if not found then raise exception 'Bill not found.'; end if;
  if not public.is_business_member(v_bill.business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  if v_bill.voided_at is not null then raise exception 'This bill was cancelled.'; end if;
  if (coalesce(array_length(p_sell, 1), 0) > 0 or coalesce(jsonb_array_length(p_use), 0) > 0) and v_bill.customer_id is null then
    raise exception 'Packages need a customer on the bill.';
  end if;
  -- Already applied (a retry of the same bill): nothing to do.
  if exists (select 1 from public.customer_packages where bill_id = p_bill_id)
     or exists (select 1 from public.package_redemptions where bill_id = p_bill_id) then
    return jsonb_build_object('sold', 0, 'used', 0, 'repeat', true);
  end if;

  foreach v_cp_id in array coalesce(p_sell, '{}'::uuid[]) loop
    select * into v_pkg from public.packages where id = v_cp_id and business_id = v_bill.business_id and active;
    if not found then raise exception 'That package is no longer sold.'; end if;
    insert into public.customer_packages (business_id, customer_id, package_id, bill_id, name, price_paid, bought_at, expires_at)
    values (v_bill.business_id, v_bill.customer_id, v_pkg.id, v_bill.id, v_pkg.name, v_pkg.price, v_bill.billed_at,
            v_bill.billed_at + make_interval(days => v_pkg.validity_days))
    returning id into v_cp_id;
    for v_item in select * from jsonb_array_elements(v_pkg.items) loop
      insert into public.customer_package_items (business_id, customer_package_id, service_name, total, remaining)
      values (v_bill.business_id, v_cp_id, trim(v_item->>'service_name'), (v_item->>'sessions')::int, (v_item->>'sessions')::int);
    end loop;
    v_sold := v_sold + 1;
  end loop;

  for v_use in select * from jsonb_array_elements(coalesce(p_use, '[]'::jsonb)) loop
    v_qty := greatest(1, least(10, coalesce((v_use->>'quantity')::int, 1)));
    select * into v_cp from public.customer_packages
    where id = (v_use->>'customer_package_id')::uuid and business_id = v_bill.business_id and customer_id = v_bill.customer_id
    for update;
    if not found or v_cp.status <> 'active' then raise exception 'That package can''t be used any more.'; end if;
    if v_cp.expires_at < v_bill.billed_at then raise exception 'That package has expired.'; end if;
    select * into v_row from public.customer_package_items
    where customer_package_id = v_cp.id and lower(service_name) = lower(trim(v_use->>'service_name'))
    for update;
    if not found then raise exception 'That service isn''t in the package.'; end if;
    if v_row.remaining < v_qty then raise exception 'Not enough sessions left in the package.'; end if;
    update public.customer_package_items set remaining = remaining - v_qty where id = v_row.id;
    insert into public.package_redemptions (business_id, customer_package_id, item_id, bill_id, quantity)
    values (v_bill.business_id, v_cp.id, v_row.id, v_bill.id, v_qty);
    if not exists (select 1 from public.customer_package_items where customer_package_id = v_cp.id and remaining > 0) then
      update public.customer_packages set status = 'used_up' where id = v_cp.id;
    end if;
    v_used := v_used + v_qty;
  end loop;

  return jsonb_build_object('sold', v_sold, 'used', v_used, 'repeat', false);
end;
$$;
revoke all on function public.apply_bill_packages(uuid, uuid[], jsonb) from public;
revoke execute on function public.apply_bill_packages(uuid, uuid[], jsonb) from anon;
grant execute on function public.apply_bill_packages(uuid, uuid[], jsonb) to authenticated, service_role;

-- A fixed (voided) bill gives back the sessions it used and cancels the packages it sold.
create or replace function public.bills_void_packages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r record;
begin
  if new.voided_at is not null and old.voided_at is null then
    for v_r in select * from public.package_redemptions where bill_id = new.id loop
      update public.customer_package_items set remaining = least(total, remaining + v_r.quantity) where id = v_r.item_id;
      update public.customer_packages set status = 'active' where id = v_r.customer_package_id and status = 'used_up';
    end loop;
    delete from public.package_redemptions where bill_id = new.id;
    update public.customer_packages set status = 'cancelled' where bill_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists bills_void_packages on public.bills;
create trigger bills_void_packages after update of voided_at on public.bills for each row execute function public.bills_void_packages();
