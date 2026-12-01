-- 0043 — Security hardening (review of 1 Dec 2026).
--
-- 1. GST invoice functions: no anonymous access; the invoice must match a
--    real, un-cancelled bill of the same business.
-- 2. Reports: never callable without signing in.
-- 3. Packages: a package is only "sold" when the bill really charges for it,
--    only on a fresh bill, and one bill at a time.
-- 4. Cashback never exceeds the bill (no cashback on ₹0 bills).
-- 5. Bills are only written through create_bill()/void_bill(): direct inserts
--    are closed, a cancelled bill can't be un-cancelled, and a bill can't be
--    moved to another business.
-- 6. Customers: a direct write can't change stamps, clear a STOP or move a
--    customer to another business. (create_bill(), the WhatsApp webhook and
--    other server code keep working: they don't run as the signed-in user.)
-- 7. Customer events / messages always belong to their customer's business.
-- 8. WhatsApp connections are only written by the server after Meta has
--    verified the number.
-- 9. Owner digest / summary rows can be claimed ("sending") before the
--    WhatsApp goes out, so two overlapping cron ticks never both send.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------
-- 1. GST invoices
-- ---------------------------------------------------------------------
create or replace function public.create_invoice(p_business_id uuid, p_bill_id uuid, p_doc jsonb)
returns public.invoices language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.invoices;
  v_bill public.bills;
  v_fy text := p_doc->>'fy';
  v_prefix text;
  v_seq integer;
  v_row public.invoices;
  v_taxable numeric := coalesce((p_doc->>'taxable_total')::numeric, 0);
  v_cgst numeric := coalesce((p_doc->>'cgst_total')::numeric, 0);
  v_sgst numeric := coalesce((p_doc->>'sgst_total')::numeric, 0);
  v_igst numeric := coalesce((p_doc->>'igst_total')::numeric, 0);
  v_grand numeric := coalesce((p_doc->>'grand_total')::numeric, 0);
begin
  -- Signed-in members of the business, or the server (service role). Never anonymous.
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or not public.is_business_member(p_business_id)) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  if p_bill_id is null then
    raise exception 'An invoice needs a bill.' using errcode = 'P0001';
  end if;
  select * into v_existing from public.invoices where bill_id = p_bill_id and business_id = p_business_id;
  if found then return v_existing; end if;

  select * into v_bill from public.bills where id = p_bill_id and business_id = p_business_id for update;
  if not found then
    raise exception 'Bill not found.' using errcode = 'P0002';
  end if;
  if v_bill.voided_at is not null then
    raise exception 'This bill was cancelled.' using errcode = 'P0001';
  end if;
  -- Re-check after the lock (two taps at once).
  select * into v_existing from public.invoices where bill_id = p_bill_id;
  if found then return v_existing; end if;

  if p_doc->>'kind' not in ('tax_invoice', 'bill_of_supply') then
    raise exception 'Unknown invoice kind.' using errcode = 'P0001';
  end if;
  if nullif(p_doc->>'customer_id', '')::uuid is distinct from v_bill.customer_id then
    raise exception 'The invoice customer must match the bill.' using errcode = 'P0001';
  end if;
  -- Totals must agree with the bill (₹1 allowed for rounding). Prices
  -- including GST: grand total = bill total. Prices excluding GST: taxable
  -- value = bill total and GST is added on top (at most 28%).
  if v_taxable < 0 or v_cgst < 0 or v_sgst < 0 or v_igst < 0
     or v_taxable > v_bill.total + 1
     or v_grand < v_bill.total - 1
     or v_grand > v_bill.total * 1.28 + 1
     or abs(v_grand - (v_taxable + v_cgst + v_sgst + v_igst)) > 1 then
    raise exception 'Invoice totals don''t match the bill.' using errcode = 'P0001';
  end if;

  select invoice_prefix into v_prefix from public.businesses where id = p_business_id;
  v_seq := public.next_invoice_seq(p_business_id, 'invoice', v_fy);
  insert into public.invoices (
    business_id, bill_id, customer_id, kind, fy, seq, number, supplier, customer_name, customer_gstin, place_of_supply,
    lines, taxable_total, cgst_total, sgst_total, igst_total, grand_total, created_by
  ) values (
    p_business_id, p_bill_id, v_bill.customer_id, p_doc->>'kind', v_fy, v_seq,
    coalesce(v_prefix, 'INV') || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0'),
    p_doc->'supplier', nullif(p_doc->>'customer_name', ''), nullif(p_doc->>'customer_gstin', ''), p_doc->>'place_of_supply',
    p_doc->'lines', v_taxable, v_cgst, v_sgst, v_igst, v_grand, auth.uid()
  ) returning * into v_row;
  return v_row;
end; $$;
revoke all on function public.create_invoice(uuid, uuid, jsonb) from public;
revoke execute on function public.create_invoice(uuid, uuid, jsonb) from anon;
grant execute on function public.create_invoice(uuid, uuid, jsonb) to authenticated, service_role;

create or replace function public.create_credit_note(p_invoice_id uuid, p_reason text, p_fy text)
returns public.credit_notes language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invoices;
  v_seq integer;
  v_row public.credit_notes;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found.' using errcode = 'P0002'; end if;
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or not public.is_business_owner(v_inv.business_id)) then
    raise exception 'Only the owner can cancel an invoice.' using errcode = '42501';
  end if;
  if v_inv.status = 'cancelled' then raise exception 'This invoice is already cancelled.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'Give a reason.' using errcode = 'P0001'; end if;
  v_seq := public.next_invoice_seq(v_inv.business_id, 'credit_note', p_fy);
  insert into public.credit_notes (business_id, invoice_id, fy, seq, number, reason, taxable_total, cgst_total, sgst_total, igst_total, grand_total, created_by)
  values (v_inv.business_id, v_inv.id, p_fy, v_seq, 'CN/' || p_fy || '/' || lpad(v_seq::text, 4, '0'), left(trim(p_reason), 200),
    v_inv.taxable_total, v_inv.cgst_total, v_inv.sgst_total, v_inv.igst_total, v_inv.grand_total, auth.uid())
  returning * into v_row;
  update public.invoices set status = 'cancelled' where id = v_inv.id;
  return v_row;
end; $$;
revoke all on function public.create_credit_note(uuid, text, text) from public;
revoke execute on function public.create_credit_note(uuid, text, text) from anon;
grant execute on function public.create_credit_note(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Reports and other member functions: never anonymous
-- ---------------------------------------------------------------------
do $$
declare
  v_fn text;
begin
  foreach v_fn in array array[
    'public.money_back_report(uuid, timestamptz, timestamptz, integer)',
    'public.owner_day_summary(uuid, timestamptz, timestamptz, integer)',
    'public.day_end_report(uuid, timestamptz, timestamptz)',
    'public.apply_bill_packages(uuid, uuid[], jsonb)',
    'public.reserve_whatsapp_message(uuid, uuid, uuid, text, text, text, text, timestamptz, integer, integer)'
  ] loop
    if to_regprocedure(v_fn) is not null then
      execute format('revoke execute on function %s from anon', v_fn);
      execute format('revoke execute on function %s from public', v_fn);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. Packages
-- ---------------------------------------------------------------------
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
  v_charged integer;
  v_need integer;
begin
  -- One call per bill at a time (a double tap or an offline retry).
  select * into v_bill from public.bills where id = p_bill_id for update;
  if not found then raise exception 'Bill not found.'; end if;
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or not public.is_business_member(v_bill.business_id)) then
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
  -- Packages are applied right after the bill is saved (offline bills reach
  -- the server later, so allow a day), never to an old bill.
  if v_bill.created_at < now() - interval '1 day' then
    raise exception 'Packages can only be added to a new bill.';
  end if;

  foreach v_cp_id in array coalesce(p_sell, '{}'::uuid[]) loop
    select * into v_pkg from public.packages where id = v_cp_id and business_id = v_bill.business_id and active;
    if not found then raise exception 'That package is no longer sold.'; end if;
    -- The bill must charge for each package sold (a "Package: <name>" line at its price).
    select count(*) into v_need from unnest(p_sell) s(id) where s.id = v_pkg.id;
    select coalesce(sum(bi.quantity), 0) into v_charged from public.bill_items bi
      where bi.bill_id = v_bill.id and bi.service_name = 'Package: ' || v_pkg.name and bi.unit_price >= v_pkg.price;
    if v_charged < v_need then raise exception 'The bill must include the package price.'; end if;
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

-- ---------------------------------------------------------------------
-- 4. Cashback never exceeds the bill
-- ---------------------------------------------------------------------
create or replace function public.bills_cap_cashback()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(new.cashback_earned, 0) > 0 and coalesce(new.total, 0) < new.cashback_earned then
    new.cashback_earned := 0;
  end if;
  return new;
end; $$;
drop trigger if exists bills_cap_cashback on public.bills;
create trigger bills_cap_cashback before insert on public.bills
  for each row execute function public.bills_cap_cashback();

create or replace function public.wallet_credits_cap_cashback()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_total numeric;
begin
  if new.bill_id is not null then
    select total into v_total from public.bills where id = new.bill_id;
    if v_total is not null and v_total < new.amount then
      return null; -- skip: a ₹0 (or tiny) bill earns no cashback
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists wallet_credits_cap_cashback on public.wallet_credits;
create trigger wallet_credits_cap_cashback before insert on public.wallet_credits
  for each row execute function public.wallet_credits_cap_cashback();

-- ---------------------------------------------------------------------
-- 5. Bills: only through create_bill() / void_bill()
-- ---------------------------------------------------------------------
drop policy if exists bills_insert_member on public.bills;
drop policy if exists bill_items_insert_member on public.bill_items;

create or replace function public.bills_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.business_id is distinct from old.business_id then
    raise exception 'A bill can''t be moved to another business.' using errcode = '42501';
  end if;
  if old.voided_at is not null and new.voided_at is null then
    raise exception 'A cancelled bill can''t be restored.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists bills_guard on public.bills;
create trigger bills_guard before update on public.bills
  for each row execute function public.bills_guard();

create or replace function public.bill_items_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.business_id is distinct from old.business_id or new.bill_id is distinct from old.bill_id then
    raise exception 'A bill line can''t be moved.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists bill_items_guard on public.bill_items;
create trigger bill_items_guard before update on public.bill_items
  for each row execute function public.bill_items_guard();

-- ---------------------------------------------------------------------
-- 6. Customers: direct writes by signed-in users (staff or owner through
--    the API) can't change stamps, clear a STOP, or move the customer.
--    Server code (service role) and database functions are not limited.
-- ---------------------------------------------------------------------
create or replace function public.customers_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.business_id is distinct from old.business_id then
    raise exception 'A customer can''t be moved to another business.' using errcode = '42501';
  end if;
  if new.stamp_count is distinct from old.stamp_count then
    raise exception 'Stamps change only through a bill.' using errcode = '42501';
  end if;
  -- Only the customer can undo STOP (by replying START on WhatsApp).
  if old.opted_out_at is not null and new.opted_out_at is distinct from old.opted_out_at then
    raise exception 'This customer replied STOP. Only they can turn messages back on.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists customers_guard on public.customers;
create trigger customers_guard before update on public.customers
  for each row execute function public.customers_guard();

-- ---------------------------------------------------------------------
-- 7. Events and messages belong to their customer's business
-- ---------------------------------------------------------------------
drop trigger if exists customer_events_set_business_id on public.customer_events;
create trigger customer_events_set_business_id
  before insert or update of customer_id, business_id on public.customer_events
  for each row execute function public.set_customer_event_business_id();

drop policy if exists customer_events_update_own_business on public.customer_events;
create policy customer_events_update_own_business on public.customer_events for update
  using (public.is_business_member(business_id))
  with check (
    public.is_business_member(business_id)
    and customer_id in (select c.id from public.customers c where public.is_business_member(c.business_id))
  );

-- A message row may name a business only if its customer belongs to it
-- (before, the trigger silently rewrote business_id, so a reservation could
-- be charged to one business while messaging another's customer).
create or replace function public.set_message_business_id()
returns trigger language plpgsql set search_path = '' as $$
declare
  owning_business_id uuid;
begin
  select business_id into owning_business_id
  from public.customers
  where id = new.customer_id;
  if owning_business_id is null then
    raise exception 'customer_id % does not exist', new.customer_id;
  end if;
  if new.business_id is not null and new.business_id <> owning_business_id then
    raise exception 'This customer belongs to another business.' using errcode = '42501';
  end if;
  new.business_id = owning_business_id;
  return new;
end; $$;

-- ---------------------------------------------------------------------
-- 8. WhatsApp connections: written only by the server after verification
-- ---------------------------------------------------------------------
drop policy if exists whatsapp_connections_insert_own_business on public.whatsapp_connections;
drop policy if exists whatsapp_connections_update_own_business on public.whatsapp_connections;

-- ---------------------------------------------------------------------
-- 9. Owner digest / summary: claim before sending
-- ---------------------------------------------------------------------
alter table public.owner_notifications drop constraint if exists owner_notifications_status_check;
alter table public.owner_notifications add constraint owner_notifications_status_check
  check (status in ('sending', 'sent', 'skipped', 'failed'));
