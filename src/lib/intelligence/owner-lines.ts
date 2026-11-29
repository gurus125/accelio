/**
 * One useful line for the owner's evening WhatsApp, picked from the day's
 * insight: slipping regulars first, then tomorrow being a slow day, then
 * who to remind tomorrow. Pure; English, Hindi and Hinglish.
 */

import { WEEKDAY_NAMES } from "./engine";
import type { BusinessInsight } from "./business";

export type OwnerLanguage = "en" | "hi" | "hinglish";

function firstNames(names: string[]): string {
  return names.map((n) => n.trim().split(/\s+/)[0]).join(", ");
}

export function eveningInsightLine(insight: BusinessInsight, language: OwnerLanguage, tomorrowWeekday: number): string | null {
  const slipping = insight.customers
    .filter((c) => c.occasions >= 3 && (c.status === "slipping" || c.status === "overdue"))
    .sort((a, b) => b.monthlyAtRisk - a.monthlyAtRisk)
    .slice(0, 3);
  if (slipping.length > 0) {
    const names = firstNames(slipping.map((c) => c.customer.name));
    const n = slipping.length;
    if (language === "hi") return `💡 ${n} पुराने ग्राहक दूर हो रहे हैं: ${names}। आज एक फ़ोन कॉल उन्हें वापस ला सकता है।`;
    if (language === "hinglish") return `💡 ${n} regular customers door ho rahe hain: ${names}. Ek phone call unhe wapas la sakta hai.`;
    return `💡 ${n} regular${n === 1 ? " is" : "s are"} slipping away: ${names}. A quick call could bring them back.`;
  }

  if (insight.slowDays.some((d) => d.weekday === tomorrowWeekday)) {
    const day = WEEKDAY_NAMES[tomorrowWeekday];
    if (language === "hi") return `💡 कल (${day}) आम तौर पर धीमा दिन होता है। ऐप में "Fill my slow day" से ऑफ़र भेजें।`;
    if (language === "hinglish") return `💡 Kal (${day}) aam taur par slow din hota hai. App mein "Fill my slow day" se offer bhejiye.`;
    return `💡 Tomorrow (${day}) is usually slow. Send an offer with "Fill my slow day" in the app.`;
  }

  if (insight.remindToday.length > 0) {
    const n = insight.remindToday.length;
    if (language === "hi") return `💡 ${n} ग्राहक अभी आने वाले हैं। सुबह के मैसेज में "रिमाइंडर भेजें" दबाएँ।`;
    if (language === "hinglish") return `💡 ${n} customers aane wale hain. Subah ke message mein "Reminders bhejo" dabaiye.`;
    return `💡 ${n} customer${n === 1 ? " is" : "s are"} due. Tap "Send reminders" in tomorrow's morning message.`;
  }
  return null;
}
