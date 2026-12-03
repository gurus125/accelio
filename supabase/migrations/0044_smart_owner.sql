-- 0044 — Smart owner: monthly proof report, busy hours, money leaks,
-- monthly target.
--
--   businesses.monthly_target          owner's monthly sales target (₹, optional)
--   owner_notifications.kind           now also 'monthly_report' (one per month,
--                                      local_date = first day of the month reported)
--   message_templates                  new utility template owner_monthly_report
--                                      (seed re-defined from src/lib/templates/catalog.ts;
--                                      existing businesses get it as a draft)
--   period_summary(...)                a period's sales, customers, staff, services (owner)
--   bill_hour_counts(...)              bills per weekday and hour, business time zone (members)
--   staff_day_money(...)               per staff per day: sales, discounts, fixed bills (owner)
--
-- All three functions aggregate in SQL (no 1,000-row limit) and are never
-- callable without signing in; the server's scheduler uses the service role.
-- Idempotent: safe to re-run.

alter table public.businesses add column if not exists monthly_target numeric(12, 2);
alter table public.businesses drop constraint if exists businesses_monthly_target_check;
alter table public.businesses add constraint businesses_monthly_target_check
  check (monthly_target is null or (monthly_target >= 0 and monthly_target <= 100000000));

alter table public.owner_notifications drop constraint if exists owner_notifications_kind_check;
alter table public.owner_notifications add constraint owner_notifications_kind_check
  check (kind in ('morning_digest', 'evening_summary', 'monthly_report'));

-- ---------------------------------------------------------------------
-- Monthly report template
-- ---------------------------------------------------------------------
alter table public.message_templates drop constraint if exists message_templates_key_check;
alter table public.message_templates add constraint message_templates_key_check
  check (key in ('return_reminder', 'offer', 'review_request', 'whatsapp_bill', 'owner_daily_digest', 'wallet_expiry',
                 'owner_evening_summary', 'owner_monthly_report'));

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
    ('return_reminder', 'bn', 'bn', 'standard', 'accelio_return_reminder_v1', 'marketing', 'নমস্কার {{1}}, {{2}}-এ আপনার শেষ {{3}}-এর পর বেশ কিছুদিন হয়ে গেল। পরের ভিজিট বুক করতে এই মেসেজের উত্তর দিন। মেসেজ বন্ধ করতে STOP লিখে পাঠান।', array['customer_first_name', 'business_name', 'service']::text[], '[]'::jsonb),
    ('return_reminder', 'en', 'en', 'discreet', 'accelio_return_reminder_discreet_v1', 'marketing', 'Hi {{1}}, it''s time for your next visit at {{2}}. Reply to this message to book a slot. Reply STOP to stop these messages.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'hi', 'hi', 'discreet', 'accelio_return_reminder_discreet_v1', 'marketing', 'नमस्ते {{1}}, {{2}} पर आपकी अगली विज़िट का समय हो गया है। स्लॉट बुक करने के लिए इस मैसेज का जवाब दें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'hinglish', 'en', 'discreet', 'accelio_return_reminder_discreet_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} par aapke agle visit ka time ho gaya hai. Slot book karne ke liye is message ka reply karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('return_reminder', 'bn', 'bn', 'discreet', 'accelio_return_reminder_discreet_v1', 'marketing', 'নমস্কার {{1}}, {{2}}-এ আপনার পরের ভিজিটের সময় হয়ে গেছে। স্লট বুক করতে এই মেসেজের উত্তর দিন। মেসেজ বন্ধ করতে STOP লিখে পাঠান।', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('offer', 'en', 'en', 'standard', 'accelio_offer_v1', 'marketing', 'Hi {{1}}, {{2}} has a special offer for you: {{3}}. Reply to this message to book. Reply STOP to stop these messages.', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('offer', 'hi', 'hi', 'standard', 'accelio_offer_v1', 'marketing', 'नमस्ते {{1}}, {{2}} की ओर से आपके लिए खास ऑफ़र: {{3}}। बुक करने के लिए इस मैसेज का जवाब दें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('offer', 'hinglish', 'en', 'standard', 'accelio_offer_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} ki taraf se aapke liye special offer: {{3}}. Book karne ke liye is message ka reply karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('offer', 'bn', 'bn', 'standard', 'accelio_offer_v1', 'marketing', 'নমস্কার {{1}}, {{2}}-এর তরফ থেকে আপনার জন্য বিশেষ অফার: {{3}}। বুক করতে এই মেসেজের উত্তর দিন। মেসেজ বন্ধ করতে STOP লিখে পাঠান।', array['customer_first_name', 'business_name', 'offer_text']::text[], '[]'::jsonb),
    ('review_request', 'en', 'en', 'standard', 'accelio_review_request_v1', 'marketing', 'Hi {{1}}, thank you for visiting {{2}}. How was your experience? Reply with a rating from 1 to 5. Your feedback helps us serve you better.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('review_request', 'hi', 'hi', 'standard', 'accelio_review_request_v1', 'marketing', 'नमस्ते {{1}}, {{2}} आने के लिए धन्यवाद। आपका अनुभव कैसा रहा? 1 से 5 के बीच रेटिंग भेजें। आपकी राय से हमें बेहतर सेवा देने में मदद मिलती है।', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('review_request', 'hinglish', 'en', 'standard', 'accelio_review_request_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} aane ke liye shukriya! Aapka experience kaisa raha? 1 se 5 ke beech rating bhejein. Aapke feedback se hum aur behtar service de paayenge.', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('review_request', 'bn', 'bn', 'standard', 'accelio_review_request_v1', 'marketing', 'নমস্কার {{1}}, {{2}}-এ আসার জন্য ধন্যবাদ। আপনার অভিজ্ঞতা কেমন ছিল? 1 থেকে 5-এর মধ্যে রেটিং দিন। আপনার মতামত আমাদের আরও ভালো পরিষেবা দিতে সাহায্য করে।', array['customer_first_name', 'business_name']::text[], '[]'::jsonb),
    ('whatsapp_bill', 'en', 'en', 'standard', 'accelio_whatsapp_bill_v2', 'utility', 'Hi {{1}}, thank you for visiting {{2}}. Your bill: {{3}}. Total: ₹{{4}} on {{5}}. {{6}} Would you like reminders and offers from us on WhatsApp?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"Yes, send offers","payload":"CONSENT_YES"},{"text":"No thanks","payload":"CONSENT_NO"}]'::jsonb),
    ('whatsapp_bill', 'hi', 'hi', 'standard', 'accelio_whatsapp_bill_v2', 'utility', 'नमस्ते {{1}}, {{2}} आने के लिए धन्यवाद। आपका बिल: {{3}}। कुल: ₹{{4}}, तारीख़ {{5}}। {{6}} क्या आप WhatsApp पर हमारे रिमाइंडर और ऑफ़र पाना चाहेंगे?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"हाँ, ऑफ़र भेजें","payload":"CONSENT_YES"},{"text":"नहीं, धन्यवाद","payload":"CONSENT_NO"}]'::jsonb),
    ('whatsapp_bill', 'hinglish', 'en', 'standard', 'accelio_whatsapp_bill_hinglish_v2', 'utility', 'Hi {{1}}, {{2}} aane ke liye shukriya. Aapka bill: {{3}}. Total: ₹{{4}}, date {{5}}. {{6}} Kya aap WhatsApp par hamare reminders aur offers chahenge?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"Haan, offers bhejein","payload":"CONSENT_YES"},{"text":"Nahi, shukriya","payload":"CONSENT_NO"}]'::jsonb),
    ('whatsapp_bill', 'bn', 'bn', 'standard', 'accelio_whatsapp_bill_v2', 'utility', 'নমস্কার {{1}}, {{2}}-এ আসার জন্য ধন্যবাদ। আপনার বিল: {{3}}। মোট: ₹{{4}}, তারিখ {{5}}। {{6}} আপনি কি WhatsApp-এ আমাদের রিমাইন্ডার ও অফার পেতে চান?', array['customer_first_name', 'business_name', 'bill_items', 'bill_total', 'bill_date', 'loyalty_line']::text[], '[{"text":"হ্যাঁ, অফার পাঠান","payload":"CONSENT_YES"},{"text":"না, ধন্যবাদ","payload":"CONSENT_NO"}]'::jsonb),
    ('owner_daily_digest', 'en', 'en', 'standard', 'accelio_owner_daily_digest_v2', 'utility', 'Good morning {{1}}. {{2}} customers of {{3}} are due to return today, worth about ₹{{4}}. Tap Send reminders and Accelio will message them for you.', array['owner_first_name', 'due_count', 'business_name', 'estimated_amount']::text[], '[{"text":"Send reminders","payload":"DIGEST_SEND"},{"text":"Not today","payload":"DIGEST_SKIP"}]'::jsonb),
    ('owner_daily_digest', 'hi', 'hi', 'standard', 'accelio_owner_daily_digest_v2', 'utility', 'सुप्रभात {{1}}। आज {{2}} के {{3}} ग्राहक दोबारा आने वाले हैं, लगभग ₹{{4}} के। रिमाइंडर भेजें दबाएँ, Accelio उन्हें आपकी ओर से मैसेज कर देगा।', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[{"text":"रिमाइंडर भेजें","payload":"DIGEST_SEND"},{"text":"आज नहीं","payload":"DIGEST_SKIP"}]'::jsonb),
    ('owner_daily_digest', 'hinglish', 'en', 'standard', 'accelio_owner_daily_digest_hinglish_v2', 'utility', 'Good morning {{1}}. Aaj {{2}} ke {{3}} customers wapas aane wale hain, lagbhag ₹{{4}} ke. Reminders bhejo dabaiye, Accelio unhe aapki taraf se message kar dega.', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[{"text":"Reminders bhejo","payload":"DIGEST_SEND"},{"text":"Aaj nahi","payload":"DIGEST_SKIP"}]'::jsonb),
    ('owner_daily_digest', 'bn', 'bn', 'standard', 'accelio_owner_daily_digest_v2', 'utility', 'সুপ্রভাত {{1}}। আজ {{2}}-এর {{3}} জন গ্রাহকের আবার আসার কথা, প্রায় ₹{{4}}-এর। রিমাইন্ডার পাঠান টিপুন, Accelio আপনার হয়ে তাঁদের মেসেজ করে দেবে।', array['owner_first_name', 'business_name', 'due_count', 'estimated_amount']::text[], '[{"text":"রিমাইন্ডার পাঠান","payload":"DIGEST_SEND"},{"text":"আজ নয়","payload":"DIGEST_SKIP"}]'::jsonb),
    ('wallet_expiry', 'en', 'en', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'Hi {{1}}, your ₹{{2}} cashback at {{3}} expires on {{4}}. Visit before then to use it on your bill. Reply STOP to stop these messages.', array['customer_first_name', 'wallet_amount', 'business_name', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'hi', 'hi', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'नमस्ते {{1}}, {{2}} पर आपका ₹{{3}} कैशबैक {{4}} को खत्म हो जाएगा। उससे पहले आकर इसे अपने बिल में इस्तेमाल करें। मैसेज बंद करने के लिए STOP भेजें।', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'hinglish', 'en', 'standard', 'accelio_wallet_expiry_hinglish_v1', 'marketing', 'Hi {{1}}, {{2}} par aapka ₹{{3}} cashback {{4}} ko expire ho jayega. Usse pehle aakar ise apne bill mein use karein. Messages band karne ke liye STOP bhejein.', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb),
    ('wallet_expiry', 'bn', 'bn', 'standard', 'accelio_wallet_expiry_v1', 'marketing', 'নমস্কার {{1}}, {{2}}-এ আপনার ₹{{3}} ক্যাশব্যাক {{4}} তারিখে শেষ হয়ে যাবে। তার আগে এসে বিলে ব্যবহার করুন। মেসেজ বন্ধ করতে STOP লিখে পাঠান।', array['customer_first_name', 'business_name', 'wallet_amount', 'expiry_date']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'en', 'en', 'standard', 'accelio_owner_evening_summary_v1', 'utility', 'Good evening {{1}}. Today at {{2}}: {{3}} visits and ₹{{4}} in sales. {{5}} customers came back after a reminder, worth ₹{{6}}. Open Accelio for the full day report.', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'hi', 'hi', 'standard', 'accelio_owner_evening_summary_v1', 'utility', 'शुभ संध्या {{1}}। आज {{2}} पर {{3}} विज़िट और ₹{{4}} की बिक्री हुई। {{5}} ग्राहक रिमाइंडर के बाद लौटे, ₹{{6}} के। पूरी रिपोर्ट के लिए Accelio खोलें।', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'hinglish', 'en', 'standard', 'accelio_owner_evening_summary_hinglish_v1', 'utility', 'Good evening {{1}}. Aaj {{2}} par {{3}} visits aur ₹{{4}} ki sale hui. {{5}} customers reminder ke baad wapas aaye, ₹{{6}} ke. Poori report ke liye Accelio kholiye.', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb),
    ('owner_evening_summary', 'bn', 'bn', 'standard', 'accelio_owner_evening_summary_v1', 'utility', 'শুভ সন্ধ্যা {{1}}। আজ {{2}}-এ {{3}}টি ভিজিট আর ₹{{4}}-এর বিক্রি হয়েছে। রিমাইন্ডারের পরে {{5}} জন গ্রাহক ফিরে এসেছেন, ₹{{6}}-এর। পুরো রিপোর্টের জন্য Accelio খুলুন।', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb),
    ('owner_monthly_report', 'en', 'en', 'standard', 'accelio_owner_monthly_report_v1', 'utility', 'Hi {{1}}, {{2}} at {{3}} in short: ₹{{4}} in sales and {{5}} new customers. Reminders: {{6}}. See the full monthly report in Accelio.', array['owner_first_name', 'month_name', 'business_name', 'sales_amount', 'new_count', 'recovered_text']::text[], '[]'::jsonb),
    ('owner_monthly_report', 'hi', 'hi', 'standard', 'accelio_owner_monthly_report_v1', 'utility', 'नमस्ते {{1}}, {{2}} का {{3}} का हिसाब: ₹{{4}} की बिक्री और {{5}} नए ग्राहक। रिमाइंडर: {{6}}। पूरी मासिक रिपोर्ट Accelio में देखें।', array['owner_first_name', 'business_name', 'month_name', 'sales_amount', 'new_count', 'recovered_text']::text[], '[]'::jsonb),
    ('owner_monthly_report', 'hinglish', 'en', 'standard', 'accelio_owner_monthly_report_hinglish_v1', 'utility', 'Hi {{1}}, {{2}} ka {{3}} ka hisaab: ₹{{4}} ki sale aur {{5}} naye customers. Reminders: {{6}}. Poori monthly report Accelio mein dekhiye.', array['owner_first_name', 'business_name', 'month_name', 'sales_amount', 'new_count', 'recovered_text']::text[], '[]'::jsonb),
    ('owner_monthly_report', 'bn', 'bn', 'standard', 'accelio_owner_monthly_report_v1', 'utility', 'নমস্কার {{1}}, {{2}}-এর {{3}} মাসের হিসাব: ₹{{4}} বিক্রি আর {{5}} জন নতুন গ্রাহক। রিমাইন্ডার: {{6}}। পুরো মাসিক রিপোর্ট Accelio-তে দেখুন।', array['owner_first_name', 'business_name', 'month_name', 'sales_amount', 'new_count', 'recovered_text']::text[], '[]'::jsonb)
-- END GENERATED TEMPLATE SEED
  ) as d(key, language, meta_language_code, variant, name, category, body, variables, buttons)
  on conflict (business_id, key, language, variant) do nothing;
end;
$$;
revoke all on function public.seed_default_message_templates(uuid) from public;
revoke execute on function public.seed_default_message_templates(uuid) from anon, authenticated;

do $$
declare
  b record;
begin
  for b in select id from public.businesses loop
    perform public.seed_default_message_templates(b.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- period_summary: a period's sales, customers, staff and services (owner)
-- ---------------------------------------------------------------------
create or replace function public.period_summary(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or not public.is_business_owner(p_business_id)) then
    raise exception 'Only the owner can see this.' using errcode = '42501';
  end if;

  with p_bills as (
    select b.* from public.bills b
    where b.business_id = p_business_id and b.billed_at >= p_from and b.billed_at < p_to and b.voided_at is null
  ),
  p_items as (
    select i.* from public.bill_items i join p_bills b on b.id = i.bill_id
  ),
  p_customers as (
    select distinct b.customer_id from p_bills b where b.customer_id is not null
  ),
  first_seen as (
    select pc.customer_id,
           not exists (
             select 1 from public.customer_events e
             where e.business_id = p_business_id and e.customer_id = pc.customer_id
               and e.event_type = 'visit' and e.occurred_at < p_from
           ) as is_new
    from p_customers pc
  )
  select jsonb_build_object(
    'sales', (select coalesce(sum(total), 0) from p_bills),
    'bills', (select count(*) from p_bills),
    'customers', (select count(*) from p_customers),
    'new_customers', (select count(*) from first_seen where is_new),
    'returning_customers', (select count(*) from first_seen where not is_new),
    'discount', (select coalesce(sum(discount), 0) from p_bills),
    'fixed_bills', (select count(*) from public.bills b where b.business_id = p_business_id
                      and b.billed_at >= p_from and b.billed_at < p_to and b.voided_at is not null),
    'by_staff', (
      select coalesce(jsonb_agg(jsonb_build_object('staff', staff, 'amount', amount, 'bills', bills) order by amount desc), '[]'::jsonb)
      from (
        select coalesce(staff_name, 'Not assigned') staff, sum(net_amount) amount, count(distinct bill_id) bills
        from p_items group by coalesce(staff_name, 'Not assigned') order by sum(net_amount) desc limit 15
      ) s
    ),
    'top_services', (
      select coalesce(jsonb_agg(jsonb_build_object('service', service_name, 'count', n, 'amount', amount) order by n desc, amount desc), '[]'::jsonb)
      from (
        select service_name, sum(quantity) n, sum(net_amount) amount
        from p_items group by service_name order by sum(quantity) desc, sum(net_amount) desc limit 10
      ) t
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.period_summary(uuid, timestamptz, timestamptz) from public;
revoke execute on function public.period_summary(uuid, timestamptz, timestamptz) from anon;
grant execute on function public.period_summary(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- bill_hour_counts: bills per weekday (0 = Sunday) and hour, local time
-- ---------------------------------------------------------------------
create or replace function public.bill_hour_counts(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns table (weekday integer, hour integer, bills integer)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
begin
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or not public.is_business_member(p_business_id)) then
    raise exception 'Not authorized for this business.' using errcode = '42501';
  end if;
  select coalesce(nullif(b.timezone, ''), 'Asia/Kolkata') into v_tz from public.businesses b where b.id = p_business_id;
  return query
    select extract(dow from (bl.billed_at at time zone v_tz))::integer,
           extract(hour from (bl.billed_at at time zone v_tz))::integer,
           count(*)::integer
    from public.bills bl
    where bl.business_id = p_business_id and bl.billed_at >= p_from and bl.billed_at < p_to and bl.voided_at is null
    group by 1, 2;
end;
$$;
revoke all on function public.bill_hour_counts(uuid, timestamptz, timestamptz) from public;
revoke execute on function public.bill_hour_counts(uuid, timestamptz, timestamptz) from anon;
grant execute on function public.bill_hour_counts(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- staff_day_money: per named staff member per local day (owner only)
-- ---------------------------------------------------------------------
create or replace function public.staff_day_money(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns table (
  staff text,
  day date,
  gross numeric,
  net numeric,
  bills integer,
  big_discount_bills integer,
  fixed_bills integer,
  fixed_amount numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
begin
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or not public.is_business_owner(p_business_id)) then
    raise exception 'Only the owner can see this.' using errcode = '42501';
  end if;
  select coalesce(nullif(b.timezone, ''), 'Asia/Kolkata') into v_tz from public.businesses b where b.id = p_business_id;
  return query
    with per_bill as (
      select i.staff_name as s,
             (bl.billed_at at time zone v_tz)::date as d,
             bl.id as bill_id,
             bl.voided_at is not null as fixed,
             sum(i.line_total) as g,
             sum(i.net_amount) as n
      from public.bill_items i
      join public.bills bl on bl.id = i.bill_id
      where bl.business_id = p_business_id and bl.billed_at >= p_from and bl.billed_at < p_to
        and i.staff_name is not null and length(trim(i.staff_name)) > 0
      group by i.staff_name, (bl.billed_at at time zone v_tz)::date, bl.id, bl.voided_at
    )
    select pb.s,
           pb.d,
           coalesce(sum(pb.g) filter (where not pb.fixed), 0)::numeric,
           coalesce(sum(pb.n) filter (where not pb.fixed), 0)::numeric,
           (count(*) filter (where not pb.fixed))::integer,
           (count(*) filter (where not pb.fixed and pb.g > 0 and (pb.g - pb.n) / pb.g >= 0.3))::integer,
           (count(*) filter (where pb.fixed))::integer,
           coalesce(sum(pb.n) filter (where pb.fixed), 0)::numeric
    from per_bill pb
    group by pb.s, pb.d;
end;
$$;
revoke all on function public.staff_day_money(uuid, timestamptz, timestamptz) from public;
revoke execute on function public.staff_day_money(uuid, timestamptz, timestamptz) from anon;
grant execute on function public.staff_day_money(uuid, timestamptz, timestamptz) to authenticated, service_role;
