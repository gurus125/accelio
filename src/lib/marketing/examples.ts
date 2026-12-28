/**
 * The website's worked examples. The salons are made up; everything shown
 * about them is worked out by Accelio's real code (the same functions the
 * app uses), so an example can never promise something the product
 * doesn't do. Pure and deterministic: safe to run at build time.
 */

import { addDaysToDateKey, businessDateKey, daysBetweenDateKeys, type DateKey } from "@/lib/dates";
import { analyzeBusiness, insightForecast, type BusinessInsight } from "@/lib/intelligence/business";
import type { CustomerInsight, IntelCustomer, IntelVisit } from "@/lib/intelligence/engine";
import { findLeaks, type LeakCustomer, type LeakReport } from "@/lib/intelligence/leaks";
import { forecastToKeep, forecastTrack, type Forecast, type ForecastTrack, type StoredForecast } from "@/lib/intelligence/owner";
import { maturity, salonHistory, warmupDaysFor, type HistoryOccasion, type Maturity } from "@/lib/intelligence/history";
import { estimateMoneyBack, type MoneyBackCounts, type MoneyBackEstimate } from "@/lib/proof/money-back";
import { generateDemoSalon } from "@/lib/demo/generate";
import { sampleSalon, type SampleSalon } from "@/lib/offers/sample-salon";
import { DEFAULT_TEMPLATES, VARIABLE_EXAMPLES, type TemplateKey, type TemplateLanguage } from "@/lib/templates/catalog";
import { renderTemplateBody } from "@/lib/templates/render";

const TZ = "Asia/Kolkata";

/* ---------------------------- Real message texts -------------------------- */

/** The exact text of one of Accelio's WhatsApp messages, filled with example values. */
export function exampleMessage(key: TemplateKey, language: TemplateLanguage, variant: "standard" | "discreet" = "standard", values: Partial<typeof VARIABLE_EXAMPLES> = {}): { text: string; buttons: string[] } {
  const t = DEFAULT_TEMPLATES.find((d) => d.key === key && d.language === language && d.variant === variant) ?? DEFAULT_TEMPLATES.find((d) => d.key === key && d.language === language);
  if (!t) throw new Error(`No template ${key}/${language}/${variant}`);
  const filled = { ...VARIABLE_EXAMPLES, ...values };
  return { text: renderTemplateBody(t.body, t.variables.map((v) => filled[v])), buttons: t.buttons.map((b) => b.text) };
}

/* ------------------------------ One customer ------------------------------ */

export interface RhythmExample {
  name: string;
  service: string;
  /** Their visits, oldest first, with the gap in days since the one before. */
  visits: { date: DateKey; gap: number | null }[];
  usualGap: number;
  low: number;
  high: number;
  daysSince: number;
  /** "Likely 24–30 Nov". */
  nextLabel: string;
  nextFrom: DateKey;
  nextTo: DateKey;
  reasons: string[];
  today: DateKey;
}

/** A regular of the sample salon and what Accelio has learnt about them. */
export function exampleRhythm(salon: SampleSalon = sampleSalon()): RhythmExample {
  const daysOf = (id: string) => Array.from(new Set(salon.visits.filter((v) => v.customerId === id).map((v) => businessDateKey(new Date(v.at), TZ)))).sort();
  // A steady regular who is not due yet: every one of their last gaps close to their usual one.
  const pick = salon.insight.customers
    .filter((c) => c.cycle && c.cycle.source === "personal" && c.nextVisit && c.occasions >= 6 && c.daysSince != null && c.daysSince >= 8 && c.daysSince < c.cycle.low)
    .filter((c) => {
      const d = daysOf(c.customer.id).slice(-6);
      return d.every((date, i) => i === 0 || Math.abs(daysBetweenDateKeys(d[i - 1], date) - (c.cycle?.days ?? 0)) <= 6);
    })
    .sort((a, b) => (b.daysSince ?? 0) - (a.daysSince ?? 0) || (a.customer.name ?? "").localeCompare(b.customer.name ?? ""))[0];
  if (!pick || !pick.cycle || !pick.nextVisit) throw new Error("The sample salon has no regular to show");
  const last = daysOf(pick.customer.id).slice(-6);
  const focus = pick.services.slice().sort((a, b) => b.occasions - a.occasions)[0];
  return {
    name: pick.customer.name ?? "A regular",
    service: focus?.label ?? "Haircut",
    visits: last.map((date, i) => ({ date, gap: i === 0 ? null : daysBetweenDateKeys(last[i - 1], date) })),
    usualGap: pick.cycle.days,
    low: pick.cycle.low,
    high: pick.cycle.high,
    daysSince: pick.daysSince as number,
    nextLabel: pick.nextVisit.label,
    nextFrom: pick.nextVisit.from,
    nextTo: pick.nextVisit.to,
    reasons: pick.reasons.slice(0, 4),
    today: salon.today,
  };
}

/** Who the sample salon should remind today, with the engine's own reasons. */
export function exampleDueToday(salon: SampleSalon = sampleSalon(), count = 4): { name: string; status: string; reason: string; worth: number }[] {
  // The top of the engine's own list, one customer per service and how late they are, so the example isn't four of the same.
  const seen = new Set<string>();
  const out: CustomerInsight[] = [];
  for (const c of salon.insight.remindToday) {
    const kind = `${c.status}|${c.focus?.key ?? c.services[0]?.key ?? ""}`;
    if (seen.has(kind)) continue;
    seen.add(kind);
    out.push(c);
    if (out.length === count) break;
  }
  return out.map((c) => ({
    name: c.customer.name ?? "Customer",
    status: String(c.status ?? ""),
    reason: c.reasons[0] ?? "",
    worth: Math.round(c.valueTicket ?? c.averageTicket ?? 0),
  }));
}

/* --------------------------- Where customers are lost --------------------- */

/**
 * A made-up salon with one real pattern in it: new customers who first
 * come on its packed Sundays come back less than those who first come on
 * a normal day. The finder is not told; it has to find it.
 */
export function exampleLeakCustomers(today: DateKey): LeakCustomer[] {
  const ago = (n: number) => addDaysToDateKey(today, -n);
  const isSunday = (n: number) => new Date(`${ago(n)}T00:00:00Z`).getUTCDay() === 0;
  // The last four weeks, split into its Sundays and its other days.
  const sundays: number[] = [];
  const normal: number[] = [];
  for (let k = 1; k <= 28; k++) (isSunday(k) ? sundays : normal).push(k);
  const STAFF = ["Sonu", "Raju", "Imran"];
  const customers: LeakCustomer[] = [];
  let n = 0;
  const visit = (k: number, i: number, service = "haircut") => ({ date: ago(k), staff: [STAFF[i % STAFF.length]], services: [service] });

  // Regulars: every 4 weeks on their own day. Sundays are packed (14 regulars each) against 4 or 5 on other days.
  // About 1 in 7 has stopped, on every kind of day alike.
  let onNormal = 0;
  for (let i = 0; i < 168; i++) {
    const start = i % 3 === 0 ? sundays[(i / 3) % sundays.length] : normal[onNormal++ % normal.length];
    const stopped = i % 7 === 3;
    const occasions = [];
    for (let k = start + (stopped ? 84 : 0); k < 260; k += 28) occasions.unshift(visit(k, i, i % 5 === 0 ? "beard_trim" : "haircut"));
    customers.push({ id: `r${n++}`, occasions, windowDays: 40, tenure: "existing", earlierVisits: 0, monthly: 260 });
  }
  // New customers who first came on a Sunday, 2 to 8 months ago: 12 of 36 came back.
  for (let i = 0; i < 36; i++) {
    const first = sundays[i % sundays.length] + 28 * (2 + (Math.floor(i / sundays.length) % 6));
    const back = i % 3 === 0;
    customers.push({ id: `s${n++}`, occasions: back ? [visit(first, i), visit(normal[(i * 3) % normal.length], i)] : [visit(first, i)], windowDays: 40, tenure: "new", earlierVisits: 0, monthly: 240 });
  }
  // New customers who first came on any other day: 42 of 60 came back.
  for (let i = 0; i < 60; i++) {
    const first = normal[i % normal.length] + 28 * (2 + (Math.floor(i / normal.length) % 6));
    const back = i % 10 < 7;
    customers.push({ id: `n${n++}`, occasions: back ? [visit(first, i), visit(normal[(i * 7) % normal.length], i)] : [visit(first, i)], windowDays: 40, tenure: "new", earlierVisits: 0, monthly: 240 });
  }
  return customers;
}

const SERVICE_LABELS: Record<string, string> = { haircut: "Haircut", beard_trim: "Beard trim" };

export function exampleLeaks(today: DateKey = "2026-12-13"): LeakReport {
  return findLeaks({ customers: exampleLeakCustomers(today), today, serviceLabel: (k) => SERVICE_LABELS[k] ?? k });
}

/* ------------------------- The forecast checks itself --------------------- */

export interface ForecastExample {
  track: ForecastTrack;
  forecast: Forecast;
  today: DateKey;
  customers: number;
  weeks: number;
}

/**
 * A simulated salon run the way the app runs: every week Accelio makes a
 * forecast, keeps it, and the next week checks it against who came. What
 * comes out is whatever the real code produces, good weeks and bad.
 */
export function exampleForecastCheck(customerCount = 200, weeks = 8, now: Date = new Date("2026-12-13T06:30:00Z")): ForecastExample {
  const data = generateDemoSalon(customerCount, now);
  const customers: IntelCustomer[] = data.customers.map((c) => ({ id: c.key, name: c.name, phone: c.phone, gender: c.gender, canMessage: c.whatsappConsent, lastMessagedAt: null }));
  const visits: IntelVisit[] = data.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: `${v.customerKey}|${v.at}`, staff: v.staff }));
  const kept: StoredForecast[] = [];
  let insight: BusinessInsight | null = null;
  let today = businessDateKey(now, TZ);
  // Mornings, one a week, from `weeks` weeks ago to today (plus one more a day later, so the last full week is judged).
  for (let w = weeks; w >= 0; w--) {
    const at = new Date(now.getTime() - (w * 7 + (w > 0 ? 1 : 0)) * 86_400_000);
    today = businessDateKey(at, TZ);
    insight = analyzeBusiness({ customers, visits: visits.filter((v) => new Date(v.at) < at), ctx: { now: at, timeZone: TZ, salonType: "unisex" } });
    insight.forecastTrack = forecastTrack(kept, insight.daily, today);
    const keep = forecastToKeep(insightForecast(insight, today), insight.forecastTrack.correction);
    if (keep) kept.push({ day: today, ...keep });
  }
  const final = insight as BusinessInsight;
  return { track: final.forecastTrack as ForecastTrack, forecast: insightForecast(final, today), today, customers: customerCount, weeks };
}

/* ------------------------------ "Not yet" -------------------------------- */

/** What Accelio says it knows on day 10 of a brand-new unisex salon that brought 120 customers from its register. */
export function exampleMaturity(today: DateKey = "2026-12-13"): Maturity {
  const first = addDaysToDateKey(today, -9);
  // 120 customers from the register (no bill yet), 30 billed on the first nine days, 6 of them twice.
  const fromRegister: HistoryOccasion[][] = Array.from({ length: 120 }, (_, i) => [{ date: addDaysToDateKey(today, -(40 + (i % 90))), imported: true }]);
  const billed: HistoryOccasion[][] = Array.from({ length: 30 }, (_, i) => [{ date: addDaysToDateKey(first, i % 9) }, ...(i < 6 ? [{ date: addDaysToDateKey(first, 8) }] : [])]);
  const history = salonHistory([...fromRegister, ...billed], today, warmupDaysFor("unisex"));
  return maturity({ today, history, customersWithVisits: 150, repeatCustomers: 6, firstReturnMeasured: false, upliftMeasured: false });
}

/* ------------------------------ Money proof ------------------------------ */

/** A month of reminders at a made-up salon, put through the real money-back sum. */
export const EXAMPLE_MONEY_BACK_COUNTS: MoneyBackCounts = {
  messaged_count: 160,
  messaged_returned: 74,
  messaged_return_amount: 74 * 340,
  held_back_count: 40,
  held_back_returned: 12,
  held_back_return_amount: 12 * 330,
  not_sent_count: 0,
};

export function exampleMoneyBack(counts: MoneyBackCounts = EXAMPLE_MONEY_BACK_COUNTS): MoneyBackEstimate {
  return estimateMoneyBack(counts);
}
