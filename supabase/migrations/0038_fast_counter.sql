-- 0038 — Fast counter.
--
--  * bills.client_ref: the phone gives every bill an id before saving, so
--    a double tap, a retry or an offline bill sent again never makes two
--    bills (create_bill returns the first one).
--  * create_bill(p_billed_at): a bill saved on the phone while offline
--    keeps the time it was really made (up to 7 days back).
--  * Split payment (part cash, part UPI, part card): payment_mode 'split'
--    with paid_cash / paid_upi / paid_card; the day report adds each part
--    to its own column.
--  * businesses.upi_id: for the UPI QR code with the bill amount filled in.
--
-- Idempotent. Replaces the 8-argument create_bill with an 11-argument one
-- (the old app calls still work: the new arguments have defaults).

alter table public.businesses add column if not exists upi_id text;
alter table public.businesses drop constraint if exists businesses_upi_id_check;
alter table public.businesses add constraint businesses_upi_id_check
  check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,64}$');

alter table public.bills add column if not exists client_ref uuid;
create unique index if not exists bills_business_client_ref_key on public.bills (business_id, client_ref) where client_ref is not null;

alter table public.bills add column if not exists paid_cash numeric(10, 2);
alter table public.bills add column if not exists paid_upi numeric(10, 2);
alter table public.bills add column if not exists paid_card numeric(10, 2);
alter table public.bills drop constraint if exists bills_payment_mode_check;
alter table public.bills add constraint bills_payment_mode_check check (payment_mode in ('cash', 'upi', 'card', 'split'));
alter table public.bills drop constraint if exists bills_split_check;
alter table public.bills add constraint bills_split_check check (
  (payment_mode <> 'split' and paid_cash is null and paid_upi is null and paid_card is null)
  or (payment_mode = 'split' and paid_cash >= 0 and paid_upi >= 0 and paid_card >= 0 and paid_cash + paid_upi + paid_card = amount_due)
);

drop function if exists public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean);

create or replace function public.create_bill(
  p_business_id uuid,
  p_customer_id uuid,
  p_items jsonb,
  p_discount numeric,
  p_payment_mode text,
  p_notes text default null,
  p_wallet_use numeric default 0,
  p_stamp_reward boolean default false,
  p_client_ref uuid default null,
  p_split jsonb default null,
  p_billed_at timestamptz default null
)
returns public.bills
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business public.businesses;
  v_bill public.bills;
  v_subtotal numeric(10, 2);
  v_net numeric(10, 2);
  v_total numeric(10, 2);
  v_wallet numeric(10, 2) := round(coalesce(p_wallet_use, 0), 2);
  v_balance numeric(10, 2);
  v_left numeric(10, 2);
  v_take numeric(10, 2);
  v_credit record;
  v_stamps integer;
  v_cashback numeric(10, 2) := 0;
  v_number integer;
  v_item jsonb;
  v_staff_name text;
  v_existing public.bills;
  v_billed_at timestamptz := coalesce(p_billed_at, now());
  v_cash numeric(10, 2);
  v_upi numeric(10, 2);
  v_card numeric(10, 2);
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  select * into v_business from public.businesses where id = p_business_id;

  -- Same bill sent twice (double tap, retry, offline sync): return the first one.
  if p_client_ref is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':bill_ref:' || p_client_ref::text, 0));
    select * into v_existing from public.bills where business_id = p_business_id and client_ref = p_client_ref;
    if found then
      return v_existing;
    end if;
  end if;
  if v_billed_at > now() + interval '10 minutes' then
    raise exception 'Bill time is in the future. Check the phone''s clock.';
  end if;
  if v_billed_at < now() - interval '7 days' then
    raise exception 'Bills older than 7 days can''t be added.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A bill needs at least one item.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'A bill can have at most 50 items.';
  end if;
  if p_payment_mode not in ('cash', 'upi', 'card', 'split') then
    raise exception 'Invalid payment mode.';
  end if;
  if p_customer_id is not null then
    select stamp_count into v_stamps from public.customers c
    where c.id = p_customer_id and c.business_id = p_business_id
    for update;
    if not found then
      raise exception 'Customer not found.';
    end if;
  elsif v_wallet > 0 or p_stamp_reward then
    raise exception 'Wallet and stamp rewards need a customer.';
  end if;

  select coalesce(sum(round((i->>'unit_price')::numeric, 2) * coalesce((i->>'quantity')::int, 1)), 0),
         coalesce(sum(round((i->>'net_amount')::numeric, 2)), 0)
    into v_subtotal, v_net
  from jsonb_array_elements(p_items) i;

  if coalesce(p_discount, 0) < 0 or coalesce(p_discount, 0) > v_subtotal then
    raise exception 'Discount must be between 0 and the bill subtotal.';
  end if;
  v_total := v_subtotal - coalesce(p_discount, 0);
  if v_net <> v_total then
    raise exception 'Bill lines do not add up to the total.';
  end if;

  if p_stamp_reward and not (v_business.stamp_target > 0 and v_stamps >= v_business.stamp_target - 1) then
    raise exception 'This customer has not earned the stamp reward yet.';
  end if;

  if v_wallet < 0 or v_wallet > v_total then
    raise exception 'Wallet amount must be between 0 and the bill total.';
  end if;
  if v_wallet > 0 then
    select coalesce(sum(remaining), 0) into v_balance from public.wallet_credits
    where business_id = p_business_id and customer_id = p_customer_id and remaining > 0 and expires_at > now();
    if v_wallet > v_balance then
      raise exception 'Not enough wallet balance.';
    end if;
  end if;

  -- Split payment: the parts must add up to what the customer pays.
  if p_payment_mode = 'split' then
    v_cash := round(coalesce((p_split->>'cash')::numeric, 0), 2);
    v_upi := round(coalesce((p_split->>'upi')::numeric, 0), 2);
    v_card := round(coalesce((p_split->>'card')::numeric, 0), 2);
    if v_cash < 0 or v_upi < 0 or v_card < 0 or v_cash + v_upi + v_card <> v_total - v_wallet then
      raise exception 'Split payment must add up to the amount to pay.';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':bill_number', 0));
  select coalesce(max(b.bill_number), 0) + 1 into v_number from public.bills b where b.business_id = p_business_id;

  if p_customer_id is not null and v_business.wallet_cashback_per_visit > 0 then
    v_cashback := v_business.wallet_cashback_per_visit;
  end if;

  insert into public.bills (business_id, customer_id, bill_number, subtotal, discount, total, payment_mode, notes, created_by,
                            wallet_used, amount_due, cashback_earned, stamp_reward_applied, client_ref, billed_at,
                            paid_cash, paid_upi, paid_card)
  values (p_business_id, p_customer_id, v_number, v_subtotal, coalesce(p_discount, 0), v_total, p_payment_mode,
          nullif(trim(coalesce(p_notes, '')), ''), auth.uid(), v_wallet, v_total - v_wallet, v_cashback, coalesce(p_stamp_reward, false),
          p_client_ref, v_billed_at, v_cash, v_upi, v_card)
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
      p_business_id, v_bill.id,
      (select s.id from public.services s where s.id = nullif(v_item->>'service_id', '')::uuid and s.business_id = p_business_id),
      trim(v_item->>'service_name'),
      round((v_item->>'unit_price')::numeric, 2),
      coalesce((v_item->>'quantity')::int, 1),
      round((v_item->>'unit_price')::numeric, 2) * coalesce((v_item->>'quantity')::int, 1),
      round((v_item->>'net_amount')::numeric, 2),
      case when v_staff_name is null then null else (v_item->>'staff_member_id')::uuid end,
      v_staff_name,
      nullif(trim(coalesce(v_item->>'note', '')), '')
    );

    if p_customer_id is not null then
      insert into public.customer_events (business_id, customer_id, event_type, service, amount, occurred_at, notes, created_by, bill_id)
      values (p_business_id, p_customer_id, 'visit', trim(v_item->>'service_name'),
              round((v_item->>'net_amount')::numeric, 2), v_bill.billed_at,
              'Bill #' || v_number || coalesce(' — ' || nullif(trim(coalesce(v_item->>'note', '')), ''), ''),
              auth.uid(), v_bill.id);
    end if;
  end loop;

  -- Spend wallet credits, soonest-expiring first.
  v_left := v_wallet;
  if v_left > 0 then
    for v_credit in
      select id, remaining from public.wallet_credits
      where business_id = p_business_id and customer_id = p_customer_id and remaining > 0 and expires_at > now()
      order by expires_at, created_at
      for update
    loop
      exit when v_left <= 0;
      v_take := least(v_left, v_credit.remaining);
      update public.wallet_credits set remaining = remaining - v_take where id = v_credit.id;
      v_left := v_left - v_take;
    end loop;
  end if;

  if v_cashback > 0 then
    insert into public.wallet_credits (business_id, customer_id, bill_id, amount, remaining, expires_at)
    values (p_business_id, p_customer_id, v_bill.id, v_cashback, v_cashback,
            v_bill.billed_at + make_interval(days => v_business.wallet_expiry_days));
  end if;

  -- Stamp card: this visit earns a stamp, or uses the reward (back to 0).
  if p_customer_id is not null and v_business.stamp_target > 0 then
    update public.customers
    set stamp_count = case when p_stamp_reward then 0 else stamp_count + 1 end
    where id = p_customer_id and business_id = p_business_id;
  end if;

  return v_bill;
end;
$$;


revoke all on function public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean, uuid, jsonb, timestamptz) from public;
revoke execute on function public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean, uuid, jsonb, timestamptz) from anon;
grant execute on function public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean, uuid, jsonb, timestamptz) to authenticated, service_role;

-- Day report: each part of a split payment counts in its own column.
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
    'total_collected', (select coalesce(sum(amount_due), 0) from day_bills),
    'wallet_used', (select coalesce(sum(wallet_used), 0) from day_bills),
    'cashback_given', (select coalesce(sum(cashback_earned), 0) from day_bills),
    'stamp_rewards', (select count(*) from day_bills where stamp_reward_applied),
    'by_payment_mode', (
      select coalesce(jsonb_object_agg(payment_mode, jsonb_build_object('count', n, 'amount', amount)), '{}'::jsonb)
      from (
        select v.mode payment_mode, count(*) n, sum(v.amt) amount
        from day_bills b
        cross join lateral (values
          ('cash', case when b.payment_mode = 'split' then b.paid_cash when b.payment_mode = 'cash' then b.amount_due else 0 end),
          ('upi', case when b.payment_mode = 'split' then b.paid_upi when b.payment_mode = 'upi' then b.amount_due else 0 end),
          ('card', case when b.payment_mode = 'split' then b.paid_card when b.payment_mode = 'card' then b.amount_due else 0 end)
        ) v(mode, amt)
        where v.amt > 0 or b.payment_mode = v.mode
        group by v.mode
      ) pm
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
    'guest_bills', (select count(*) from day_bills where customer_id is null),
    'split_bills', (select count(*) from day_bills where payment_mode = 'split')
  ) into v_result;

  return v_result;
end;
$$;
revoke all on function public.day_end_report(uuid, timestamptz, timestamptz) from public;
grant execute on function public.day_end_report(uuid, timestamptz, timestamptz) to authenticated, service_role;
