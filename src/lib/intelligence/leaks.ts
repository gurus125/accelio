/**
 * Where customers are being lost.
 *
 * The staff scorecard says who keeps customers; service insights say which
 * first visit brings people back. This looks across all of it and ranks
 * the places where more customers than usual don't come back in their
 * usual time: after a visit with one staff member, after one service, on
 * the busiest days, after a first visit on a discount. Each is a fair
 * comparison (the same kind of customer, in the same months, with and
 * without that one thing), and it says whether the gap is too big to be
 * chance.
 *
 * What is judged: every visit old enough to judge. The question for each is
 * the same: did the customer come back within their own usual time after
 * it (their return window)? Every visit gets the same clock, however long
 * ago it was. (Judging each customer once, by their latest visit, looks
 * simpler but is unfair: the customers who stayed would be judged on recent
 * visits and those who left on old ones, so whoever was on leave last
 * month, or left the salon in spring, would seem to lose everyone.)
 * A regular with many visits is judged many times, once per visit: that is
 * the right count for "after how many of X's visits did the customer not
 * return". A new customer's first visit is judged on its own, whatever
 * came later: a first-timer not returning is normal far more often than a
 * regular not returning.
 *
 * Like is compared with like. A customer of 20 visits is far less likely to
 * leave than one of 2, and a salon's months differ (a festival month, a
 * slow one), so visits are compared only with other visits by customers at
 * the same stage (1 earlier visit, 2-3, 4-7, 8 or more) in the same two
 * months, and the gaps are combined (a Cochran-Mantel-Haenszel test). A
 * staff member is compared only with visits that have a staff member on
 * the bill, a service only with visits that name one. A service nearly
 * every visit includes can't be compared with "the rest" at all, and is
 * left out. Customers the owner marked as moved away are left out too.
 *
 * Many things are compared at once, and with enough comparisons something
 * always looks bad by luck. The bar for each one therefore rises with the
 * number of comparisons made: "clear" means about a 1 in 100 chance that
 * anything on the whole card is a fluke, "worth watching" about 1 in 10.
 *
 * It shows where, not why. Pure (no Supabase).
 */

import { addDaysToDateKey, daysBetweenDateKeys, type DateKey } from "@/lib/dates";
import type { Tenure } from "./history";
import { normalCdf } from "./models";
import { median } from "./stats";

export type LeakGroup = "regulars" | "first_visits";
export type LeakFactor = "staff" | "service" | "busy_day" | "discounted";

export interface LeakCustomer {
  id: string;
  /** Visit days Accelio saw itself (no register dates), oldest first. */
  occasions: { date: DateKey; staff: string[]; services: string[]; discounted?: boolean }[];
  /** Days after a visit by which they would normally be back. */
  windowDays: number;
  tenure: Tenure;
  /** Visits known from the register that Accelio holds no day for. */
  earlierVisits: number;
  /** ₹ a month they bring, or brought. */
  monthly: number;
  /** The owner said they moved away: their leaving says nothing about the salon. */
  movedAway?: boolean;
}

export interface Leak {
  key: string;
  group: LeakGroup;
  factor: LeakFactor;
  /** The staff member or service (empty for busy days and discounts). */
  value: string;
  /** Visits by regulars judged with this (or, for first visits, new customers), where there was a fair comparison. */
  n: number;
  /** After how many of them the customer did not come back in their usual time. */
  lost: number;
  /** Of those, how many have not been back at all since. */
  stillAway: number;
  rate: number;
  /** How many visits they were compared with. */
  restN: number;
  /** The share not followed by a return among similar visits without this. */
  usualRate: number;
  /** How many more than at the usual rate (a whole number). */
  excess: number;
  /** ₹ a month if the ones still away stay away. */
  monthly: number;
  /** clear: too big a gap to be chance. watch: could still be chance. */
  strength: "clear" | "watch";
  headline: string;
  headlineHi: string;
  detail: string;
  advice: string;
}

export interface LeakReport {
  /** False until enough visits can be judged. */
  enough: boolean;
  /** Visits by regulars judged, and new customers' first visits judged. */
  judged: { regulars: number; firstVisits: number };
  /** The usual share not followed by a return in time, in each group. */
  usual: { regulars: number | null; firstVisits: number | null };
  leaks: Leak[];
  /** One plain line: what was found, or why nothing can be said yet. */
  note: string;
  /** How many comparisons were made (the bar for each rises with this). */
  compared?: number;
}

export const LEAK_LOOKBACK_DAYS = 270;
/** Visits by regulars, or new customers, needed before anything is looked for. */
export const LEAK_MIN_REGULAR_VISITS = 120;
export const LEAK_MIN_FIRST_VISITS = 30;
const MIN_WITH: Record<LeakGroup, number> = { regulars: 30, first_visits: 12 };
const MIN_REST: Record<LeakGroup, number> = { regulars: 60, first_visits: 20 };
/** A gap smaller than this is not worth an owner's attention even if it is real. */
const MIN_GAP: Record<LeakGroup, number> = { regulars: 0.06, first_visits: 0.1 };
const MIN_EXCESS = 3;
/** A stage-and-month cell needs this many comparison visits, or the visits in it have nothing fair to be compared with. */
const MIN_CELL_REST = 5;
/** Chance that anything on the card is a fluke: about 1 in 100 for "clear", 1 in 10 for "worth watching". */
const FAMILY_CLEAR = 0.01;
const FAMILY_WATCH = 0.1;
const MAX_VALUES_PER_FACTOR = 6;
/** A value present in more than this share of a group's visits is "what everyone has": there is no fair rest to compare it with. */
const MAX_SHARE = 0.7;
/** Visits are compared within the same two months. */
const PERIOD_DAYS = 60;

interface Trial {
  group: LeakGroup;
  /** Stage (earlier visits) and period (which two months), as one key. */
  cell: string;
  lost: boolean;
  /** Lost, and no visit at all since. */
  away: boolean;
  monthly: number;
  hasStaff: boolean;
  hasService: boolean;
  values: Map<string, { factor: LeakFactor; value: string }>;
}

/** How established they were: 0 = first visit, then 1, 2-3, 4-7, 8+ earlier visits. */
function stageOf(before: number): number {
  return before <= 0 ? 0 : before === 1 ? 1 : before <= 3 ? 2 : before <= 7 ? 3 : 4;
}

interface Compared {
  /** With the value, in cells that have a fair comparison. */
  n: number;
  lost: number;
  away: number;
  awayMonthly: number;
  restN: number;
  /** Extra share lost with the value, combined across cells. */
  gap: number;
  /** One-sided chance of a gap this big if the value made no difference. */
  p: number;
}

/**
 * Lost-rate with a value against without it, cell by cell (same stage,
 * same months), combined: the Mantel-Haenszel risk difference for the size
 * of the gap and the Cochran-Mantel-Haenszel test (with a continuity
 * correction) for whether it could be chance. Cells where the value has
 * fewer than MIN_CELL_REST comparison visits are left out of everything:
 * those visits have nothing fair to be measured against.
 */
function compare(withV: Trial[], rest: Trial[]): Compared {
  const cells = new Map<string, { n1: number; a: number; away: number; awayMonthly: number; n2: number; b: number }>();
  const cell = (key: string) => {
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { n1: 0, a: 0, away: 0, awayMonthly: 0, n2: 0, b: 0 }));
    return c;
  };
  for (const t of withV) {
    const c = cell(t.cell);
    c.n1++;
    if (t.lost) c.a++;
    if (t.away) {
      c.away++;
      c.awayMonthly += t.monthly;
    }
  }
  for (const t of rest) {
    const c = cell(t.cell);
    c.n2++;
    if (t.lost) c.b++;
  }
  const out: Compared = { n: 0, lost: 0, away: 0, awayMonthly: 0, restN: 0, gap: 0, p: 1 };
  let expected = 0;
  let variance = 0;
  let num = 0;
  let den = 0;
  for (const c of cells.values()) {
    if (c.n1 === 0 || c.n2 < MIN_CELL_REST) continue;
    const total = c.n1 + c.n2;
    const lostAll = c.a + c.b;
    expected += (c.n1 * lostAll) / total;
    variance += (c.n1 * c.n2 * lostAll * (total - lostAll)) / (total * total * (total - 1));
    const w = (c.n1 * c.n2) / total;
    num += w * (c.a / c.n1 - c.b / c.n2);
    den += w;
    out.n += c.n1;
    out.lost += c.a;
    out.away += c.away;
    out.awayMonthly += c.awayMonthly;
    out.restN += c.n2;
  }
  if (den <= 0) return out;
  out.gap = num / den;
  if (variance > 0) out.p = 1 - normalCdf((out.lost - expected - 0.5) / Math.sqrt(variance));
  return out;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function findLeaks(input: { customers: LeakCustomer[]; today: DateKey; serviceLabel: (key: string) => string; lookbackDays?: number }): LeakReport {
  const { today } = input;
  const customers = input.customers.filter((c) => !c.movedAway);
  const since = addDaysToDateKey(today, -(input.lookbackDays ?? LEAK_LOOKBACK_DAYS));

  // Busy days: clearly above the salon's usual day.
  const visitsByDay = new Map<DateKey, number>();
  for (const c of customers) for (const o of c.occasions) if (o.date >= since && o.date < today) visitsByDay.set(o.date, (visitsByDay.get(o.date) ?? 0) + 1);
  const usualDay = median(Array.from(visitsByDay.values()));
  const busyCut = usualDay == null ? Infinity : Math.max(Math.ceil(usualDay * 1.4), usualDay + 3);

  const trials: Trial[] = [];
  for (const c of customers) {
    if (!(c.windowDays > 0)) continue;
    for (let i = 0; i < c.occasions.length; i++) {
      const visit = c.occasions[i];
      if (visit.date < since) continue;
      const age = daysBetweenDateKeys(visit.date, today);
      // The clock for this visit has not run out yet (nor for any later one).
      if (age <= c.windowDays) break;
      const before = i + c.earlierVisits + (c.tenure === "existing" && c.earlierVisits === 0 ? 1 : 0);
      // A first bill in the salon's first weeks may be an old regular or a new face: it can't be put in either group.
      const group: LeakGroup | null = before >= 1 ? "regulars" : c.tenure === "new" ? "first_visits" : null;
      if (!group) continue;
      const next = c.occasions[i + 1];
      const lost = !next || daysBetweenDateKeys(visit.date, next.date) > c.windowDays;
      const values: Trial["values"] = new Map();
      for (const s of visit.staff) if (s) values.set(`staff:${s}`, { factor: "staff", value: s });
      let named = false;
      for (const key of visit.services) {
        if (key === "general") continue;
        named = true;
        values.set(`service:${key}`, { factor: "service", value: input.serviceLabel(key) });
      }
      if ((visitsByDay.get(visit.date) ?? 0) >= busyCut) values.set("busy_day", { factor: "busy_day", value: "" });
      // Only for a first visit: a regular's discount may be a reward for loyalty or an offer sent because they were already slipping.
      if (visit.discounted && group === "first_visits") values.set("discounted", { factor: "discounted", value: "" });
      trials.push({
        group,
        cell: `${stageOf(before)}|${Math.floor(age / PERIOD_DAYS)}`,
        lost,
        away: lost && !next,
        monthly: c.monthly,
        hasStaff: visit.staff.some(Boolean),
        hasService: named,
        values,
      });
    }
  }

  const byGroup: Record<LeakGroup, Trial[]> = { regulars: trials.filter((t) => t.group === "regulars"), first_visits: trials.filter((t) => t.group === "first_visits") };
  const rateOf = (list: Trial[]) => (list.length ? list.filter((t) => t.lost).length / list.length : null);
  const judged = { regulars: byGroup.regulars.length, firstVisits: byGroup.first_visits.length };
  const usual = { regulars: rateOf(byGroup.regulars), firstVisits: rateOf(byGroup.first_visits) };
  const enough = judged.regulars >= LEAK_MIN_REGULAR_VISITS || judged.firstVisits >= LEAK_MIN_FIRST_VISITS;
  if (!enough) {
    return {
      enough,
      judged,
      usual,
      leaks: [],
      note: `Accelio can judge ${judged.regulars} visits by regulars and ${judged.firstVisits} new customers so far. From ${LEAK_MIN_REGULAR_VISITS} visits (or ${LEAK_MIN_FIRST_VISITS} new customers) it starts looking for where they are lost.`,
    };
  }

  // Every comparison that can be made, with its chance of being a fluke.
  const candidates: { group: LeakGroup; key: string; factor: LeakFactor; value: string; c: Compared }[] = [];
  for (const group of ["regulars", "first_visits"] as const) {
    const all = byGroup[group];
    if (all.length < MIN_WITH[group] + MIN_REST[group]) continue;
    // Count each value, then test the most common ones per factor.
    const counts = new Map<string, { factor: LeakFactor; value: string; n: number }>();
    for (const t of all) {
      for (const [key, v] of t.values) {
        const e = counts.get(key) ?? { ...v, n: 0 };
        e.n++;
        counts.set(key, e);
      }
    }
    const perFactor = new Map<LeakFactor, [string, { factor: LeakFactor; value: string; n: number }][]>();
    for (const entry of counts) {
      const arr = perFactor.get(entry[1].factor) ?? [];
      arr.push(entry);
      perFactor.set(entry[1].factor, arr);
    }
    for (const [factor, arr] of perFactor) {
      // A staff member is compared with visits that have a staff member on the bill; a service with visits that name one.
      const eligible = factor === "staff" ? all.filter((t) => t.hasStaff) : factor === "service" ? all.filter((t) => t.hasService) : all;
      for (const [key, e] of arr.sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_VALUES_PER_FACTOR)) {
        const withV = eligible.filter((t) => t.values.has(key));
        const rest = eligible.filter((t) => !t.values.has(key));
        // What nearly every visit includes (the staple service) has no fair "rest".
        if (withV.length / eligible.length > MAX_SHARE) continue;
        const c = compare(withV, rest);
        if (c.n < MIN_WITH[group] || c.restN < MIN_REST[group]) continue;
        candidates.push({ group, key, factor: e.factor, value: e.value, c });
      }
    }
  }

  const leaks: Leak[] = [];
  for (const { group, key, factor, value, c } of candidates) {
    const excess = Math.round(c.gap * c.n);
    if (c.gap < MIN_GAP[group] || excess < MIN_EXCESS || c.lost === 0) continue;
    // The more comparisons were made, the less a single unlucky one means.
    const fluke = Math.min(1, c.p * candidates.length);
    if (fluke > FAMILY_WATCH) continue;
    const strength: Leak["strength"] = fluke <= FAMILY_CLEAR ? "clear" : "watch";
    const rate = c.lost / c.n;
    const usualRate = Math.max(0, Math.min(1, rate - c.gap));
    // ₹ only for those who have not been back at all: the rest came, only late.
    const monthly = Math.round((excess * (c.awayMonthly / c.lost)) / 10) * 10;
    leaks.push({
      key: `${group}:${key}`,
      group,
      factor,
      value,
      n: c.n,
      lost: c.lost,
      stillAway: c.away,
      rate,
      restN: c.restN,
      usualRate,
      excess,
      monthly,
      strength,
      ...wording(group, factor, value, { n: c.n, lost: c.lost, stillAway: c.away, rate, usualRate, excess, monthly, strength }),
    });
  }
  leaks.sort((a, b) => Number(b.strength === "clear") - Number(a.strength === "clear") || b.monthly - a.monthly || b.excess - a.excess || (a.key < b.key ? -1 : 1));
  const top = leaks.slice(0, 4);
  return {
    enough,
    judged,
    usual,
    leaks: top,
    compared: candidates.length,
    note: top.length
      ? `${top.length} place${top.length === 1 ? "" : "s"} where more customers than usual are not coming back in time.`
      : "No place stands out: customers are not lost more after any one staff member, service or busy day than after the others.",
  };
}

function wording(
  group: LeakGroup,
  factor: LeakFactor,
  value: string,
  x: { n: number; lost: number; stillAway: number; rate: number; usualRate: number; excess: number; monthly: number; strength: Leak["strength"] }
): Pick<Leak, "headline" | "headlineHi" | "detail" | "advice"> {
  const sure = x.strength === "clear" ? "Too big a gap to be chance." : "It could still be chance: see if it holds next month before acting.";
  const since = x.stillAway === x.lost ? (x.lost === 1 ? "They have not been back since." : "None of them has been back since.") : `${x.stillAway} of the ${x.lost} have not been back since; the others came late.`;
  const money = x.monthly > 0 ? ` If they stay away, that is about ${inr(x.monthly)} a month.` : "";
  const tail = `That is about ${x.excess} more than usual. ${since}${money} ${sure}`;
  // Regulars are counted in visits (one regular has many); new customers in people (one first visit each).
  const regulars = (withText: string, restText: string) =>
    `After ${x.n} visits by regulars ${withText}, the customer did not come back in their usual time ${x.lost} time${x.lost === 1 ? "" : "s"} (${pct(x.rate)}). ${restText}, in the same months and for customers with a similar number of visits, it was ${pct(x.usualRate)}. ${tail}`;
  const firsts = (withText: string, restText: string) =>
    `${x.lost} of ${x.n} new customers ${withText} did not come back in the usual time (${pct(x.rate)}). ${restText}, in the same months, it was ${pct(x.usualRate)}. ${tail}`;
  switch (factor) {
    case "staff":
      return {
        headline: group === "regulars" ? `After a visit with ${value}, more regulars are late or lost` : `New customers first served by ${value} come back less`,
        headlineHi: group === "regulars" ? `${value} के पास आने के बाद ज़्यादा regulars देर से लौटे या नहीं लौटे` : `${value} के पास पहली बार आए नए customers कम लौटे`,
        detail: group === "regulars" ? regulars(`with ${value}`, "After visits with other staff") : firsts(`first served by ${value}`, "With other staff"),
        advice: `This shows where, not why. First check who ${value} serves (new staff often get the harder customers and services). Then watch a few of their visits, or ask two of these customers what happened.`,
      };
    case "service":
      return {
        headline: group === "regulars" ? `After ${value}, more regulars are late or lost` : `New customers who start with ${value} come back less`,
        headlineHi: group === "regulars" ? `${value} के बाद ज़्यादा regulars देर से लौटे या नहीं लौटे` : `${value} से शुरू करने वाले नए customers कम लौटे`,
        detail: group === "regulars" ? regulars(`that included ${value}`, "After visits for other services") : firsts(`whose first visit was ${value}`, "After other first services"),
        advice: `Look at the result, how long it takes and what you charge for ${value}. Ask two customers who had it. If you raised its price lately, that may be the reason.`,
      };
    case "busy_day":
      return {
        headline: group === "regulars" ? "After your busiest days, more regulars are late or lost" : "New customers who first come on your busiest days come back less",
        headlineHi: group === "regulars" ? "सबसे व्यस्त दिनों पर आए ज़्यादा regulars देर से लौटे या नहीं लौटे" : "सबसे व्यस्त दिनों पर पहली बार आए नए customers कम लौटे",
        detail: group === "regulars" ? regulars("on one of your busiest days", "After visits on normal days") : firsts("who first came on one of your busiest days", "On normal days"),
        advice: "Long waits and rushed work lose customers. Try an extra hand on those days, or move some regulars to a quieter day with a slow-day offer.",
      };
    default:
      return {
        headline: "New customers who first came on a discount come back less",
        headlineHi: "छूट पर पहली बार आए नए customers कम लौटे",
        detail: firsts("who first came on a discounted bill", "On full-price first bills"),
        advice: "A discount brings some people who only come for the offer. Keep first-visit discounts small, and put the effort into their second visit instead.",
      };
  }
}
