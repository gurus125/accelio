/**
 * What Accelio really knows about a salon's history, and what it doesn't.
 *
 * A salon's data does not start at its first customer. It starts the day
 * the salon began billing in Accelio (or uploading visits). Before that
 * there is, at most, a register import: one "last visit" per customer, with
 * no amounts. Three things follow, and the whole engine respects them:
 *
 *  1. Imported visits are real but partial. They say when a customer was
 *     last in; they are not a day's sales and not a "first visit".
 *  2. Day-by-day numbers (sales, visits, weekday patterns, trends) only
 *     mean something from the first day of real data onwards. Averaging
 *     over the empty days before it makes every week look like growth.
 *  3. A customer's first bill in Accelio is not their first visit to the
 *     salon. In the first weeks almost every "new" customer is an old
 *     regular being billed here for the first time.
 *
 * Pure (no Supabase).
 */

import { addDaysToDateKey, daysBetweenDateKeys, type DateKey } from "@/lib/dates";

/**
 * How long after the first real bill a customer's first bill still says
 * nothing about whether they are new. Most regulars (haircut 4 weeks,
 * facial a month, colour 6 weeks) have been in once by then.
 */
export const WARMUP_DAYS = 45;
/** A break in activity longer than this starts the history again (a one-off old entry is not "history"). */
export const MAX_GAP_DAYS = 45;

export interface SalonHistory {
  /** First day of real, day-by-day data (bills, uploaded visits, check-ins). Null until there is some. */
  observedFrom: DateKey | null;
  /** Complete days of real data: from observedFrom up to yesterday. */
  observedDays: number;
  /** Customers first seen before this day may be old customers (their first bill here is not their first visit). */
  warmupUntil: DateKey | null;
  /** Customers who came from the register import. */
  importedCustomers: number;
}

export const NO_HISTORY: SalonHistory = { observedFrom: null, observedDays: 0, warmupUntil: null, importedCustomers: 0 };

/** The part of a visit day this module needs. */
export interface HistoryOccasion {
  date: DateKey;
  /** The whole day came from the register import. */
  imported?: boolean;
}

/** Works out where the salon's real data starts, from every customer's visit days. */
export function salonHistory(occasionsByCustomer: Iterable<HistoryOccasion[]>, today: DateKey): SalonHistory {
  const active = new Set<DateKey>();
  let importedCustomers = 0;
  for (const occs of occasionsByCustomer) {
    let imported = false;
    for (const o of occs) {
      if (o.imported) imported = true;
      else if (o.date <= today) active.add(o.date);
    }
    if (imported) importedCustomers++;
  }
  if (active.size === 0) return { ...NO_HISTORY, importedCustomers };
  // The latest unbroken stretch of activity: walk back from the newest day until a long gap.
  const days = Array.from(active).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  let observedFrom = days[0];
  for (let i = 1; i < days.length; i++) {
    if (daysBetweenDateKeys(days[i], observedFrom) > MAX_GAP_DAYS) break;
    observedFrom = days[i];
  }
  return {
    observedFrom,
    observedDays: Math.max(0, daysBetweenDateKeys(observedFrom, today)),
    warmupUntil: addDaysToDateKey(observedFrom, WARMUP_DAYS),
    importedCustomers,
  };
}

/**
 * existing: a customer from before Accelio (in the register import).
 * new:      first seen after the warm-up, so their first bill really is their first visit.
 * unknown:  first billed in the salon's first weeks on Accelio: may be either.
 */
export type Tenure = "existing" | "new" | "unknown";

export function tenureOf(occasions: HistoryOccasion[], history: Pick<SalonHistory, "warmupUntil">, priorVisits?: number | null): Tenure {
  if (occasions.length === 0) return "unknown";
  if (occasions.some((o) => o.imported) || (priorVisits ?? 0) > 0) {
    // The register itself says they came exactly once: a one-visit customer, not an old regular.
    return priorVisits === 1 ? "new" : "existing";
  }
  if (!history.warmupUntil) return "unknown";
  return occasions[0].date >= history.warmupUntil ? "new" : "unknown";
}

/** True when a window of the last `days` complete days lies wholly after the warm-up, so "new customer" means new in it. */
export function newIsMeaningful(history: Pick<SalonHistory, "warmupUntil"> | null | undefined, today: DateKey, days: number): boolean {
  if (!history?.warmupUntil) return false;
  return addDaysToDateKey(today, -days) >= history.warmupUntil;
}

/* ------------------------- What Accelio knows so far ------------------------- */

export interface Capability {
  key: "reminders" | "rhythm" | "weekly_compare" | "busy_hours" | "what_if" | "new_customers" | "trends" | "offers_proof";
  title: string;
  titleHi: string;
  ready: boolean;
  /** What it does now, or what it is waiting for. */
  detail: string;
  /** The day it should be ready, when that only depends on time. */
  readyOn: DateKey | null;
}

export interface Maturity {
  /** "Day 12 with Accelio". */
  day: number;
  /** 0-100: share of capabilities ready. */
  percent: number;
  capabilities: Capability[];
  /** One line for the top of the card. */
  headline: string;
  headlineHi: string;
  /** Everything is ready: the card can be hidden. */
  complete: boolean;
}

export interface MaturityInput {
  today: DateKey;
  history: SalonHistory;
  customersWithVisits: number;
  /** Customers with 2+ visits Accelio has seen itself. */
  repeatCustomers: number;
  /** New-customer return rate is measured. */
  firstReturnMeasured: boolean;
  /** The reminder effect is measured against the hold-back group. */
  upliftMeasured: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function shortDay(d: DateKey): string {
  const [, m, day] = d.split("-").map(Number);
  return `${day} ${MONTHS[m - 1]}`;
}

/** Plain list of what Accelio can already tell this salon, and when the rest unlocks. */
export function maturity(input: MaturityInput): Maturity {
  const { history, today } = input;
  const from = history.observedFrom;
  const days = history.observedDays;
  const on = (needDays: number): DateKey | null => (from && days < needDays ? addDaysToDateKey(from, needDays) : null);
  const wait = (needDays: number, what: string) =>
    !from ? `Starts with your first bills. ${what}` : `Ready on ${shortDay(addDaysToDateKey(from, needDays))}. ${what}`;

  const caps: Capability[] = [];
  caps.push({
    key: "reminders",
    title: "Who is due, and reminders",
    titleHi: "कौन आने वाला है, और रिमाइंडर",
    ready: input.customersWithVisits > 0,
    detail:
      input.customersWithVisits > 0
        ? history.importedCustomers > 0 && days < 30
          ? `Working now for ${input.customersWithVisits} customers, using the last-visit dates from your register and the usual gap for each service.`
          : `Working now for ${input.customersWithVisits} customers.`
        : "Starts with your first bill or your register import.",
    readyOn: null,
  });
  caps.push({
    key: "rhythm",
    title: "Each customer's own rhythm",
    titleHi: "हर customer का अपना समय",
    ready: input.repeatCustomers >= 20,
    detail:
      input.repeatCustomers >= 20
        ? `Learned from ${input.repeatCustomers} customers who have come 2+ times.`
        : `${input.repeatCustomers} of 20 customers seen twice so far. Until then Accelio uses the usual gap for each service.`,
    readyOn: null,
  });
  caps.push({
    key: "weekly_compare",
    title: "Why sales moved, weekly health",
    titleHi: "बिक्री क्यों बदली, हफ़्ते की सेहत",
    ready: days >= 35,
    detail: days >= 35 ? "Compares this week with your usual week." : wait(35, "Needs 5 full weeks of bills to know your usual week."),
    readyOn: on(35),
  });
  caps.push({
    key: "busy_hours",
    title: "Busy hours and your quiet day",
    titleHi: "व्यस्त घंटे और ख़ाली दिन",
    ready: days >= 28,
    detail: days >= 28 ? "Knows your busy and quiet days." : wait(28, "Needs 4 weeks to see each weekday a few times."),
    readyOn: on(28),
  });
  caps.push({
    key: "what_if",
    title: "Growth ideas and what-if",
    titleHi: "कमाई बढ़ाने के तरीक़े",
    ready: days >= 30,
    detail: days >= 30 ? "Sized from your own month of bills." : wait(30, "Needs a month of bills to size them in ₹."),
    readyOn: on(30),
  });
  caps.push({
    key: "new_customers",
    title: "New customers: how many come back",
    titleHi: "नए customers: कितने वापस आते हैं",
    ready: input.firstReturnMeasured,
    detail: input.firstReturnMeasured
      ? "Measured from customers whose first visit Accelio saw."
      : !from
        ? "Starts with your first bills."
        : `From about ${shortDay(addDaysToDateKey(from, WARMUP_DAYS + 75))}. In your first ${WARMUP_DAYS} days most first bills are old customers, so Accelio waits before calling anyone new.`,
    readyOn: !input.firstReturnMeasured && from ? addDaysToDateKey(from, WARMUP_DAYS + 75) : null,
  });
  caps.push({
    key: "trends",
    title: "Services growing or fading",
    titleHi: "कौन सी सर्विस बढ़ रही है, कौन सी घट रही है",
    ready: days >= 118,
    detail: days >= 118 ? "Compares the last 3 months with the time before." : wait(118, "Needs about 4 months to compare one stretch with the one before."),
    readyOn: on(118),
  });
  caps.push({
    key: "offers_proof",
    title: "Proof of what reminders earn",
    titleHi: "रिमाइंडर से कितनी कमाई, इसका सबूत",
    ready: input.upliftMeasured,
    detail: input.upliftMeasured
      ? "Measured in your salon against customers kept aside."
      : "Comes after about 20 reminded customers and 20 kept aside have had time to return. Until then ₹ figures use a careful starting estimate.",
    readyOn: null,
  });

  const ready = caps.filter((c) => c.ready).length;
  const percent = Math.round((ready / caps.length) * 100);
  const complete = ready === caps.length;
  // What unlocks next: the nearest date.
  const next = caps.filter((c) => !c.ready && c.readyOn).sort((a, b) => ((a.readyOn as DateKey) < (b.readyOn as DateKey) ? -1 : 1))[0] ?? null;
  const day = from ? days + 1 : 0;
  const headline = complete
    ? "Accelio knows your salon well."
    : !from
      ? history.importedCustomers > 0
        ? `Your register is in (${history.importedCustomers} customers). Accelio starts learning your sales with your first bill.`
        : "Accelio starts learning with your first bill."
      : `Day ${day} with Accelio: ${ready} of ${caps.length} ready.${next ? ` Next: ${next.title.charAt(0).toLowerCase()}${next.title.slice(1)} on ${shortDay(next.readyOn as DateKey)}.` : ""}`;
  const headlineHi = complete
    ? "Accelio आपके सैलून को अच्छी तरह जानता है।"
    : !from
      ? history.importedCustomers > 0
        ? `आपका रजिस्टर आ गया (${history.importedCustomers} customers)। पहले बिल से Accelio आपकी बिक्री सीखना शुरू करेगा।`
        : "Accelio आपके पहले बिल से सीखना शुरू करेगा।"
      : `Accelio के साथ दिन ${day}: ${caps.length} में से ${ready} तैयार।`;
  return { day, percent, capabilities: caps, headline, headlineHi, complete };
}
