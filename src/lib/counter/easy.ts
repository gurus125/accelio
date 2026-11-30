/**
 * Helpers that make the counter usable for staff who read little English:
 * a picture for every service, spoken search, errors in plain words in
 * their language, and how long a bill took. Pure.
 */

import { matchService, type ServiceCategory } from "@/lib/intelligence/knowledge";

/* ------------------------------ Service icons ---------------------------- */

/** Which picture a service button shows (lucide icon names, mapped in the component). */
export type ServiceIcon = "scissors" | "beard" | "palette" | "droplets" | "sparkles" | "eye" | "hand" | "crown" | "tag";

const BY_CATEGORY: Record<ServiceCategory, ServiceIcon> = {
  hair: "scissors",
  beard: "beard",
  colour: "palette",
  treatment: "droplets",
  skin: "sparkles",
  hair_removal: "eye",
  nails: "hand",
  occasion: "crown",
};

/** Picture for a service name: from what the service is (Accelio knows ~100 salon services), else a tag. */
export function serviceIcon(name: string, salonType: "salon" | "parlour" | "unisex" | null = null): ServiceIcon {
  const known = matchService(name, { salonType });
  if (!known) return "tag";
  if (known.key.startsWith("threading")) return "eye";
  if (known.category === "hair_removal") return "sparkles";
  return BY_CATEGORY[known.category] ?? "tag";
}

/* ------------------------------ Spoken search ---------------------------- */

const DEVANAGARI = "०१२३४५६७८९";
const BENGALI = "০১২৩৪৫৬৭৮৯";

/** Speech results like "৯৮৩০ ১২ ৩৪" or "98 30 12" become "98301234"; names are kept as said. */
export function spokenToQuery(text: string): string {
  let t = text.trim();
  t = t.replace(/[०-९]/g, (d) => String(DEVANAGARI.indexOf(d))).replace(/[০-৯]/g, (d) => String(BENGALI.indexOf(d)));
  const digits = t.replace(/\D/g, "");
  // Mostly a number: drop spaces, dashes, "+91".
  if (digits.length >= 4 && digits.length >= t.replace(/\s/g, "").length * 0.6) {
    return digits.length > 10 && digits.startsWith("91") ? digits.slice(2) : digits;
  }
  return t.replace(/[.,!?।]+$/u, "");
}

/** Browser speech language for the salon's screen language. */
export function speechLang(language: "en" | "hi" | "bn"): string {
  return language === "hi" ? "hi-IN" : language === "bn" ? "bn-IN" : "en-IN";
}

/* ------------------------------ Plain errors ----------------------------- */

type Lang = "en" | "hi" | "bn";

const FRIENDLY: { match: RegExp; en: string; hi: string; bn: string }[] = [
  { match: /how they paid|payment/i, en: "Tap Cash, UPI or Card first.", hi: "पहले कैश, UPI या कार्ड दबाएँ।", bn: "আগে ক্যাশ, UPI বা কার্ড টিপুন।" },
  { match: /at least one service/i, en: "Tap a service to add it to the bill.", hi: "बिल में जोड़ने के लिए कोई सर्विस दबाएँ।", bn: "বিলে যোগ করতে একটা সার্ভিস টিপুন।" },
  { match: /check the price/i, en: "One price looks wrong. Check the numbers.", hi: "एक दाम गलत लग रहा है। नंबर जाँचें।", bn: "একটা দাম ভুল মনে হচ্ছে। সংখ্যা দেখে নিন।" },
  { match: /10-digit|mobile number|phone/i, en: "The phone number needs 10 digits.", hi: "फ़ोन नंबर 10 अंकों का होना चाहिए।", bn: "ফোন নম্বর ১০ সংখ্যার হতে হবে।" },
  { match: /name/i, en: "Type the customer's name.", hi: "ग्राहक का नाम लिखें।", bn: "গ্রাহকের নাম লিখুন।" },
  { match: /wallet/i, en: "Not enough money in their wallet.", hi: "वॉलेट में इतने पैसे नहीं हैं।", bn: "ওয়ালেটে যথেষ্ট টাকা নেই।" },
  { match: /stamp reward/i, en: "They haven't earned the stamp reward yet.", hi: "अभी स्टैम्प का इनाम नहीं मिला है।", bn: "এখনও স্ট্যাম্পের পুরস্কার পাননি।" },
  { match: /network|fetch|failed to fetch|timeout/i, en: "No internet right now. Try again in a moment.", hi: "अभी इंटरनेट नहीं है। थोड़ी देर में फिर कोशिश करें।", bn: "এখন ইন্টারনেট নেই। একটু পরে আবার চেষ্টা করুন।" },
  { match: /couldn't save|try again/i, en: "Not saved. Please tap Save again.", hi: "सेव नहीं हुआ। फिर से सेव दबाएँ।", bn: "সেভ হয়নি। আবার সেভ টিপুন।" },
];

/**
 * A counter error in plain words, in the staff's language: the local
 * language first when chosen, with English underneath. Unknown messages
 * pass through unchanged.
 */
export function friendlyError(message: string, language: Lang, localFirst = false): string {
  const hit = FRIENDLY.find((f) => f.match.test(message));
  if (!hit) return message;
  if (language === "en") return hit.en;
  return localFirst ? `${hit[language]} (${hit.en})` : `${hit.en} ${hit[language]}`;
}

/* ------------------------------- Bill timing ----------------------------- */

export type BillKind = "repeat" | "new" | "guest";

/** Seconds from the first tap to Save, rounded; null if it doesn't make sense (idle > 1 hour). */
export function billSeconds(startedAt: number | null, savedAt: number): number | null {
  if (startedAt == null) return null;
  const s = Math.round((savedAt - startedAt) / 1000);
  return s >= 1 && s <= 3600 ? s : null;
}

/** Targets (founder, 30 Nov 2026): regular customer under 8 s, new under 15 s, guest under 10 s. */
export const BILL_TARGET_SECONDS: Record<BillKind, number> = { repeat: 8, new: 15, guest: 10 };

export interface TimingSummary {
  bills: number;
  averageSeconds: number | null;
  /** Median by kind. */
  byKind: Partial<Record<BillKind, { bills: number; median: number }>>;
  /** Share of bills within their target. */
  onTarget: number | null;
}

export function summarizeTimings(rows: { kind: BillKind; seconds: number }[]): TimingSummary {
  if (rows.length === 0) return { bills: 0, averageSeconds: null, byKind: {}, onTarget: null };
  const byKind: TimingSummary["byKind"] = {};
  for (const kind of ["repeat", "new", "guest"] as const) {
    const s = rows.filter((r) => r.kind === kind).map((r) => r.seconds).sort((a, b) => a - b);
    if (s.length) byKind[kind] = { bills: s.length, median: s[Math.floor(s.length / 2)] };
  }
  const average = rows.reduce((a, r) => a + r.seconds, 0) / rows.length;
  const onTarget = rows.filter((r) => r.seconds <= BILL_TARGET_SECONDS[r.kind]).length / rows.length;
  return { bills: rows.length, averageSeconds: Math.round(average), byKind, onTarget };
}

/** This week (last 7 days) vs the 7 days before, for the bill-speed trend. */
export function weeklyBillSpeed(rows: { kind: BillKind; seconds: number; created_at: string }[], now: Date = new Date()): { thisWeek: TimingSummary; lastWeek: TimingSummary; fasterBy: number | null } {
  const day = 86_400_000;
  const t = now.getTime();
  const thisWeek = summarizeTimings(rows.filter((r) => t - new Date(r.created_at).getTime() < 7 * day));
  const lastWeek = summarizeTimings(rows.filter((r) => {
    const age = t - new Date(r.created_at).getTime();
    return age >= 7 * day && age < 14 * day;
  }));
  const fasterBy = thisWeek.averageSeconds != null && lastWeek.averageSeconds != null ? lastWeek.averageSeconds - thisWeek.averageSeconds : null;
  return { thisWeek, lastWeek, fasterBy };
}
