/**
 * Second-language labels on staff screens ("New bill / নতুন বিল").
 * Hindi by default; Bengali when the salon's WhatsApp language is Bengali
 * (a Kolkata salon that messages customers in বাংলা usually wants its
 * counter in বাংলা too). Pure.
 */

export type StaffLanguage = "hi" | "bn";

export const STAFF_LABELS = {
  firstTime: { hi: "पहली बार", bn: "প্রথমবার" },
  newBill: { hi: "नया बिल", bn: "নতুন বিল" },
  phoneOrName: { hi: "फ़ोन या नाम", bn: "ফোন বা নাম" },
  newCustomer: { hi: "नया ग्राहक", bn: "নতুন গ্রাহক" },
  mobile: { hi: "मोबाइल नंबर", bn: "মোবাইল নম্বর" },
  name: { hi: "नाम", bn: "নাম" },
  female: { hi: "महिला", bn: "মহিলা" },
  male: { hi: "पुरुष", bn: "পুরুষ" },
  note: { hi: "नोट", bn: "নোট" },
  history: { hi: "पिछली सर्विस", bn: "আগের সার্ভিস" },
  suggests: { hi: "सुझाव", bn: "পরামর্শ" },
  services: { hi: "सर्विस", bn: "সার্ভিস" },
  staff: { hi: "स्टाफ", bn: "স্টাফ" },
  consent: { hi: "WhatsApp पर मैसेज के लिए हाँ", bn: "WhatsApp-এ মেসেজের জন্য হ্যাঁ" },
  payment: { hi: "भुगतान", bn: "পেমেন্ট" },
  saveBill: { hi: "बिल सेव करें", bn: "বিল সেভ করুন" },
  discount: { hi: "छूट", bn: "ছাড়" },
  total: { hi: "कुल", bn: "মোট" },
  dayReport: { hi: "दिन की रिपोर्ट", bn: "দিনের রিপোর্ট" },
} as const satisfies Record<string, Record<StaffLanguage, string>>;

export type StaffLabelKey = keyof typeof STAFF_LABELS;

export function staffLanguageFor(whatsappLanguage: string | null | undefined): StaffLanguage {
  return whatsappLanguage === "bn" ? "bn" : "hi";
}

/** All labels in one language, e.g. `const t = staffLabels("bn"); t.newBill`. */
export function staffLabels(language: StaffLanguage): Record<StaffLabelKey, string> {
  const out = {} as Record<StaffLabelKey, string>;
  for (const key of Object.keys(STAFF_LABELS) as StaffLabelKey[]) out[key] = STAFF_LABELS[key][language];
  return out;
}
