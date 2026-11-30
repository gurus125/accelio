-- 0039 — Fix a wrong bill.
--
-- void_bill(bill, reason): cancels a bill instead of deleting it (the bill
-- number stays used, the bill is kept with voided_at + reason). It undoes
-- everything the bill did:
--   * the visit(s) it logged for the customer are removed;
--   * wallet money paid on it goes back to the customer's wallet;
--   * cashback it gave is taken back (what's left of it);
--   * the stamp it gave is taken back (or the reward it used is restored);
--   * its GST invoice, if any, is cancelled with a credit note (the law
--     does not allow deleting an issued invoice).
-- Staff can fix a bill within 10 minutes of saving it; the owner within 24 hours.
-- Day report and owner summary skip cancelled bills.
--
-- Idempotent.

alter table public.bills add column if not exists voided_at timestamptz;
alter table public.bills add column if not exists void_reason text;
alter table public.bills add column if not exists voided_by uuid references auth.users(id) on delete set null;

create or replace function public.void_bill(p_bill_id uuid, p_reason text)
returns public.bills
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bill public.bills;
  v_business public.businesses;
  v_owner boolean;
  v_reason text := left(coalesce(nullif(trim(p_reason), ''), 'Wrong bill'), 200);
  v_inv public.invoices;
  v_local date;
  v_start integer;
  v_fy text;
  v_seq integer;
begin
  select * into v_bill from public.bills where id = p_bill_id for update;
  if not found then
    raise exception 'Bill not found.' using errcode = 'P0002';
  end if;
  if not public.is_business_member(v_bill.business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  if v_bill.voided_at is not null then
    raise exception 'This bill is already cancelled.';
  end if;
  v_owner := public.is_business_owner(v_bill.business_id);
  if not v_owner and v_bill.created_at < now() - interval '10 minutes' then
    raise exception 'Only the owner can fix a bill after 10 minutes.';
  end if;
  if v_bill.created_at < now() - interval '24 hours' then
    raise exception 'Bills older than a day can''t be fixed here.';
  end if;
  select * into v_business from public.businesses where id = v_bill.business_id;

  -- The visit(s) this bill logged.
  delete from public.customer_events where business_id = v_bill.business_id and bill_id = v_bill.id;

  if v_bill.customer_id is not null then
    -- Wallet money paid on this bill goes back.
    if coalesce(v_bill.wallet_used, 0) > 0 then
      insert into public.wallet_credits (business_id, customer_id, bill_id, amount, remaining, expires_at)
      values (v_bill.business_id, v_bill.customer_id, null, v_bill.wallet_used, v_bill.wallet_used,
              now() + make_interval(days => greatest(coalesce(v_business.wallet_expiry_days, 60), 1)));
    end if;
    -- Cashback this bill gave is taken back.
    update public.wallet_credits set remaining = 0 where business_id = v_bill.business_id and bill_id = v_bill.id;
    -- Stamp card.
    if coalesce(v_business.stamp_target, 0) > 0 then
      update public.customers
      set stamp_count = case when v_bill.stamp_reward_applied then greatest(v_business.stamp_target - 1, 0) else greatest(stamp_count - 1, 0) end
      where id = v_bill.customer_id and business_id = v_bill.business_id;
    end if;
  end if;

  -- GST invoice: cancelled by a credit note.
  select * into v_inv from public.invoices where bill_id = v_bill.id and status = 'issued' for update;
  if found then
    v_local := (now() at time zone coalesce(v_business.timezone, 'Asia/Kolkata'))::date;
    v_start := case when extract(month from v_local) >= 4 then extract(year from v_local)::int else extract(year from v_local)::int - 1 end;
    v_fy := lpad((v_start % 100)::text, 2, '0') || '-' || lpad(((v_start + 1) % 100)::text, 2, '0');
    v_seq := public.next_invoice_seq(v_inv.business_id, 'credit_note', v_fy);
    insert into public.credit_notes (business_id, invoice_id, fy, seq, number, reason, taxable_total, cgst_total, sgst_total, igst_total, grand_total, created_by)
    values (v_inv.business_id, v_inv.id, v_fy, v_seq, 'CN/' || v_fy || '/' || lpad(v_seq::text, 4, '0'), left('Bill fixed: ' || v_reason, 200),
            v_inv.taxable_total, v_inv.cgst_total, v_inv.sgst_total, v_inv.igst_total, v_inv.grand_total, auth.uid());
    update public.invoices set status = 'cancelled' where id = v_inv.id;
  end if;

  update public.bills set voided_at = now(), void_reason = v_reason, voided_by = auth.uid()
  where id = v_bill.id
  returning * into v_bill;
  return v_bill;
end;
$$;
revoke all on function public.void_bill(uuid, text) from public;
revoke execute on function public.void_bill(uuid, text) from anon;
grant execute on function public.void_bill(uuid, text) to authenticated, service_role;

-- Day report: cancelled bills don't count (and how many were fixed).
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
      and b.voided_at is null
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
    'split_bills', (select count(*) from day_bills where payment_mode = 'split'),
    'fixed_bills', (select count(*) from public.bills b where b.business_id = p_business_id
                      and b.billed_at >= p_from and b.billed_at < p_to and b.voided_at is not null)
  ) into v_result;

  return v_result;
end;
$$;
revoke all on function public.day_end_report(uuid, timestamptz, timestamptz) from public;
grant execute on function public.day_end_report(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- Owner evening summary: cancelled bills don't count.
create or replace function public.owner_day_summary(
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

  with visits as (
    select e.customer_id, e.occurred_at, coalesce(e.amount, 0) amount, e.bill_id
    from public.customer_events e
    where e.business_id = p_business_id and e.event_type = 'visit'
      and e.occurred_at >= p_from and e.occurred_at < p_to
  ),
  returned as (
    select v.customer_id, sum(v.amount) amount
    from visits v
    where exists (
      select 1 from public.messages m
      where m.business_id = p_business_id and m.customer_id = v.customer_id
        and m.sent_at is not null and m.status in ('sent', 'delivered', 'read')
        and m.sent_at < v.occurred_at
        and m.sent_at >= v.occurred_at - make_interval(days => p_attribution_days)
    )
    group by v.customer_id
  )
  select jsonb_build_object(
    'visit_count',
      (select count(distinct (customer_id, occurred_at)) from visits)
      + (select count(*) from public.bills b where b.business_id = p_business_id and b.customer_id is null
           and b.billed_at >= p_from and b.billed_at < p_to and b.voided_at is null),
    'sales_amount',
      (select coalesce(sum(total), 0) from public.bills b where b.business_id = p_business_id
         and b.billed_at >= p_from and b.billed_at < p_to and b.voided_at is null)
      + (select coalesce(sum(amount), 0) from visits where bill_id is null),
    'returned_count', (select count(*) from returned),
    'returned_amount', (select coalesce(sum(amount), 0) from returned)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.owner_day_summary(uuid, timestamptz, timestamptz, integer) from public;
grant execute on function public.owner_day_summary(uuid, timestamptz, timestamptz, integer) to authenticated, service_role;
