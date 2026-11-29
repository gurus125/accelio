-- Bengali (বাংলা) WhatsApp templates for Kolkata salons and parlours.
--
--   message_templates.language   now also 'bn' (Meta language code "bn")
--   businesses.whatsapp_language now also 'bn'
--   seed_default_message_templates(...)  re-defined from
--                                src/lib/templates/catalog.ts (adds the bn rows)
--   every existing business gets its bn templates as drafts (existing
--   rows are never touched: on conflict do nothing)
--
-- Idempotent: safe to re-run.

alter table public.message_templates drop constraint if exists message_templates_language_check;
alter table public.message_templates add constraint message_templates_language_check
  check (language in ('en', 'hi', 'hinglish', 'bn'));

alter table public.businesses drop constraint if exists businesses_whatsapp_language_check;
alter table public.businesses add constraint businesses_whatsapp_language_check
  check (whatsapp_language in ('en', 'hi', 'hinglish', 'bn'));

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
    ('owner_evening_summary', 'bn', 'bn', 'standard', 'accelio_owner_evening_summary_v1', 'utility', 'শুভ সন্ধ্যা {{1}}। আজ {{2}}-এ {{3}}টি ভিজিট আর ₹{{4}}-এর বিক্রি হয়েছে। রিমাইন্ডারের পরে {{5}} জন গ্রাহক ফিরে এসেছেন, ₹{{6}}-এর। পুরো রিপোর্টের জন্য Accelio খুলুন।', array['owner_first_name', 'business_name', 'visit_count', 'sales_amount', 'returned_count', 'returned_amount']::text[], '[]'::jsonb)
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
