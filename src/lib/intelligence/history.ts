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
 * nothing about whether they are new. Most regulars of a men's salon
 * (haircut every 4 weeks, beard every 10 days) have been in once by then.
 */
export const WARMUP_DAYS = 45;
/**
 * Parlours and unisex salons: a women's haircut or a colour comes round
 * every 6 weeks or more, so their regulars take longer to all show up.
 */
export const WARMUP_DAYS_LONG = 60;
/** A break in bills longer than this starts a new stretch (and a new warm-up). */
export const MAX_GAP_DAYS = 45;

export function warmupDaysFor(salonType: "salon" | "parlour" | "unisex" | null | undefined): number {
  return salonType === "salon" ? WARMUP_DAYS : WARMUP_DAYS_LONG;
}

export interface SalonHistory {
  /**
   * First day of the current unbroken stretch of real, day-by-day data
   * (bills, uploaded visits, check-ins). Day-by-day numbers start here: a
   * break of more than MAX_GAP_DAYS (a stray test bill months ago, or the
   * salon closed) is not a run of zero-sales days to average over. Null
   * until there is real data.
   */
  observedFrom: DateKey | null;
  /** Complete days in the current stretch: from observedFrom up to yesterday. */
  observedDays: number;
  /** End of the current stretch's warm-up: a first bill before this day may be an old customer. */
  warmupUntil: DateKey | null;
  /** Customers who came from the register import. */
  importedCustomers: number;
  /**
   * First day of every stretch of bills, oldest first. What Accelio learned
   * about customers in an earlier stretch is kept: someone first billed
   * after an earlier warm-up is still a customer it knows was new.
   */
  stretches?: DateKey[];
  /** Length of the warm-up used (45 days for a men's salon, 60 where services come round more slowly). */
  warmupDays?: number;
}

export const NO_HISTORY: SalonHistory = { observedFrom: null, observedDays: 0, warmupUntil: null, importedCustomers: 0 };

/** The part of a visit day this module needs. */
export interface HistoryOccasion {
  date: DateKey;
  /** The whole day came from the register import. */
  imported?: boolean;
  /** The register's last-visit date falls on this day (which may also have a real bill). */
  registered?: boolean;
}

/** Works out where the salon's real data starts, from every customer's visit days. */
export function salonHistory(occasionsByCustomer: Iterable<HistoryOccasion[]>, today: DateKey, warmupDays: number = WARMUP_DAYS): SalonHistory {
  const active = new Set<DateKey>();
  let importedCustomers = 0;
  for (const occs of occasionsByCustomer) {
    let imported = false;
    for (const o of occs) {
      if (o.imported) imported = true;
      else if (o.date <= today) active.add(o.date);
      if (o.registered) imported = true;
    }
    if (imported) importedCustomers++;
  }
  if (active.size === 0) return { ...NO_HISTORY, importedCustomers, warmupDays };
  // Stretches of activity: a new one starts after every long break.
  const days = Array.from(active).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const stretches: DateKey[] = [days[0]];
  for (let i = 1; i < days.length; i++) {
    if (daysBetweenDateKeys(days[i - 1], days[i]) > MAX_GAP_DAYS) stretches.push(days[i]);
  }
  const observedFrom = stretches[stretches.length - 1];
  return {
    observedFrom,
    observedDays: Math.max(0, daysBetweenDateKeys(observedFrom, today)),
    warmupUntil: addDaysToDateKey(observedFrom, warmupDays),
    importedCustomers,
    stretches,
    warmupDays,
  };
}

/**
 * existing: in the register from before Accelio (whatever it says about them).
 * new:      first billed outside every warm-up, so that bill really was their first visit.
 * unknown:  first billed in the weeks after bills started (or started again): may be either.
 *
 * "new" means Accelio saw the first visit. A register customer never is:
 * even one the register shows as a single visit was, by the time of the
 * import, someone who had not come back, and counting them would drag
 * every new-customer figure down.
 */
export type Tenure = "existing" | "new" | "unknown";

export function tenureOf(
  occasions: HistoryOccasion[],
  history: Pick<SalonHistory, "warmupUntil"> & Partial<Pick<SalonHistory, "observedFrom" | "stretches" | "warmupDays">>,
  priorVisits?: number | null
): Tenure {
  if (occasions.length === 0) return "unknown";
  if (occasions.some((o) => o.imported || o.registered) || (priorVisits ?? 0) > 0) return "existing";
  if (!history.warmupUntil) return "unknown";
  const first = occasions[0].date;
  const stretches = history.stretches;
  if (!stretches || stretches.length === 0) return first >= history.warmupUntil ? "new" : "unknown";
  const days = history.warmupDays ?? WARMUP_DAYS;
  // First billed in the warm-up after any start (the first one, or after a long break): can't tell.
  for (const start of stretches) {
    if (first >= start && first < addDaysToDateKey(start, days)) return "unknown";
  }
  return first < stretches[0] ? "unknown" : "new";
}

/** Every warm-up window of a salon's history, as [from, until): after its first bills, and after each long break. */
export function warmupWindows(history: Pick<SalonHistory, "observedFrom" | "warmupUntil" | "stretches" | "warmupDays"> | null | undefined): { from: DateKey; until: DateKey }[] {
  if (!history?.observedFrom || !history.warmupUntil) return [];
  if (!history.stretches || history.stretches.length === 0) return [{ from: history.observedFrom, until: history.warmupUntil }];
  const days = history.warmupDays ?? WARMUP_DAYS;
  return history.stretches.map((from) => ({ from, until: addDaysToDateKey(from, days) }));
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
  const warmupDays = history.warmupDays ?? (from && history.warmupUntil ? daysBetweenDateKeys(from, history.warmupUntil) : WARMUP_DAYS);
  // Bills stopped for a long while and started again: the day-by-day cards start over, what Accelio knows about customers doesn't.
  const restarted = (history.stretches?.length ?? 0) > 1;
  const firstBills = restarted ? "the first bills after your break" : "your first bills";
  const on = (needDays: number): DateKey | null => (from && days < needDays ? addDaysToDateKey(from, needDays) : null);
  const wait = (needDays: number, what: string) =>
    !from ? `Starts with your first bills. ${what}` : `Ready on ${shortDay(addDaysToDateKey(from, needDays))}. ${what}`;
  // New customers are measured, not just waited for: the date is a best guess and is dropped once it has passed.
  const newReadyOn = from ? addDaysToDateKey(from, warmupDays + 75) : null;
  const newDateAhead = newReadyOn != null && newReadyOn > today;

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
        : newDateAhead
          ? `From about ${shortDay(newReadyOn as DateKey)}. In the ${warmupDays} days after ${firstBills} most first bills are old customers, so Accelio waits before calling anyone new.`
          : "Needs a few more new customers who have had two months to come back (10 of them, 5 returning).",
    readyOn: !input.firstReturnMeasured && newDateAhead ? newReadyOn : null,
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
  const next = caps.filter((c) => !c.ready && c.readyOn && c.readyOn > today).sort((a, b) => ((a.readyOn as DateKey) < (b.readyOn as DateKey) ? -1 : 1))[0] ?? null;
  const day = from ? days + 1 : 0;
  const headline = complete
    ? "Accelio knows your salon well."
    : !from
      ? history.importedCustomers > 0
        ? `Your register is in (${history.importedCustomers} customers). Accelio starts learning your sales with your first bill.`
        : "Accelio starts learning with your first bill."
      : `${restarted ? `Day ${day} since your bills started again` : `Day ${day} with Accelio`}: ${ready} of ${caps.length} ready.${next ? ` Next: ${next.title.charAt(0).toLowerCase()}${next.title.slice(1)} on ${shortDay(next.readyOn as DateKey)}.` : ""}`;
  const headlineHi = complete
    ? "Accelio आपके सैलून को अच्छी तरह जानता है।"
    : !from
      ? history.importedCustomers > 0
        ? `आपका रजिस्टर आ गया (${history.importedCustomers} customers)। पहले बिल से Accelio आपकी बिक्री सीखना शुरू करेगा।`
        : "Accelio आपके पहले बिल से सीखना शुरू करेगा।"
      : `${restarted ? `बिल दोबारा शुरू हुए, दिन ${day}` : `Accelio के साथ दिन ${day}`}: ${caps.length} में से ${ready} तैयार।`;
  return { day, percent, capabilities: caps, headline, headlineHi, complete };
}
