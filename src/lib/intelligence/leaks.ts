/**
 * Where customers are being lost.
 *
 * The staff scorecard says who keeps customers; service insights say which
 * first visit brings people back. This looks across all of it and ranks
 * the places where more customers than usual never return: after a visit
 * with one staff member, after one service, on the busiest days, after a
 * discounted visit. Each is a fair comparison (the same kind of customer,
 * with and without that one thing), in customers and in ₹ a month, and it
 * says whether the gap is too big to be chance.
 *
 * How a customer is judged: by their latest visit that is old enough for a
 * no-show to be visible (older than their own return window). If they came
 * again after it, that visit "kept" them; if not, it "lost" them. One visit
 * per customer, so a loyal regular with 30 visits doesn't count 30 times.
 * Regulars and first visits are judged separately: a first-timer not
 * returning is normal far more often than a regular not returning.
 *
 * Like is compared with like. A customer of 20 visits is far less likely to
 * leave than one of 2, and loyal customers also buy the extras, so a plain
 * comparison would blame the staple service (or whoever serves the newer
 * customers). Customers are therefore matched by how many visits they had
 * before: each is compared with others at the same stage (1 earlier visit,
 * 2-3, 4-7, 8 or more), and the gaps are combined (Mantel-Haenszel). A
 * service nearly every visit includes can't be compared with "the rest" at
 * all, and is left out.
 *
 * It shows where, not why. Pure (no Supabase).
 */

import { addDaysToDateKey, daysBetweenDateKeys, type DateKey } from "@/lib/dates";
import type { Tenure } from "./history";
import { median, proportionGap } from "./stats";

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
}

export interface Leak {
  key: string;
  group: LeakGroup;
  factor: LeakFactor;
  /** The staff member or service (empty for busy days and discounts). */
  value: string;
  /** Customers judged with this, and how many never came back. */
  n: number;
  lost: number;
  rate: number;
  /** How many others they were compared with. */
  restN: number;
  /** The share of similar customers (same number of earlier visits) who didn't come back without this. */
  usualRate: number;
  /** Customers lost beyond that usual rate. */
  excess: number;
  /** What those extra customers were worth, ₹ a month. */
  monthly: number;
  /** clear: too big a gap to be chance · watch: could still be chance. */
  strength: "clear" | "watch";
  headline: string;
  headlineHi: string;
  detail: string;
  advice: string;
}

export interface LeakReport {
  /** False until enough customers can be judged. */
  enough: boolean;
  /** Customers judged in each group, and the usual share that didn't come back. */
  judged: { regulars: number; firstVisits: number };
  usual: { regulars: number | null; firstVisits: number | null };
  leaks: Leak[];
  /** One plain line: what was found, or why nothing can be said yet. */
  note: string;
}

export const LEAK_LOOKBACK_DAYS = 270;
export const LEAK_MIN_REGULARS = 40;
export const LEAK_MIN_FIRST_VISITS = 30;
const MIN_WITH: Record<LeakGroup, number> = { regulars: 12, first_visits: 10 };
const MIN_REST = 20;
const MIN_GAP = 0.1;
const MIN_EXCESS = 3;
/** Standard errors from zero: about 1 in 100 by chance for "watch", 1 in 750 for "clear" (many things are compared at once). */
const Z_WATCH = 2.33;
const Z_CLEAR = 3.0;
const MAX_VALUES_PER_FACTOR = 6;

/** A value present in more than this share of a group's visits is "what everyone has": there is no fair rest to compare it with. */
const MAX_SHARE = 0.7;

interface Trial {
  group: LeakGroup;
  /** How established they were: 0 = first visit, then 1, 2-3, 4-7, 8+ earlier visits. */
  stage: number;
  lost: boolean;
  monthly: number;
  values: Map<string, { factor: LeakFactor; value: string }>;
}

const STAGES = 5;
function stageOf(before: number): number {
  return before <= 0 ? 0 : before === 1 ? 1 : before <= 3 ? 2 : before <= 7 ? 3 : 4;
}

/**
 * Lost-rate with a value against without it, among customers at the same
 * stage, combined across stages (Mantel-Haenszel risk difference). Returns
 * the combined gap, how many standard errors it is from zero, and how many
 * of the `with` customers would have been lost at the usual rate.
 */
function matchedGap(withV: Trial[], rest: Trial[]): { gap: number; z: number; expected: number; overlap: number } {
  let num = 0;
  let den = 0;
  let variance = 0;
  let expected = 0;
  const overall = rest.length ? rest.filter((t) => t.lost).length / rest.length : 0;
  for (let stage = 0; stage < STAGES; stage++) {
    const a = withV.filter((t) => t.stage === stage);
    const b = rest.filter((t) => t.stage === stage);
    if (a.length === 0) continue;
    if (b.length === 0) {
      // Nobody to compare this stage with: assume the rest's overall rate (adds no evidence).
      expected += a.length * overall;
      continue;
    }
    const la = a.filter((t) => t.lost).length;
    const lb = b.filter((t) => t.lost).length;
    expected += a.length * (lb / b.length);
    const w = (a.length * b.length) / (a.length + b.length);
    // One extra "lost" and one extra "kept" in each cell, as in proportionGap.
    const pa = (la + 1) / (a.length + 2);
    const pb = (lb + 1) / (b.length + 2);
    num += w * (pa - pb);
    den += w;
    variance += w * w * ((pa * (1 - pa)) / (a.length + 2) + (pb * (1 - pb)) / (b.length + 2));
  }
  if (den <= 0) return { gap: 0, z: 0, expected, overlap: 0 };
  const gap = num / den;
  const se = Math.sqrt(variance) / den;
  return { gap, z: se > 0 ? gap / se : 0, expected, overlap: den };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function findLeaks(input: { customers: LeakCustomer[]; today: DateKey; serviceLabel: (key: string) => string; lookbackDays?: number }): LeakReport {
  const { customers, today } = input;
  const since = addDaysToDateKey(today, -(input.lookbackDays ?? LEAK_LOOKBACK_DAYS));

  // Busy days: clearly above the salon's usual day.
  const visitsByDay = new Map<DateKey, number>();
  for (const c of customers) for (const o of c.occasions) if (o.date >= since && o.date < today) visitsByDay.set(o.date, (visitsByDay.get(o.date) ?? 0) + 1);
  const usualDay = median(Array.from(visitsByDay.values()));
  const busyCut = usualDay == null ? Infinity : Math.max(Math.ceil(usualDay * 1.4), usualDay + 3);

  const trials: Trial[] = [];
  for (const c of customers) {
    if (!(c.windowDays > 0) || c.occasions.length === 0) continue;
    // Their latest visit old enough for a no-show to be visible.
    let index = -1;
    for (let i = c.occasions.length - 1; i >= 0; i--) {
      if (daysBetweenDateKeys(c.occasions[i].date, today) > c.windowDays) {
        index = i;
        break;
      }
    }
    if (index < 0) continue;
    const visit = c.occasions[index];
    if (visit.date < since) continue;
    const before = index + c.earlierVisits + (c.tenure === "existing" && c.earlierVisits === 0 ? 1 : 0);
    // A first bill in the salon's first weeks may be an old regular or a new face: it can't be put in either group.
    const group: LeakGroup | null = before >= 1 ? "regulars" : c.tenure === "new" ? "first_visits" : null;
    if (!group) continue;
    const values: Trial["values"] = new Map();
    for (const s of visit.staff) values.set(`staff:${s}`, { factor: "staff", value: s });
    for (const key of visit.services) if (key !== "general") values.set(`service:${key}`, { factor: "service", value: input.serviceLabel(key) });
    if ((visitsByDay.get(visit.date) ?? 0) >= busyCut) values.set("busy_day", { factor: "busy_day", value: "" });
    if (visit.discounted) values.set("discounted", { factor: "discounted", value: "" });
    trials.push({ group, stage: stageOf(before), lost: index === c.occasions.length - 1, monthly: c.monthly, values });
  }

  const byGroup: Record<LeakGroup, Trial[]> = { regulars: trials.filter((t) => t.group === "regulars"), first_visits: trials.filter((t) => t.group === "first_visits") };
  const rateOf = (list: Trial[]) => (list.length ? list.filter((t) => t.lost).length / list.length : null);
  const judged = { regulars: byGroup.regulars.length, firstVisits: byGroup.first_visits.length };
  const usual = { regulars: rateOf(byGroup.regulars), firstVisits: rateOf(byGroup.first_visits) };
  const enough = judged.regulars >= LEAK_MIN_REGULARS || judged.firstVisits >= LEAK_MIN_FIRST_VISITS;
  if (!enough) {
    return {
      enough,
      judged,
      usual,
      leaks: [],
      note: `Accelio can judge ${judged.regulars} regulars and ${judged.firstVisits} new customers so far. From ${LEAK_MIN_REGULARS} regulars (or ${LEAK_MIN_FIRST_VISITS} new customers) it starts looking for where they are lost.`,
    };
  }

  const leaks: Leak[] = [];
  for (const group of ["regulars", "first_visits"] as const) {
    const list = byGroup[group];
    if (list.length < MIN_WITH[group] + MIN_REST) continue;
    // Count each value, then test the most common ones per factor.
    const counts = new Map<string, { factor: LeakFactor; value: string; n: number }>();
    for (const t of list) {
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
    for (const arr of perFactor.values()) {
      for (const [key, e] of arr.sort((a, b) => b[1].n - a[1].n).slice(0, MAX_VALUES_PER_FACTOR)) {
        const withV = list.filter((t) => t.values.has(key));
        const rest = list.filter((t) => !t.values.has(key));
        if (withV.length < MIN_WITH[group] || rest.length < MIN_REST) continue;
        // What nearly every visit includes (the staple service) has no fair "rest".
        if (withV.length / list.length > MAX_SHARE) continue;
        const lost = withV.filter((t) => t.lost).length;
        const rate = lost / withV.length;
        const m = matchedGap(withV, rest);
        const usualRate = m.expected / withV.length;
        const excess = lost - m.expected;
        // Enough customers at the same stage on both sides to compare at all.
        if (m.overlap < 5 || rate - usualRate < MIN_GAP || excess < MIN_EXCESS || m.z < Z_WATCH) continue;
        const lostMonthly = withV.filter((t) => t.lost).reduce((a, t) => a + t.monthly, 0);
        const monthly = Math.round(((lost > 0 ? lostMonthly / lost : 0) * excess) / 10) * 10;
        const strength: Leak["strength"] = m.z >= Z_CLEAR ? "clear" : "watch";
        leaks.push({
          key: `${group}:${key}`,
          group,
          factor: e.factor,
          value: e.value,
          n: withV.length,
          lost,
          rate,
          restN: rest.length,
          usualRate,
          excess: Math.round(excess * 10) / 10,
          monthly,
          strength,
          ...wording(group, e.factor, e.value, { n: withV.length, lost, rate, usualRate, excess, monthly, strength }),
        });
      }
    }
  }
  leaks.sort((a, b) => Number(b.strength === "clear") - Number(a.strength === "clear") || b.monthly - a.monthly || b.excess - a.excess);
  const top = leaks.slice(0, 4);
  return {
    enough,
    judged,
    usual,
    leaks: top,
    note: top.length
      ? `${top.length} place${top.length === 1 ? "" : "s"} where more customers than usual are not coming back.`
      : "No place stands out: customers are not lost more after any one staff member, service, busy day or discount than after the others.",
  };
}

function wording(
  group: LeakGroup,
  factor: LeakFactor,
  value: string,
  x: { n: number; lost: number; rate: number; usualRate: number; excess: number; monthly: number; strength: Leak["strength"] }
): Pick<Leak, "headline" | "headlineHi" | "detail" | "advice"> {
  const who = group === "regulars" ? "regulars" : "new customers";
  const whoHi = group === "regulars" ? "regulars" : "नए customers";
  const sure = x.strength === "clear" ? "Too big a gap to be chance." : "It could still be chance: see if it holds next month before acting.";
  const money = x.monthly > 0 ? ` That is about ${Math.round(x.excess)} more than usual, worth about ${inr(x.monthly)} a month.` : ` That is about ${Math.round(x.excess)} more than usual.`;
  const compare = (withText: string, restText: string) =>
    `${x.lost} of ${x.n} ${who} ${withText} never came back (${pct(x.rate)}). ${restText}, for customers with a similar number of visits, the usual is ${pct(x.usualRate)}.${money} ${sure}`;
  switch (factor) {
    case "staff":
      return {
        headline: group === "regulars" ? `After a visit with ${value}, more regulars don't come back` : `New customers first served by ${value} come back less`,
        headlineHi: group === "regulars" ? `${value} के पास आने के बाद ज़्यादा regulars नहीं लौटे` : `${value} के पास पहली बार आए नए customers कम लौटे`,
        detail: compare(group === "regulars" ? `last seen by ${value}` : `first seen by ${value}`, "With other staff"),
        advice: `This shows where, not why. First check who ${value} serves (new staff often get the harder customers and services). Then watch a few of their visits, or ask two of these customers what happened.`,
      };
    case "service":
      return {
        headline: group === "regulars" ? `After ${value}, more regulars don't come back` : `New customers who start with ${value} come back less`,
        headlineHi: group === "regulars" ? `${value} के बाद ज़्यादा regulars नहीं लौटे` : `${value} से शुरू करने वाले नए customers कम लौटे`,
        detail: compare(group === "regulars" ? `whose visit included ${value}` : `whose first visit was ${value}`, "After other services"),
        advice: `Look at the result, how long it takes and what you charge for ${value}. Ask two customers who had it. If you raised its price lately, that may be the reason.`,
      };
    case "busy_day":
      return {
        headline: group === "regulars" ? "On your busiest days, more regulars don't come back" : "New customers who first come on your busiest days come back less",
        headlineHi: group === "regulars" ? "सबसे व्यस्त दिनों पर आए ज़्यादा regulars नहीं लौटे" : `सबसे व्यस्त दिनों पर पहली बार आए ${whoHi} कम लौटे`,
        detail: compare("who came on one of your busiest days", "On normal days"),
        advice: "Long waits and rushed work lose customers. Try an extra hand on those days, or move some regulars to a quieter day with a slow-day offer.",
      };
    default:
      return {
        headline: group === "regulars" ? "Regulars who came on a discount come back less" : "New customers who first came on a discount come back less",
        headlineHi: group === "regulars" ? "छूट पर आए regulars कम लौटे" : "छूट पर पहली बार आए नए customers कम लौटे",
        detail: compare("who came on a discounted bill", "On full-price bills"),
        advice: "A discount brings some people who only come for the offer. Keep discounts small and for the right customers (Smart offers leaves out people who would come anyway and those who only come for offers).",
      };
  }
}
