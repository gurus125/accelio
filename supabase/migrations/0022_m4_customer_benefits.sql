-- Milestone 4 — customer benefits.
--
--   message_templates.buttons    quick-reply buttons (jsonb [{text, payload}])
--   whatsapp_bill v2             adds a loyalty line (stamps / wallet) and
--                                "Get reminders and offers? Yes / No" buttons
--                                that record consent (payload CONSENT_YES /
--                                CONSENT_NO, handled by the webhook)
--   wallet_expiry template       cashback expiry reminder (marketing)
--   businesses.*                 owner settings: WhatsApp bills on/off,
--                                cashback ₹ per visit + expiry days, stamp
--                                card (Nth visit reward)
--   customers.stamp_count        stamps since the last reward
--   wallet_credits               each cashback credit with its own expiry;
--                                spent oldest-expiry-first
--   bills.*                      wallet used, amount due, cashback earned,
--                                stamp reward applied
--   create_bill(...)             now also applies wallet + stamp reward and
--                                earns cashback, atomically
--   day_end_report(...)          payment-mode totals = money actually
--                                collected; wallet use shown separately
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- Templates: buttons, new keys, refreshed seed
-- ---------------------------------------------------------------------------
alter table public.message_templates add column if not exists buttons jsonb not null default '[]'::jsonb;
alter table public.message_templates drop constraint if exists message_templates_key_check;
alter table public.message_templates add constraint message_templates_key_check
  check (key in ('return_reminder', 'offer', 'review_request', 'whatsapp_bill', 'owner_daily_digest', 'wallet_expiry'));

create or replace function public.seed_default_message_templates(p_business_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.message_templates
    (business_id, key, language, meta_language_code, variant, name, category, body, variables, buttons)
  select p_business_id, d.key, d.language, d.meta_language_code, d.variant, d.name, d.category, d.body, d.variables, d.buttons
  from (values
-- BEGIN GENERATED TEMPLATE SEED
    ('return_reminder', 'en', 'en', 'standard', 'accelio_return_reminder_v1', 'marketing', 'Hi {{1}}, it''s been a while since your last {{2}} at {{3}}. Reply to this message to book your next visit. Reply STOP to stop these messages.', array['customer_first_name', 'service', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'hi', 'hi', 'standard', 'accelio_return_reminder_v1', 'marketing', 'नमस्ते {{1}}, {{2}} पर आपकी पिछली {{3}} को काफ़ी समय हो गया है। अगली विज़िट बुक करने के लिए इस मैसेज का जवाब दें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name', 'service']::text[], '[]'::jsonb),
    ('return_reminder', 'hinglish', 'en', 'standard', 'accelio_return_reminder_hinglish_v1', 'marketing', 'Hi {{1}}, aapka last {{2}} {{3}} par kaafi din pehle hua tha. Agla visit book karne ke liye is message ka reply karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'service', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'en', 'en', 'discreet', 'accelio_return_reminder_discreet_v1', 'marketing', 'Hi {{1}}, it''s time for your next visit at {{2}}. Reply to this message to book a slot. Reply STOP to stop these messages.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'hi', 'hi', 'discreet', 'accelio_return_reminder_discreet_v1', 'marketing', 'नमस्ते {{1}}, {{2}} पर आपकी अगली विज़िट का समय हो गया है। स्लॉट बुक करने के लिए इस मैसेज का जवाब दें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'hinglish', 'en', 'discreet', 'accelio_return_reminder_discreet_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} par aapke agle visit ka time ho gaya hai. Slot book karne ke liye is message ka reply karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('offer', 'en', 'en', 'standard', 'accelio_offer_v1', 'marketing', 'Hi {{1}}, {{2}} has a special offer for you: {{3}}. Reply to this message to book. Reply STOP to stop these messages.', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('offer', 'hi', 'hi', 'standard', 'accelio_offer_v1', 'marketing', 'नमस्ते {{1}}, {{2}} की ओर से आपके लिए खास ऑफ़र: {{3}}। बुक करने के लिए इस मैसेज का जवाब दें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('offer', 'hinglish', 'en', 'standard', 'accelio_offer_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} ki taraf se aapke liye special offer: {{3}}. Book karne ke liye is message ka reply karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('review_request', 'en', 'en', 'standard', 'accelio_review_request_v1', 'marketing', 'Hi {{1}}, thank you for visiting {{2}}. How was your experience? Reply with a rating from 1 to 5. Your feedback helps us serve you better.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('review_request', 'hi', 'hi', 'standard', 'accelio_review_request_v1', 'marketing', 'नमस्ते {{1}}, {{2}} आने के लिए धन्यवाद। आपका अनुभव कैसा रहा? 1 से 5 के बीच रेटिंग भेजें। आपकी राय से हमें बेहतर सेवा देने में मदद मिलती है।', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('review_request', 'hinglish', 'en', 'standard', 'accelio_review_request_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} aane ke liye shukriya! Aapka experience kaisa raha? 1 se 5 ke beech rating bhejein. Aapke feedback se hum aur behtar service de paayenge.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('whatsapp_bill', 'en', 'en', 'standard', 'accelio_whatsapp_bill_v2', 'utility', 'Hi {{1}}, thank you for visiting {{2}}. Your bill: {{3}}. Total: ₹{{4}} on {{5}}. {{6}} Would you like reminders and offers from us on WhatsApp?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"Yes, send offers","payload":"CONSENT_YES"},{"text":"No thanks","payload":"CONSENT_NO"}]'::jsonb),
    ('whatsapp_bill', 'hi', 'hi', 'standard', 'accelio_whatsapp_bill_v2', 'utility', 'नमस्ते {{1}}, {{2}} आने के लिए धन्यवाद। आपका बिल: {{3}}। कुल: ₹{{4}}, तारीख़ {{5}}। {{6}} क्या आप WhatsApp पर हमारे रिमाइंडर और ऑफ़र पाना चाहेंगे?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"हाँ, ऑफ़र भेजें","payload":"CONSENT_YES"},{"text":"नहीं, धन्यवाद","payload":"CONSENT_NO"}]'::jsonb),
    ('whatsapp_bill', 'hinglish', 'en', 'standard', 'accelio_whatsapp_bill_hinglish_v2', 'utility', 'Hi {{1}}, {{2}} aane ke liye shukriya. Aapka bill: {{3}}. Total: ₹{{4}}, date {{5}}. {{6}} Kya aap WhatsApp par hamare reminders aur offers chahenge?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"Haan, offers bhejein","payload":"CONSENT_YES"},{"text":"Nahi, shukriya","payload":"CONSENT_NO"}]'::jsonb),
    ('owner_daily_digest', 'en', 'en', 'standard', 'accelio_owner_daily_digest_v1', 'utility', 'Good morning {{1}}. {{2}} customers of {{3}} are due to return today, worth about ₹{{4}}. Open Accelio to review and send their reminders.', array['owner_first_name', 'due_count', 'business_name', 'estimated_amount']::text[], '[]'::jsonb),
    ('owner_daily_digest', 'hi', 'hi', 'standard', 'accelio_owner_daily_digest_v1', 'utility', 'सुप्रभात {{1}}। आज {{2}} के {{3}} ग्राहक दोबारा आने वाले हैं, लगभग ₹{{4}} के। रिमाइंडर देखने और भेजने के लिए Accelio खोलें।', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[]'::jsonb),
    ('owner_daily_digest', 'hinglish', 'en', 'standard', 'accelio_owner_daily_digest_hinglish_v1', 'utility', 'Good morning {{1}}. Aaj {{2}} ke {{3}} customers wapas aane wale hain, lagbhag ₹{{4}} ke. Reminders dekhne aur bhejne ke liye Accelio kholiye.', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[]'::jsonb),
    ('wallet_expiry', 'en', 'en', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'Hi {{1}}, your ₹{{2}} cashback at {{3}} expires on {{4}}. Visit before then to use it on your bill. Reply STOP to stop these messages.', array['customer_first_name', 'wallet_amount', 'business_name', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'hi', 'hi', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'नमस्ते {{1}}, {{2}} पर आपका ₹{{3}} कैशबैक {{4}} को खत्म हो जाएगा। उससे पहले आकर इसे अपने बिल में इस्तेमाल करें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'hinglish', 'en', 'standard', 'accelio_wallet_expiry_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} par aapka ₹{{3}} cashback {{4}} ko expire ho jayega. Usse pehle aakar ise apne bill mein use karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb)
-- END GENERATED TEMPLATE SEED
  ) as d(key, language, meta_language_code, variant, name, category, body, variables, buttons)
  on conflict (business_id, key, language, variant) do nothing;
end;
$$;
revoke all on function public.seed_default_message_templates(uuid) from public;

-- WhatsApp bill v1 -> v2: drop only v1 rows never submitted to Meta and
-- let the seed insert v2. A submitted/approved v1 is kept and keeps
-- working (it simply has no buttons / loyalty line).
delete from public.message_templates
where key = 'whatsapp_bill' and status = 'draft' and name like '%\_v1' escape '\';

do $$
declare
  b record;
begin
  for b in select id from public.businesses loop
    perform public.seed_default_message_templates(b.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Owner settings + customer stamps
-- ---------------------------------------------------------------------------
alter table public.businesses add column if not exists send_whatsapp_bills boolean not null default true;
alter table public.businesses add column if not exists wallet_cashback_per_visit numeric(10, 2) not null default 0;
alter table public.businesses add column if not exists wallet_expiry_days integer not null default 60;
alter table public.businesses add column if not exists stamp_target integer not null default 0;
alter table public.businesses add column if not exists stamp_reward_type text not null default 'percent';
alter table public.businesses add column if not exists stamp_reward_value numeric(10, 2) not null default 0;

alter table public.businesses drop constraint if exists businesses_wallet_settings_check;
alter table public.businesses add constraint businesses_wallet_settings_check
  check (wallet_cashback_per_visit >= 0 and wallet_cashback_per_visit <= 100000 and wallet_expiry_days between 1 and 3650);
alter table public.businesses drop constraint if exists businesses_stamp_settings_check;
alter table public.businesses add constraint businesses_stamp_settings_check
  check (stamp_target between 0 and 50 and stamp_reward_type in ('percent', 'amount') and stamp_reward_value >= 0
         and (stamp_reward_type <> 'percent' or stamp_reward_value <= 100));

alter table public.customers add column if not exists stamp_count integer not null default 0;
alter table public.customers drop constraint if exists customers_stamp_count_check;
alter table public.customers add constraint customers_stamp_count_check check (stamp_count >= 0);

-- ---------------------------------------------------------------------------
-- wallet_credits
-- ---------------------------------------------------------------------------
create table if not exists public.wallet_credits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  bill_id uuid references public.bills(id) on delete set null,
  amount numeric(10, 2) not null check (amount > 0),
  remaining numeric(10, 2) not null check (remaining >= 0),
  expires_at timestamptz not null,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint wallet_credits_remaining_le_amount check (remaining <= amount)
);
create index if not exists wallet_credits_business_id_idx on public.wallet_credits (business_id);
create index if not exists wallet_credits_customer_idx on public.wallet_credits (customer_id, expires_at) where remaining > 0;
create index if not exists wallet_credits_expiry_idx on public.wallet_credits (business_id, expires_at) where remaining > 0 and reminded_at is null;

alter table public.wallet_credits enable row level security;
drop policy if exists wallet_credits_select_member on public.wallet_credits;
create policy wallet_credits_select_member on public.wallet_credits for select using (public.is_business_member(business_id));
-- Credits are only written by create_bill() (and owner corrections).
drop policy if exists wallet_credits_insert_owner on public.wallet_credits;
create policy wallet_credits_insert_owner on public.wallet_credits for insert with check (public.is_business_owner(business_id));
drop policy if exists wallet_credits_update_owner on public.wallet_credits;
create policy wallet_credits_update_owner on public.wallet_credits for update
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

-- ---------------------------------------------------------------------------
-- bills: wallet + stamps
-- ---------------------------------------------------------------------------
alter table public.bills add column if not exists wallet_used numeric(10, 2) not null default 0;
alter table public.bills add column if not exists amount_due numeric(10, 2);
alter table public.bills add column if not exists cashback_earned numeric(10, 2) not null default 0;
alter table public.bills add column if not exists stamp_reward_applied boolean not null default false;
update public.bills set amount_due = total - wallet_used where amount_due is null;
alter table public.bills alter column amount_due set not null;
alter table public.bills drop constraint if exists bills_wallet_check;
alter table public.bills add constraint bills_wallet_check check (wallet_used >= 0 and wallet_used <= total and amount_due = total - wallet_used);

-- ---------------------------------------------------------------------------
-- create_bill v2. SECURITY DEFINER (so it can write wallet credits, which
-- staff can't write directly) with an explicit membership check and every
-- write scoped to p_business_id.
--
-- p_discount includes the stamp reward (computed by the app); when
-- p_stamp_reward is true the customer must actually have earned it.
-- ---------------------------------------------------------------------------
drop function if exists public.create_bill(uuid, uuid, jsonb, numeric, text, text);

create or replace function public.create_bill(
  p_business_id uuid,
  p_customer_id uuid,
  p_items jsonb,
  p_discount numeric,
  p_payment_mode text,
  p_notes text default null,
  p_wallet_use numeric default 0,
  p_stamp_reward boolean default false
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
begin
  if not public.is_business_member(p_business_id) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  select * into v_business from public.businesses where id = p_business_id;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A bill needs at least one item.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'A bill can have at most 50 items.';
  end if;
  if p_payment_mode not in ('cash', 'upi', 'card') then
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

  perform pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':bill_number', 0));
  select coalesce(max(b.bill_number), 0) + 1 into v_number from public.bills b where b.business_id = p_business_id;

  if p_customer_id is not null and v_business.wallet_cashback_per_visit > 0 then
    v_cashback := v_business.wallet_cashback_per_visit;
  end if;

  insert into public.bills (business_id, customer_id, bill_number, subtotal, discount, total, payment_mode, notes, created_by,
                            wallet_used, amount_due, cashback_earned, stamp_reward_applied)
  values (p_business_id, p_customer_id, v_number, v_subtotal, coalesce(p_discount, 0), v_total, p_payment_mode,
          nullif(trim(coalesce(p_notes, '')), ''), auth.uid(), v_wallet, v_total - v_wallet, v_cashback, coalesce(p_stamp_reward, false))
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

revoke all on function public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean) from public;
grant execute on function public.create_bill(uuid, uuid, jsonb, numeric, text, text, numeric, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- day_end_report v2: payment modes count money actually collected
-- (amount_due); wallet use and cashback reported separately.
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
      from (select payment_mode, count(*) n, sum(amount_due) amount from day_bills group by payment_mode) pm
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
