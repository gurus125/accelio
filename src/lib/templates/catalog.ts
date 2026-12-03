/**
 * Milestone 2 — the default WhatsApp message templates every business gets.
 *
 * WhatsApp only lets a business start a conversation (or message someone
 * whose last message was more than 24 hours ago) with a template Meta has
 * approved. Inside that 24-hour window free-form text is fine. See
 * src/lib/templates/plan.ts for the decision.
 *
 * This file is the SINGLE SOURCE OF TRUTH for the seeded templates.
 * supabase/migrations/0020_m2_message_templates.sql contains the SQL
 * generated from it (src/lib/templates/seed-sql.ts); scripts/templates-tests.ts
 * fails if the two drift apart and prints the SQL to paste in.
 *
 * Rules every body follows (Meta's template guidelines):
 *   - variables are {{1}}, {{2}}, ... numbered in the order they appear;
 *   - a body never starts or ends with a variable;
 *   - marketing bodies tell people how to stop messages (STOP).
 *
 * Pure (no Supabase import).
 */

export const TEMPLATE_KEYS = [
  "return_reminder",
  "offer",
  "review_request",
  "whatsapp_bill",
  "owner_daily_digest",
  "wallet_expiry",
  "owner_evening_summary",
  "owner_monthly_report",
] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export const TEMPLATE_LANGUAGES = ["en", "hi", "hinglish", "bn"] as const;
export type TemplateLanguage = (typeof TEMPLATE_LANGUAGES)[number];

export const TEMPLATE_LANGUAGE_LABELS: Record<TemplateLanguage, string> = {
  en: "English",
  hi: "हिन्दी (Hindi)",
  hinglish: "Hinglish",
  bn: "বাংলা (Bengali)",
};

/** Meta has no "Hinglish" language — Hinglish templates are registered as
 * English ("en") under their own template name. */
export const META_LANGUAGE_CODE: Record<TemplateLanguage, string> = {
  en: "en",
  hi: "hi",
  hinglish: "en",
  bn: "bn",
};

export type TemplateVariant = "standard" | "discreet";
export type TemplateCategory = "marketing" | "utility";
export type TemplateStatus = "draft" | "submitted" | "approved" | "rejected" | "paused";

/** Every value a template body can ask for. Filled from real records only
 * (src/lib/templates/render.ts); `offer_text` is the ONE slot free text
 * (an owner's or AI's wording) may go into. */
export const TEMPLATE_VARIABLES = [
  "customer_first_name",
  "business_name",
  "service",
  "offer_text",
  "bill_items",
  "bill_total",
  "bill_date",
  "owner_first_name",
  "due_count",
  "estimated_amount",
  "loyalty_line",
  "wallet_amount",
  "expiry_date",
  "visit_count",
  "sales_amount",
  "returned_count",
  "returned_amount",
  "month_name",
  "new_count",
  "recovered_text",
] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

/** Example values Meta requires when a template is submitted for review. */
export const VARIABLE_EXAMPLES: Record<TemplateVariable, string> = {
  customer_first_name: "Priya",
  business_name: "Style Studio",
  service: "haircut",
  offer_text: "20% off on hair spa this week",
  bill_items: "Haircut ₹300, Beard trim ₹100",
  bill_total: "400",
  bill_date: "26 Nov 2026",
  owner_first_name: "Ravi",
  due_count: "12",
  estimated_amount: "4,800",
  loyalty_line: "Stamps: 3 of 5. Wallet: ₹50 cashback, use by 10 Jan.",
  wallet_amount: "50",
  expiry_date: "10 Jan 2027",
  visit_count: "18",
  sales_amount: "7,450",
  returned_count: "4",
  returned_amount: "1,900",
  month_name: "November",
  new_count: "23",
  recovered_text: "about ₹4,200 brought back (estimated)",
};

/** Quick-reply buttons on a template. `payload` comes back to our webhook
 * when the customer taps the button (see src/lib/templates/buttons.ts). */
export interface TemplateButton {
  text: string;
  payload: string;
}

export interface TemplateDefinition {
  key: TemplateKey;
  language: TemplateLanguage;
  variant: TemplateVariant;
  /** Name registered with Meta (lowercase, underscores). */
  name: string;
  category: TemplateCategory;
  body: string;
  /** variables[i] fills {{i+1}}. */
  variables: TemplateVariable[];
  /** Quick-reply buttons (Milestone 4+), in display order. */
  buttons: TemplateButton[];
}

export function templateName(key: TemplateKey, language: TemplateLanguage, variant: TemplateVariant, version = 1): string {
  return ["accelio", key, variant === "discreet" ? "discreet" : null, language === "hinglish" ? "hinglish" : null, `v${version}`]
    .filter(Boolean)
    .join("_");
}

type Body = { body: string; variables: TemplateVariable[]; buttons?: TemplateButton[] };
type Bodies = Record<TemplateLanguage, Body>;

const STOP_EN = "Reply STOP to stop these messages.";
const STOP_HI = "मैसेज बंद करने के लिए STOP भेजें।";
const STOP_HINGLISH = "Messages band karne ke liye STOP bhejein.";
const STOP_BN = "মেসেজ বন্ধ করতে STOP লিখে পাঠান।";

const RETURN_REMINDER: Bodies = {
  en: {
    body: `Hi {{1}}, it's been a while since your last {{2}} at {{3}}. Reply to this message to book your next visit. ${STOP_EN}`,
    variables: ["customer_first_name", "service", "business_name"],
  },
  hi: {
    body: `नमस्ते {{1}}, {{2}} पर आपकी पिछली {{3}} को काफ़ी समय हो गया है। अगली विज़िट बुक करने के लिए इस मैसेज का जवाब दें। ${STOP_HI}`,
    variables: ["customer_first_name", "business_name", "service"],
  },
  hinglish: {
    body: `Hi {{1}}, aapka last {{2}} {{3}} par kaafi din pehle hua tha. Agla visit book karne ke liye is message ka reply karein. ${STOP_HINGLISH}`,
    variables: ["customer_first_name", "service", "business_name"],
  },
  bn: {
    body: `নমস্কার {{1}}, {{2}}-এ আপনার শেষ {{3}}-এর পর বেশ কিছুদিন হয়ে গেল। পরের ভিজিট বুক করতে এই মেসেজের উত্তর দিন। ${STOP_BN}`,
    variables: ["customer_first_name", "business_name", "service"],
  },
};

/** Parlour "discreet" mode: the reminder never names the service. */
const RETURN_REMINDER_DISCREET: Bodies = {
  en: {
    body: `Hi {{1}}, it's time for your next visit at {{2}}. Reply to this message to book a slot. ${STOP_EN}`,
    variables: ["customer_first_name", "business_name"],
  },
  hi: {
    body: `नमस्ते {{1}}, {{2}} पर आपकी अगली विज़िट का समय हो गया है। स्लॉट बुक करने के लिए इस मैसेज का जवाब दें। ${STOP_HI}`,
    variables: ["customer_first_name", "business_name"],
  },
  hinglish: {
    body: `Hi {{1}}, {{2}} par aapke agle visit ka time ho gaya hai. Slot book karne ke liye is message ka reply karein. ${STOP_HINGLISH}`,
    variables: ["customer_first_name", "business_name"],
  },
  bn: {
    body: `নমস্কার {{1}}, {{2}}-এ আপনার পরের ভিজিটের সময় হয়ে গেছে। স্লট বুক করতে এই মেসেজের উত্তর দিন। ${STOP_BN}`,
    variables: ["customer_first_name", "business_name"],
  },
};

const OFFER: Bodies = {
  en: {
    body: `Hi {{1}}, {{2}} has a special offer for you: {{3}}. Reply to this message to book. ${STOP_EN}`,
    variables: ["customer_first_name", "business_name", "offer_text"],
  },
  hi: {
    body: `नमस्ते {{1}}, {{2}} की ओर से आपके लिए खास ऑफ़र: {{3}}। बुक करने के लिए इस मैसेज का जवाब दें। ${STOP_HI}`,
    variables: ["customer_first_name", "business_name", "offer_text"],
  },
  hinglish: {
    body: `Hi {{1}}, {{2}} ki taraf se aapke liye special offer: {{3}}. Book karne ke liye is message ka reply karein. ${STOP_HINGLISH}`,
    variables: ["customer_first_name", "business_name", "offer_text"],
  },
  bn: {
    body: `নমস্কার {{1}}, {{2}}-এর তরফ থেকে আপনার জন্য বিশেষ অফার: {{3}}। বুক করতে এই মেসেজের উত্তর দিন। ${STOP_BN}`,
    variables: ["customer_first_name", "business_name", "offer_text"],
  },
};

const REVIEW_REQUEST: Bodies = {
  en: {
    body: "Hi {{1}}, thank you for visiting {{2}}. How was your experience? Reply with a rating from 1 to 5. Your feedback helps us serve you better.",
    variables: ["customer_first_name", "business_name"],
  },
  hi: {
    body: "नमस्ते {{1}}, {{2}} आने के लिए धन्यवाद। आपका अनुभव कैसा रहा? 1 से 5 के बीच रेटिंग भेजें। आपकी राय से हमें बेहतर सेवा देने में मदद मिलती है।",
    variables: ["customer_first_name", "business_name"],
  },
  hinglish: {
    body: "Hi {{1}}, {{2}} aane ke liye shukriya! Aapka experience kaisa raha? 1 se 5 ke beech rating bhejein. Aapke feedback se hum aur behtar service de paayenge.",
    variables: ["customer_first_name", "business_name"],
  },
  bn: {
    body: "নমস্কার {{1}}, {{2}}-এ আসার জন্য ধন্যবাদ। আপনার অভিজ্ঞতা কেমন ছিল? 1 থেকে 5-এর মধ্যে রেটিং দিন। আপনার মতামত আমাদের আরও ভালো পরিষেবা দিতে সাহায্য করে।",
    variables: ["customer_first_name", "business_name"],
  },
};

/** v2 (Milestone 4): adds the loyalty line ({{6}}: stamps / wallet) and
 * the "Get reminders and offers?" Yes/No buttons that record consent. */
const BILL_BUTTONS = {
  en: [
    { text: "Yes, send offers", payload: "CONSENT_YES" },
    { text: "No thanks", payload: "CONSENT_NO" },
  ],
  hi: [
    { text: "हाँ, ऑफ़र भेजें", payload: "CONSENT_YES" },
    { text: "नहीं, धन्यवाद", payload: "CONSENT_NO" },
  ],
  hinglish: [
    { text: "Haan, offers bhejein", payload: "CONSENT_YES" },
    { text: "Nahi, shukriya", payload: "CONSENT_NO" },
  ],
  bn: [
    { text: "হ্যাঁ, অফার পাঠান", payload: "CONSENT_YES" },
    { text: "না, ধন্যবাদ", payload: "CONSENT_NO" },
  ],
};

const WHATSAPP_BILL: Bodies = {
  en: {
    body: "Hi {{1}}, thank you for visiting {{2}}. Your bill: {{3}}. Total: ₹{{4}} on {{5}}. {{6}} Would you like reminders and offers from us on WhatsApp?",
    variables: ["customer_first_name", "business_name", "bill_items", "bill_total", "bill_date", "loyalty_line"],
    buttons: BILL_BUTTONS.en,
  },
  hi: {
    body: "नमस्ते {{1}}, {{2}} आने के लिए धन्यवाद। आपका बिल: {{3}}। कुल: ₹{{4}}, तारीख़ {{5}}। {{6}} क्या आप WhatsApp पर हमारे रिमाइंडर और ऑफ़र पाना चाहेंगे?",
    variables: ["customer_first_name", "business_name", "bill_items", "bill_total", "bill_date", "loyalty_line"],
    buttons: BILL_BUTTONS.hi,
  },
  hinglish: {
    body: "Hi {{1}}, {{2}} aane ke liye shukriya. Aapka bill: {{3}}. Total: ₹{{4}}, date {{5}}. {{6}} Kya aap WhatsApp par hamare reminders aur offers chahenge?",
    variables: ["customer_first_name", "business_name", "bill_items", "bill_total", "bill_date", "loyalty_line"],
    buttons: BILL_BUTTONS.hinglish,
  },
  bn: {
    body: "নমস্কার {{1}}, {{2}}-এ আসার জন্য ধন্যবাদ। আপনার বিল: {{3}}। মোট: ₹{{4}}, তারিখ {{5}}। {{6}} আপনি কি WhatsApp-এ আমাদের রিমাইন্ডার ও অফার পেতে চান?",
    variables: ["customer_first_name", "business_name", "bill_items", "bill_total", "bill_date", "loyalty_line"],
    buttons: BILL_BUTTONS.bn,
  },
};

const WALLET_EXPIRY: Bodies = {
  en: {
    body: `Hi {{1}}, your ₹{{2}} cashback at {{3}} expires on {{4}}. Visit before then to use it on your bill. ${STOP_EN}`,
    variables: ["customer_first_name", "wallet_amount", "business_name", "expiry_date"],
  },
  hi: {
    body: "नमस्ते {{1}}, {{2}} पर आपका ₹{{3}} कैशबैक {{4}} को खत्म हो जाएगा। उससे पहले आकर इसे अपने बिल में इस्तेमाल करें। मैसेज बंद करने के लिए STOP भेजें।",
    variables: ["customer_first_name", "business_name", "wallet_amount", "expiry_date"],
  },
  hinglish: {
    body: "Hi {{1}}, {{2}} par aapka ₹{{3}} cashback {{4}} ko expire ho jayega. Usse pehle aakar ise apne bill mein use karein. Messages band karne ke liye STOP bhejein.",
    variables: ["customer_first_name", "business_name", "wallet_amount", "expiry_date"],
  },
  bn: {
    body: `নমস্কার {{1}}, {{2}}-এ আপনার ₹{{3}} ক্যাশব্যাক {{4}} তারিখে শেষ হয়ে যাবে। তার আগে এসে বিলে ব্যবহার করুন। ${STOP_BN}`,
    variables: ["customer_first_name", "business_name", "wallet_amount", "expiry_date"],
  },
};

/** v2 (Milestone 5): the owner approves sending today's reminders with a
 * button (payload DIGEST_SEND) — or replies SEND. */
const DIGEST_BUTTONS = {
  en: [
    { text: "Send reminders", payload: "DIGEST_SEND" },
    { text: "Not today", payload: "DIGEST_SKIP" },
  ],
  hi: [
    { text: "रिमाइंडर भेजें", payload: "DIGEST_SEND" },
    { text: "आज नहीं", payload: "DIGEST_SKIP" },
  ],
  hinglish: [
    { text: "Reminders bhejo", payload: "DIGEST_SEND" },
    { text: "Aaj nahi", payload: "DIGEST_SKIP" },
  ],
  bn: [
    { text: "রিমাইন্ডার পাঠান", payload: "DIGEST_SEND" },
    { text: "আজ নয়", payload: "DIGEST_SKIP" },
  ],
};

const OWNER_DAILY_DIGEST: Bodies = {
  en: {
    body: "Good morning {{1}}. {{2}} customers of {{3}} are due to return today, worth about ₹{{4}}. Tap Send reminders and Accelio will message them for you.",
    variables: ["owner_first_name", "due_count", "business_name", "estimated_amount"],
    buttons: DIGEST_BUTTONS.en,
  },
  hi: {
    body: "सुप्रभात {{1}}। आज {{2}} के {{3}} ग्राहक दोबारा आने वाले हैं, लगभग ₹{{4}} के। रिमाइंडर भेजें दबाएँ, Accelio उन्हें आपकी ओर से मैसेज कर देगा।",
    variables: ["owner_first_name", "business_name", "due_count", "estimated_amount"],
    buttons: DIGEST_BUTTONS.hi,
  },
  hinglish: {
    body: "Good morning {{1}}. Aaj {{2}} ke {{3}} customers wapas aane wale hain, lagbhag ₹{{4}} ke. Reminders bhejo dabaiye, Accelio unhe aapki taraf se message kar dega.",
    variables: ["owner_first_name", "business_name", "due_count", "estimated_amount"],
    buttons: DIGEST_BUTTONS.hinglish,
  },
  bn: {
    body: "সুপ্রভাত {{1}}। আজ {{2}}-এর {{3}} জন গ্রাহকের আবার আসার কথা, প্রায় ₹{{4}}-এর। রিমাইন্ডার পাঠান টিপুন, Accelio আপনার হয়ে তাঁদের মেসেজ করে দেবে।",
    variables: ["owner_first_name", "business_name", "due_count", "estimated_amount"],
    buttons: DIGEST_BUTTONS.bn,
  },
};

const OWNER_EVENING_SUMMARY: Bodies = {
  en: {
    body: "Good evening {{1}}. Today at {{2}}: {{3}} visits and ₹{{4}} in sales. {{5}} customers came back after a reminder, worth ₹{{6}}. Open Accelio for the full day report.",
    variables: ["owner_first_name", "business_name", "visit_count", "sales_amount", "returned_count", "returned_amount"],
  },
  hi: {
    body: "शुभ संध्या {{1}}। आज {{2}} पर {{3}} विज़िट और ₹{{4}} की बिक्री हुई। {{5}} ग्राहक रिमाइंडर के बाद लौटे, ₹{{6}} के। पूरी रिपोर्ट के लिए Accelio खोलें।",
    variables: ["owner_first_name", "business_name", "visit_count", "sales_amount", "returned_count", "returned_amount"],
  },
  hinglish: {
    body: "Good evening {{1}}. Aaj {{2}} par {{3}} visits aur ₹{{4}} ki sale hui. {{5}} customers reminder ke baad wapas aaye, ₹{{6}} ke. Poori report ke liye Accelio kholiye.",
    variables: ["owner_first_name", "business_name", "visit_count", "sales_amount", "returned_count", "returned_amount"],
  },
  bn: {
    body: "শুভ সন্ধ্যা {{1}}। আজ {{2}}-এ {{3}}টি ভিজিট আর ₹{{4}}-এর বিক্রি হয়েছে। রিমাইন্ডারের পরে {{5}} জন গ্রাহক ফিরে এসেছেন, ₹{{6}}-এর। পুরো রিপোর্টের জন্য Accelio খুলুন।",
    variables: ["owner_first_name", "business_name", "visit_count", "sales_amount", "returned_count", "returned_amount"],
  },
};

const OWNER_MONTHLY_REPORT: Bodies = {
  en: {
    body: "Hi {{1}}, {{2}} at {{3}} in short: ₹{{4}} in sales and {{5}} new customers. Reminders: {{6}}. See the full monthly report in Accelio.",
    variables: ["owner_first_name", "month_name", "business_name", "sales_amount", "new_count", "recovered_text"],
  },
  hi: {
    body: "नमस्ते {{1}}, {{2}} का {{3}} का हिसाब: ₹{{4}} की बिक्री और {{5}} नए ग्राहक। रिमाइंडर: {{6}}। पूरी मासिक रिपोर्ट Accelio में देखें।",
    variables: ["owner_first_name", "business_name", "month_name", "sales_amount", "new_count", "recovered_text"],
  },
  hinglish: {
    body: "Hi {{1}}, {{2}} ka {{3}} ka hisaab: ₹{{4}} ki sale aur {{5}} naye customers. Reminders: {{6}}. Poori monthly report Accelio mein dekhiye.",
    variables: ["owner_first_name", "business_name", "month_name", "sales_amount", "new_count", "recovered_text"],
  },
  bn: {
    body: "নমস্কার {{1}}, {{2}}-এর {{3}} মাসের হিসাব: ₹{{4}} বিক্রি আর {{5}} জন নতুন গ্রাহক। রিমাইন্ডার: {{6}}। পুরো মাসিক রিপোর্ট Accelio-তে দেখুন।",
    variables: ["owner_first_name", "business_name", "month_name", "sales_amount", "new_count", "recovered_text"],
  },
};

const GROUPS: { key: TemplateKey; variant: TemplateVariant; category: TemplateCategory; bodies: Bodies; version?: number }[] = [
  { key: "return_reminder", variant: "standard", category: "marketing", bodies: RETURN_REMINDER },
  { key: "return_reminder", variant: "discreet", category: "marketing", bodies: RETURN_REMINDER_DISCREET },
  { key: "offer", variant: "standard", category: "marketing", bodies: OFFER },
  { key: "review_request", variant: "standard", category: "marketing", bodies: REVIEW_REQUEST },
  { key: "whatsapp_bill", variant: "standard", category: "utility", bodies: WHATSAPP_BILL, version: 2 },
  { key: "owner_daily_digest", variant: "standard", category: "utility", bodies: OWNER_DAILY_DIGEST, version: 2 },
  { key: "wallet_expiry", variant: "standard", category: "marketing", bodies: WALLET_EXPIRY },
  { key: "owner_evening_summary", variant: "standard", category: "utility", bodies: OWNER_EVENING_SUMMARY },
  { key: "owner_monthly_report", variant: "standard", category: "utility", bodies: OWNER_MONTHLY_REPORT },
];

export const DEFAULT_TEMPLATES: TemplateDefinition[] = GROUPS.flatMap((group) =>
  TEMPLATE_LANGUAGES.map((language) => ({
    key: group.key,
    language,
    variant: group.variant,
    name: templateName(group.key, language, group.variant, group.version ?? 1),
    category: group.category,
    body: group.bodies[language].body,
    variables: group.bodies[language].variables,
    buttons: group.bodies[language].buttons ?? [],
  }))
);

export const TEMPLATE_KEY_LABELS: Record<TemplateKey, string> = {
  return_reminder: "Return reminder",
  offer: "Offer",
  review_request: "Feedback / review request",
  whatsapp_bill: "WhatsApp bill",
  owner_daily_digest: "Owner daily digest",
  wallet_expiry: "Wallet cashback expiry",
  owner_evening_summary: "Owner evening summary",
  owner_monthly_report: "Owner monthly report",
};
