/**
 * "Ask Accelio": the owner types a question, Accelio answers from their own
 * data. Rule-based, no AI: each question is matched to one of a fixed set of
 * answers (English, Hindi, Bengali and Hinglish keywords). Pure.
 */

import { addDaysToDateKey, type DateKey } from "@/lib/dates";
import type { BusinessInsight } from "./business";
import { ticketOf, visitsKnown, type CustomerInsight } from "./engine";
import { SEGMENT_LABELS } from "./signals";
import { forecast } from "./owner";

export interface AskItem {
  label: string;
  detail: string;
  href?: string;
}

export interface AskAnswer {
  intent: AskIntent | "unknown";
  text: string;
  items: AskItem[];
}

export type AskIntent =
  | "stopped_coming"
  | "due"
  | "best_customers"
  | "new_customers"
  | "sales"
  | "slow_day"
  | "staff"
  | "services"
  | "forecast"
  | "at_risk";

/** Questions shown as tap-to-ask chips. */
export const SUGGESTED_QUESTIONS: string[] = [
  "Who stopped coming this month?",
  "Who is due this week?",
  "Who are my best customers?",
  "How many new customers this month?",
  "How were sales this week?",
  "Which is my slowest day?",
  "Which staff do customers come back to?",
  "Which services are growing?",
  "How busy will next week be?",
  "How much money is at risk?",
];

const PATTERNS: { intent: AskIntent; words: RegExp }[] = [
  { intent: "stopped_coming", words: /(stop+ed|stopped|not coming|lost|left|gone|nahi aa|nahin aa|नहीं आ|छोड़|আসছে না|আসা বন্ধ|chhod|slipping|lapsed)/i },
  { intent: "due", words: /(due|remind|reminder|coming soon|aane wale|आने वाले|आएँगे|আসবে|আসার কথা|this week who|kaun aayega)/i },
  { intent: "best_customers", words: /(best|top|loyal|vip|gold|regular|sabse acche|सबसे अच्छे|পুরনো|সেরা)/i },
  { intent: "new_customers", words: /(new customer|new client|naye|नए|নতুন|first time|first-time)/i },
  { intent: "sales", words: /(sales|sale|revenue|earn|income|kamai|कमाई|बिक्री|বিক্রি|আয়|how much did|kitna kamaya)/i },
  { intent: "slow_day", words: /(slow|quiet|empty|khali|खाली|धीमा|ফাঁকা|least busy)/i },
  { intent: "staff", words: /(staff|employee|stylist|barber|beautician|स्टाफ|স্টাফ|kaun sa staff)/i },
  { intent: "services", words: /(service|growing|fading|popular|सर्विस|সার্ভিস|haircut|facial|colour|color)/i },
  { intent: "forecast", words: /(next week|tomorrow|busy|forecast|kal|कल|आगे|আগামী|কাল|how many will)/i },
  { intent: "at_risk", words: /(risk|losing|lose|money|nuksan|नुकसान|ক্ষতি|at risk)/i },
];

/** Which answer a question is asking for (first match wins; order matters). */
export function matchIntent(question: string): AskIntent | null {
  const q = question.trim();
  if (!q) return null;
  for (const p of PATTERNS) if (p.words.test(q)) return p.intent;
  return null;
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const customerItem = (c: CustomerInsight, detail: string): AskItem => ({ label: c.customer.name, detail, href: `/customers/${c.customer.id}` });

export function answerQuestion(question: string, insight: BusinessInsight, today: DateKey): AskAnswer {
  const intent = matchIntent(question);
  const withVisits = insight.customers.filter((c) => c.occasions > 0);
  if (!intent) {
    return {
      intent: "unknown",
      text: "Accelio can answer questions about your customers, sales, staff and services. Try one of these:",
      items: SUGGESTED_QUESTIONS.slice(0, 5).map((q) => ({ label: q, detail: "" })),
    };
  }
  switch (intent) {
    case "stopped_coming": {
      const monthAgo = addDaysToDateKey(today, -75);
      const list = withVisits
        .filter((c) => (c.status === "slipping" || c.status === "lost") && visitsKnown(c) >= 2 && (c.lastDate ?? "") >= monthAgo)
        .sort((a, b) => ticketOf(b) * (b.visitsPerYear ?? 0) - ticketOf(a) * (a.visitsPerYear ?? 0));
      return {
        intent,
        text: list.length
          ? `${list.length} regular${list.length === 1 ? "" : "s"} recently stopped coming (later than their usual rhythm). Most valuable first:`
          : "No regulars have recently stopped coming. 👍",
        items: list.slice(0, 10).map((c) => customerItem(c, `last visit ${c.daysSince} days ago, usually every ${c.cycle?.days ?? "?"} days`)),
      };
    }
    case "due": {
      const weekEnd = addDaysToDateKey(today, 7);
      const list = withVisits
        .filter((c) => c.nextVisit && c.nextVisit.from <= weekEnd && c.status !== "lost")
        .sort((a, b) => b.reminderPotential - a.reminderPotential);
      return {
        intent,
        text: `${list.length} customer${list.length === 1 ? " is" : "s are"} due in the next 7 days.${insight.remindToday.length ? ` ${insight.remindToday.length} are worth a reminder today.` : ""}`,
        items: list.slice(0, 10).map((c) => customerItem(c, `${c.nextVisit?.label ?? ""}${c.canRemindNow ? " · remind today" : ""}`)),
      };
    }
    case "best_customers": {
      const list = [...withVisits].filter((c) => c.status !== "lost").sort((a, b) => b.expectedYearValue - a.expectedYearValue);
      return {
        intent,
        text: "Your most valuable customers (expected ₹ over the next year, estimated):",
        items: list.slice(0, 10).map((c) => customerItem(c, `${rupees(c.expectedYearValue)} a year · ${c.occasions} visits${c.segment ? ` · ${SEGMENT_LABELS[c.segment].label}` : ""}`)),
      };
    }
    case "new_customers": {
      const monthStart = `${today.slice(0, 7)}-01`;
      const firstThisMonth = withVisits.filter((c) => (c.firstDate ?? "") >= monthStart);
      // New means new: not someone from the register, and not a first bill in the salon's first weeks on Accelio.
      const list = firstThisMonth.filter((c) => (c.tenure ?? "new") === "new").sort((a, b) => ((a.firstDate ?? "") < (b.firstDate ?? "") ? 1 : -1));
      const unsure = firstThisMonth.filter((c) => c.tenure === "unknown").length;
      const back = list.filter((c) => c.occasions >= 2).length;
      return {
        intent,
        text:
          `${list.length} new customer${list.length === 1 ? "" : "s"} this month${list.length ? `; ${back} already came back` : ""}.` +
          (unsure ? ` ${unsure} more had their first bill on Accelio this month; in your first weeks most of those are old customers, so Accelio doesn't count them as new.` : "") +
          (insight.salon?.firstReturn ? ` Usually ${Math.round(insight.salon.firstReturn.returnRate * 100)}% of new customers return.` : ""),
        items: list.slice(0, 10).map((c) => customerItem(c, `first visit ${c.firstDate}`)),
      };
    }
    case "sales": {
      const d = insight.daily;
      const week = d.slice(-7).reduce((a, p) => a + p.sales, 0);
      // "Your usual week" needs 4 full weeks before this one.
      const prior = d.length >= 35 ? d.slice(-35, -7).reduce((a, p) => a + p.sales, 0) / 4 : 0;
      const monthStart = `${today.slice(0, 7)}-01`;
      const month = d.filter((p) => p.date >= monthStart).reduce((a, p) => a + p.sales, 0);
      const change = prior > 0 ? Math.round(((week - prior) / prior) * 100) : null;
      return {
        intent,
        text: `Last 7 days: ${rupees(week)}${change != null ? ` (${change >= 0 ? "+" : ""}${change}% vs your usual week)` : ""}. This month so far: ${rupees(month)}. Yesterday: ${rupees(insight.pulse.daySales)}.`,
        items: d.slice(-7).map((p) => ({ label: p.date, detail: `${rupees(p.sales)} · ${p.visits} visits` })),
      };
    }
    case "slow_day": {
      const days = [...insight.weekdays].filter((w) => w.averageVisits > 0).sort((a, b) => a.averageSales - b.averageSales);
      return {
        intent,
        text: days.length ? `Your slowest day is ${days[0].name} (about ${rupees(days[0].averageSales)} on average). Use "Fill my slow day" to send an offer.` : "Not enough history yet to tell.",
        items: days.map((w) => ({ label: w.name, detail: `about ${rupees(w.averageSales)}, ${w.averageVisits.toFixed(1)} visits` })),
      };
    }
    case "staff": {
      const list = insight.staff.filter((s) => s.retention != null).sort((a, b) => (b.retention ?? 0) - (a.retention ?? 0));
      return {
        intent,
        text: list.length ? `${list[0].staff}'s customers come back most (${Math.round((list[0].retention ?? 0) * 100)}%).` : "Not enough staff history yet. Pick the staff member on each bill line.",
        items: list.map((s) => ({ label: s.staff, detail: `${Math.round((s.retention ?? 0) * 100)}% came back · ${s.visits90} visits in 90 days` })),
      };
    }
    case "services": {
      const t = insight.serviceTrends;
      const growing = t.filter((s) => s.trend === "growing" || s.trend === "new");
      const fading = t.filter((s) => s.trend === "fading");
      return {
        intent,
        text: t.length
          ? `${growing.length ? `Growing: ${growing.slice(0, 3).map((s) => s.label).join(", ")}. ` : ""}${fading.length ? `Fading: ${fading.slice(0, 3).map((s) => s.label).join(", ")}.` : "Nothing is fading."}`
          : "Not enough service history yet.",
        items: t.slice(0, 10).map((s) => ({ label: s.label, detail: `${s.last90} visits in 3 months${s.change != null ? ` (${s.change > 0 ? "+" : ""}${Math.round(s.change * 100)}%)` : ""}` })),
      };
    }
    case "forecast": {
      const f = forecast({ customers: insight.customers, daily: insight.daily, today, days: 7, perStaff: insight.perStaff });
      return {
        intent,
        text: `Next 7 days: about ${f.next7.customers} customers and ${rupees(f.next7.sales)} (estimated).`,
        items: f.days.map((d) => ({ label: `${d.weekday} ${d.date.slice(8)}`, detail: `~${Math.round(d.customers)} customers${d.staffNeeded ? ` · ${d.staffNeeded} staff` : ""}` })),
      };
    }
    case "at_risk": {
      const list = withVisits.filter((c) => c.monthlyAtRisk > 0).sort((a, b) => b.monthlyAtRisk - a.monthlyAtRisk);
      return {
        intent,
        text: `About ${rupees(insight.monthlyAtRisk)} a month (estimated) from ${list.length} overdue or slipping customers. Biggest first:`,
        items: list.slice(0, 10).map((c) => customerItem(c, `${rupees(c.monthlyAtRisk)} a month · last visit ${c.daysSince} days ago`)),
      };
    }
  }
}
