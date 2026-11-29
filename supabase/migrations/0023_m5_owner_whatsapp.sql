-- Milestone 5 — the owner on WhatsApp.
--
--   owner_daily_digest v2       morning message to the owner's number:
--                               customers due today + estimated ₹, with
--                               "Send reminders" / "Not today" buttons
--                               (payload DIGEST_SEND / DIGEST_SKIP)
--   owner_evening_summary       evening message: visits, sales, customers
--                               who came back after a reminder, ₹
--   businesses.owner_*_enabled  owner can turn either off
--   owner_notifications         one row per business, kind and local day:
--                               what was sent, which customers were due,
--                               and whether/when the owner approved and the
--                               reminders went out
--   owner_day_summary(...)      the evening numbers, aggregated in SQL
--
-- Idempotent: safe to re-run.

alter table public.message_templates drop constraint if exists message_templates_key_check;
alter table public.message_templates add constraint message_templates_key_check
  check (key in ('return_reminder', 'offer', 'review_request', 'whatsapp_bill', 'owner_daily_digest', 'wallet_expiry', 'owner_evening_summary'));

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
    ('owner_daily_digest', 'en', 'en', 'standard', 'accelio_owner_daily_digest_v2', 'utility', 'Good morning {{1}}. {{2}} customers of {{3}} are due to return today, worth about ₹{{4}}. Tap Send reminders and Accelio will message them for you.', array['owner_first_name', 'due_count', 'business_name', 'estimated_amount']::text[], '[{"text":"Send reminders","payload":"DIGEST_SEND"},{"text":"Not today","payload":"DIGEST_SKIP"}]'::jsonb),
    ('owner_daily_digest', 'hi', 'hi', 'standard', 'accelio_owner_daily_digest_v2', 'utility', 'सुप्रभात {{1}}। आज {{2}} के {{3}} ग्राहक दोबारा आने वाले हैं, लगभग ₹{{4}} के। रिमाइंडर भेजें दबाएँ, Accelio उन्हें आपकी ओर से मैसेज कर देगा।', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[{"text":"रिमाइंडर भेजें","payload":"DIGEST_SEND"},{"text":"आज नहीं","payload":"DIGEST_SKIP"}]'::jsonb),
    ('owner_daily_digest', 'hinglish', 'en', 'standard', 'accelio_owner_daily_digest_hinglish_v2', 'utility', 'Good morning {{1}}. Aaj {{2}} ke {{3}} customers wapas aane wale hain, lagbhag ₹{{4}} ke. Reminders bhejo dabaiye, Accelio unhe aapki taraf se message kar dega.', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[{"text":"Reminders bhejo","payload":"DIGEST_SEND"},{"text":"Aaj nahi","payload":"DIGEST_SKIP"}]'::jsonb),
    ('wallet_expiry', 'en', 'en', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'Hi {{1}}, your ₹{{2}} cashback at {{3}} expires on {{4}}. Visit before then to use it on your bill. Reply STOP to stop these messages.', array['customer_first_name', 'wallet_amount', 'business_name', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'hi', 'hi', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'नमस्ते {{1}}, {{2}} पर आपका ₹{{3}} कैशबैक {{4}} को खत्म हो जाएगा। उससे पहले आकर इसे अपने बिल में इस्तेमाल करें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'hinglish', 'en', 'standard', 'accelio_wallet_expiry_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} par aapka ₹{{3}} cashback {{4}} ko expire ho jayega. Usse pehle aakar ise apne bill mein use karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'en', 'en', 'standard', 'accelio_owner_evening_summary_v1', 'utility', 'Good evening {{1}}. Today at {{2}}: {{3}} visits and ₹{{4}} in sales. {{5}} customers came back after a reminder, worth ₹{{6}}. Open Accelio for the full day report.', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'hi', 'hi', 'standard', 'accelio_owner_evening_summary_v1', 'utility', 'शुभ संध्या {{1}}। आज {{2}} पर {{3}} विज़िट और ₹{{4}} की बिक्री हुई। {{5}} ग्राहक रिमाइंडर के बाद लौटे, ₹{{6}} के। पूरी रिपोर्ट के लिए Accelio खोलें।', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'hinglish', 'en', 'standard', 'accelio_owner_evening_summary_hinglish_v1', 'utility', 'Good evening {{1}}. Aaj {{2}} par {{3}} visits aur ₹{{4}} ki sale hui. {{5}} customers reminder ke baad wapas aaye, ₹{{6}} ke. Poori report ke liye Accelio kholiye.', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb)
-- END GENERATED TEMPLATE SEED
  ) as d(key, language, meta_language_code, variant, name, category, body, variables, buttons)
  on conflict (business_id, key, language, variant) do nothing;
end;
$$;
revoke all on function public.seed_default_message_templates(uuid) from public;

-- Digest v1 -> v2: replace only v1 rows never submitted to Meta.
delete from public.message_templates
where key = 'owner_daily_digest' and status = 'draft' and name like '%\_v1' escape '\';

do $$
declare
  b record;
begin
  for b in select id from public.businesses loop
    perform public.seed_default_message_templates(b.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Owner settings
-- ---------------------------------------------------------------------------
alter table public.businesses add column if not exists owner_digest_enabled boolean not null default true;
alter table public.businesses add column if not exists owner_summary_enabled boolean not null default true;

-- ---------------------------------------------------------------------------
-- owner_notifications
-- ---------------------------------------------------------------------------
create table if not exists public.owner_notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('morning_digest', 'evening_summary')),
  local_date date not null,
  status text not null check (status in ('sent', 'skipped', 'failed')),
  detail text,
  provider_message_id text,
  -- morning digest: the customers who were due (and get the reminders)
  customer_ids uuid[] not null default '{}',
  estimated_amount numeric(12, 2),
  approved_at timestamptz,
  declined_at timestamptz,
  processed_at timestamptz,
  processed_count integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists owner_notifications_business_kind_day_key
  on public.owner_notifications (business_id, kind, local_date);
create index if not exists owner_notifications_business_id_idx on public.owner_notifications (business_id);
create index if not exists owner_notifications_pending_idx
  on public.owner_notifications (approved_at) where approved_at is not null and processed_at is null;

drop trigger if exists owner_notifications_set_updated_at on public.owner_notifications;
create trigger owner_notifications_set_updated_at before update on public.owner_notifications
  for each row execute function public.set_updated_at();

alter table public.owner_notifications enable row level security;
drop policy if exists owner_notifications_select_member on public.owner_notifications;
create policy owner_notifications_select_member on public.owner_notifications
  for select using (public.is_business_member(business_id));
-- The owner can approve/decline today's digest from the app as well as
-- from WhatsApp. Inserts come from the scheduler (service role) only.
drop policy if exists owner_notifications_update_owner on public.owner_notifications;
create policy owner_notifications_update_owner on public.owner_notifications
  for update using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

-- ---------------------------------------------------------------------------
-- owner_day_summary — the evening numbers for [p_from, p_to). Callable by
-- the scheduler (service role, no auth.uid()) or a member of the business.
-- "Returned after a reminder" = a visit in the window by a customer who
-- was sent a WhatsApp message in the p_attribution_days before that visit
-- (same rule as Analytics → "Returned after outreach").
-- ---------------------------------------------------------------------------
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
           and b.billed_at >= p_from and b.billed_at < p_to),
    'sales_amount',
      (select coalesce(sum(total), 0) from public.bills b where b.business_id = p_business_id
         and b.billed_at >= p_from and b.billed_at < p_to)
      + (select coalesce(sum(amount), 0) from visits where bill_id is null),
    'returned_count', (select count(*) from returned),
    'returned_amount', (select coalesce(sum(amount), 0) from returned)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.owner_day_summary(uuid, timestamptz, timestamptz, integer) from public;
grant execute on function public.owner_day_summary(uuid, timestamptz, timestamptz, integer) to authenticated, service_role;
