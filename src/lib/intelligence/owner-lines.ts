/**
 * One useful line for the owner's evening WhatsApp, picked from the day's
 * insight: slipping regulars first, then tomorrow being a slow day, then
 * who to remind tomorrow. Pure; English, Hindi and Hinglish.
 */

import { WEEKDAY_NAMES, visitsKnown } from "./engine";
import type { BusinessInsight } from "./business";

export type OwnerLanguage = "en" | "hi" | "hinglish" | "bn";

function firstNames(names: string[]): string {
  return names.map((n) => n.trim().split(/\s+/)[0]).join(", ");
}

export function eveningInsightLine(insight: BusinessInsight, language: OwnerLanguage, tomorrowWeekday: number): string | null {
  const slipping = insight.customers
    .filter((c) => visitsKnown(c) >= 3 && (c.status === "slipping" || c.status === "overdue"))
    .sort((a, b) => b.monthlyAtRisk - a.monthlyAtRisk)
    .slice(0, 3);
  if (slipping.length > 0) {
    const names = firstNames(slipping.map((c) => c.customer.name));
    const n = slipping.length;
    if (language === "hi") return `💡 ${n} पुराने ग्राहक दूर हो रहे हैं: ${names}। आज एक फ़ोन कॉल उन्हें वापस ला सकता है।`;
    if (language === "bn") return `💡 ${n} জন পুরনো গ্রাহক দূরে সরে যাচ্ছেন: ${names}। একটা ফোন কল ওঁদের ফিরিয়ে আনতে পারে।`;
    if (language === "hinglish") return `💡 ${n} regular customers door ho rahe hain: ${names}. Ek phone call unhe wapas la sakta hai.`;
    return `💡 ${n} regular${n === 1 ? " is" : "s are"} slipping away: ${names}. A quick call could bring them back.`;
  }

  if (insight.slowDays.some((d) => d.weekday === tomorrowWeekday)) {
    const day = WEEKDAY_NAMES[tomorrowWeekday];
    if (language === "hi") return `💡 कल (${day}) आम तौर पर धीमा दिन होता है। ऐप में "Fill my slow day" से ऑफ़र भेजें।`;
    if (language === "bn") return `💡 কাল (${day}) সাধারণত ফাঁকা দিন। অ্যাপে "Fill my slow day" থেকে অফার পাঠান।`;
    if (language === "hinglish") return `💡 Kal (${day}) aam taur par slow din hota hai. App mein "Fill my slow day" se offer bhejiye.`;
    return `💡 Tomorrow (${day}) is usually slow. Send an offer with "Fill my slow day" in the app.`;
  }

  if (insight.remindToday.length > 0) {
    const n = insight.remindToday.length;
    if (language === "hi") return `💡 ${n} ग्राहक अभी आने वाले हैं। सुबह के मैसेज में "रिमाइंडर भेजें" दबाएँ।`;
    if (language === "bn") return `💡 ${n} জন গ্রাহকের আসার সময় হয়েছে। সকালের মেসেজে "রিমাইন্ডার পাঠান" টিপুন।`;
    if (language === "hinglish") return `💡 ${n} customers aane wale hain. Subah ke message mein "Reminders bhejo" dabaiye.`;
    return `💡 ${n} customer${n === 1 ? " is" : "s are"} due. Tap "Send reminders" in tomorrow's morning message.`;
  }
  return null;
}

/** The evening line for an unusual day (owner only). */
export function unusualAlertLine(alert: { kind: "low_cash" | "high_discount" | "low_sales"; text: string }, language: OwnerLanguage): string {
  const what = {
    low_cash: { en: "cash in today's sales was much lower than usual", hi: "आज की बिक्री में कैश आम से बहुत कम रहा", bn: "আজকের বিক্রিতে ক্যাশ সাধারণের চেয়ে অনেক কম", hinglish: "aaj ki sale mein cash aam se bahut kam raha" },
    high_discount: { en: "discounts today were much higher than usual", hi: "आज छूट आम से बहुत ज़्यादा दी गई", bn: "আজ ছাড় সাধারণের চেয়ে অনেক বেশি দেওয়া হয়েছে", hinglish: "aaj discount aam se bahut zyada diya gaya" },
    low_sales: { en: "the average bill was much lower than usual", hi: "औसत बिल आम से बहुत कम रहा", bn: "গড় বিল সাধারণের চেয়ে অনেক কম", hinglish: "average bill aam se bahut kam raha" },
  }[alert.kind];
  if (language === "hi") return `⚠️ ध्यान दें: ${what.hi}। विवरण ऐप में (Insights)।`;
  if (language === "bn") return `⚠️ খেয়াল করুন: ${what.bn}। বিস্তারিত অ্যাপে (Insights)।`;
  if (language === "hinglish") return `⚠️ Dhyan dein: ${what.hinglish}. Details app mein (Insights).`;
  return `⚠️ Worth a look: ${alert.text}`;
}

/** The evening line for a money-leak alert (owner only). */
export function leakAlertLine(alert: { staff: string; kind: "high_discount" | "many_fixes" | "big_discounts" }, language: OwnerLanguage): string {
  const s = alert.staff;
  const what = {
    high_discount: {
      en: `${s} gave much more discount than usual this week`,
      hi: `${s} ने इस हफ़्ते आम से बहुत ज़्यादा छूट दी`,
      bn: `${s} এই সপ্তাহে সাধারণের চেয়ে অনেক বেশি ছাড় দিয়েছেন`,
      hinglish: `${s} ne is hafte aam se bahut zyada discount diya`,
    },
    many_fixes: {
      en: `several of ${s}'s bills were fixed (cancelled) this week`,
      hi: `इस हफ़्ते ${s} के कई बिल बदले (रद्द) गए`,
      bn: `এই সপ্তাহে ${s}-এর কয়েকটা বিল বাতিল করা হয়েছে`,
      hinglish: `is hafte ${s} ke kai bill cancel kiye gaye`,
    },
    big_discounts: {
      en: `many of ${s}'s bills had 30% or more off this week`,
      hi: `इस हफ़्ते ${s} के कई बिलों पर 30% या ज़्यादा छूट थी`,
      bn: `এই সপ্তাহে ${s}-এর অনেক বিলে 30% বা তার বেশি ছাড় ছিল`,
      hinglish: `is hafte ${s} ke kai bills par 30% ya zyada discount tha`,
    },
  }[alert.kind];
  if (language === "hi") return `⚠️ ध्यान दें: ${what.hi}। विवरण ऐप में (Insights)।`;
  if (language === "bn") return `⚠️ খেয়াল করুন: ${what.bn}। বিস্তারিত অ্যাপে (Insights)।`;
  if (language === "hinglish") return `⚠️ Dhyan dein: ${what.hinglish}. Details app mein (Insights).`;
  return `⚠️ Worth a look: ${what.en}. Details in the app (Insights).`;
}
