/**
 * Accuracy test (backtest): pretend it's `horizonDays` ago, predict who
 * comes back and when, then compare with what really happened. Pure.
 *
 * Reports, in owner words:
 *  - date accuracy: of the customers who came back, how many came within
 *    ±5 days of the predicted date;
 *  - range coverage: how often the real date fell inside the predicted range
 *    (it's built to hold 80% of returns);
 *  - calibration: when the engine said "60% chance", did about 60% come?
 *  - ranking: are the people it rated likelier to return really the ones who did?
 */

import { addDaysToDateKey, businessDateKeyFast as businessDateKey, daysBetweenDateKeys, type DateKey } from "@/lib/dates";
import { analyzeBusiness } from "./business";
import { returnWithin } from "./models";
import { visitsKnown, type CustomerInsight, type IntelContext, type IntelCustomer, type IntelVisit } from "./engine";

export interface CalibrationBucket {
  /** e.g. "40–60%" */
  label: string;
  low: number;
  high: number;
  customers: number;
  /** Average predicted chance in the bucket (0..1). */
  predicted: number;
  /** Share who really came back (0..1). */
  actual: number;
}

export interface BacktestReport {
  cutoff: DateKey;
  horizonDays: number;
  /** Customers with history before the cutoff who were scored. */
  customersScored: number;
  /** Of those, how many came back within the horizon. */
  returned: number;
  /** Of returners: share whose real date was within ±toleranceDays of the predicted date. */
  dateHitRate: number | null;
  toleranceDays: number;
  /** Median |real − predicted| in days, for returners. */
  medianErrorDays: number | null;
  /** Share of returners whose real date fell in the predicted low–high range. */
  rangeCoverage: number | null;
  /** Brier score of P(return within horizon): 0 is perfect, 0.25 is a coin flip. */
  brier: number | null;
  /** Chance a random returner was rated likelier than a random non-returner (0.5 = no skill). */
  auc: number | null;
  calibration: CalibrationBucket[];
  /** Real return rate per status the engine gave at the cutoff. */
  byStatus: { status: string; customers: number; returned: number }[];
  /** Enough data to trust the numbers. */
  enoughData: boolean;
  /** ±tolerance hit rate of the plain cycle window, before season / salary / weekday adjustments. */
  baseHitRate?: number | null;
}

export const MIN_CUSTOMERS_FOR_BACKTEST = 30;

export interface BacktestInput {
  customers: IntelCustomer[];
  visits: IntelVisit[];
  ctx: IntelContext;
  horizonDays?: number;
  toleranceDays?: number;
}

/** Predicted next date and range for a customer, from their focus service (else overall rhythm). */
export function predictedWindow(insight: CustomerInsight): { date: DateKey; low: DateKey; high: DateKey } | null {
  if (insight.nextVisit) return { date: insight.nextVisit.likely, low: insight.nextVisit.from, high: insight.nextVisit.to };
  return baseWindow(insight);
}

/** The plain cycle window, before season / salary-week / weekday adjustments. */
export function baseWindow(insight: CustomerInsight): { date: DateKey; low: DateKey; high: DateKey } | null {
  const anchor = insight.focus?.cycle ? insight.focus : null;
  const cycle = anchor?.cycle ?? insight.cycle;
  const last = anchor?.lastDate ?? insight.lastDate;
  if (!cycle || !last) return null;
  return {
    date: addDaysToDateKey(last, Math.round(cycle.days)),
    low: addDaysToDateKey(last, Math.round(cycle.low)),
    high: addDaysToDateKey(last, Math.round(cycle.high)),
  };
}

function aucOf(scores: { p: number; y: boolean }[]): number | null {
  const pos = scores.filter((s) => s.y).map((s) => s.p);
  const neg = scores.filter((s) => !s.y).map((s) => s.p);
  if (!pos.length || !neg.length) return null;
  // Rank-sum (Mann–Whitney) with ties counted half.
  const all = scores.map((s) => s.p).sort((a, b) => a - b);
  const rankOf = new Map<number, number>();
  let i = 0;
  while (i < all.length) {
    let j = i;
    while (j + 1 < all.length && all[j + 1] === all[i]) j++;
    rankOf.set(all[i], (i + j) / 2 + 1);
    i = j + 1;
  }
  const rankSum = pos.reduce((a, p) => a + (rankOf.get(p) as number), 0);
  return (rankSum - (pos.length * (pos.length + 1)) / 2) / (pos.length * neg.length);
}

export function runBacktest({ customers, visits, ctx, horizonDays = 60, toleranceDays = 5 }: BacktestInput): BacktestReport {
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const cutoff = addDaysToDateKey(today, -horizonDays);
  const train: IntelVisit[] = [];
  const firstAfter = new Map<string, DateKey>();
  for (const v of visits) {
    const t = new Date(v.at);
    if (!Number.isFinite(t.getTime())) continue;
    const d = businessDateKey(t, ctx.timeZone);
    if (d < cutoff) train.push(v);
    else if (d <= today) {
      const prev = firstAfter.get(v.customerId);
      if (!prev || d < prev) firstAfter.set(v.customerId, d);
    }
  }

  // "Now" for the model = the start of the cutoff day, so it can't see anything after.
  const cutoffNow = new Date(ctx.now.getTime() - horizonDays * 86400000);
  // Always test the adjusted ranges, so the result can switch them back on.
  const past = analyzeBusiness({ customers, visits: train, ctx: { ...ctx, now: cutoffNow, adjustRanges: true } });

  const scored: { p: number; y: boolean }[] = [];
  const errors: number[] = [];
  let hits = 0;
  let baseHits = 0;
  let baseCount = 0;
  let inRange = 0;
  let brierSum = 0;
  const byStatus = new Map<string, { customers: number; returned: number }>();
  for (const insight of past.customers) {
    if (insight.occasions === 0 || !insight.cycle || insight.daysSince == null) continue;
    const real = firstAfter.get(insight.customer.id) ?? null;
    const p = returnWithin(insight.daysSince, horizonDays, insight.cycle, visitsKnown(insight));
    const y = real !== null;
    scored.push({ p, y });
    brierSum += (p - (y ? 1 : 0)) ** 2;
    const s = byStatus.get(insight.status ?? "unknown") ?? { customers: 0, returned: 0 };
    s.customers++;
    if (y) s.returned++;
    byStatus.set(insight.status ?? "unknown", s);
    if (!y) continue;
    const base = baseWindow(insight);
    if (base) {
      baseCount++;
      const bp = base.date < cutoff ? cutoff : base.date;
      if (Math.abs(daysBetweenDateKeys(bp, real as DateKey)) <= toleranceDays) baseHits++;
    }
    const window = predictedWindow(insight);
    if (!window) continue;
    // If the predicted date had already passed at the cutoff, the best guess was "any day now".
    const predicted = window.date < cutoff ? cutoff : window.date;
    const err = Math.abs(daysBetweenDateKeys(predicted, real as DateKey));
    errors.push(err);
    if (err <= toleranceDays) hits++;
    if ((real as DateKey) >= window.low && (real as DateKey) <= window.high) inRange++;
    else if (window.high < cutoff && (real as DateKey) <= addDaysToDateKey(cutoff, toleranceDays)) inRange++;
  }

  const edges = [0, 0.2, 0.4, 0.6, 0.8, 1.0001];
  const calibration: CalibrationBucket[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const inBucket = scored.filter((s) => s.p >= edges[i] && s.p < edges[i + 1]);
    if (!inBucket.length) continue;
    calibration.push({
      label: `${Math.round(edges[i] * 100)}–${Math.min(100, Math.round(edges[i + 1] * 100))}%`,
      low: edges[i],
      high: Math.min(1, edges[i + 1]),
      customers: inBucket.length,
      predicted: inBucket.reduce((a, s) => a + s.p, 0) / inBucket.length,
      actual: inBucket.filter((s) => s.y).length / inBucket.length,
    });
  }

  const sortedErrors = [...errors].sort((a, b) => a - b);
  const returned = scored.filter((s) => s.y).length;
  return {
    cutoff,
    horizonDays,
    customersScored: scored.length,
    returned,
    dateHitRate: errors.length ? hits / errors.length : null,
    toleranceDays,
    medianErrorDays: sortedErrors.length ? sortedErrors[Math.floor(sortedErrors.length / 2)] : null,
    rangeCoverage: errors.length ? inRange / errors.length : null,
    brier: scored.length ? brierSum / scored.length : null,
    auc: aucOf(scored),
    calibration,
    byStatus: Array.from(byStatus.entries())
      .map(([status, v]) => ({ status, ...v }))
      .sort((a, b) => b.customers - a.customers),
    enoughData: scored.length >= MIN_CUSTOMERS_FOR_BACKTEST && returned >= 10,
    baseHitRate: baseCount ? baseHits / baseCount : null,
  };
}

/** Keep season / salary-week / weekday adjustments unless the test shows the plain range does better. */
export function shouldAdjustRanges(r: Pick<BacktestReport, "enoughData" | "dateHitRate" | "baseHitRate"> | null | undefined): boolean {
  if (!r || !r.enoughData || r.dateHitRate == null || r.baseHitRate == null) return true;
  return r.dateHitRate + 0.01 >= r.baseHitRate;
}

/** One plain sentence for the owner. */
export function describeBacktest(r: BacktestReport): string {
  if (!r.enoughData || r.dateHitRate == null) {
    return "Not enough history yet to test Accelio's predictions for your salon. Keep billing: the test runs every night.";
  }
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return `Tested on your last ${r.horizonDays} days: ${pct(r.dateHitRate)} of customers who came back came within ±${r.toleranceDays} days of the date Accelio predicted (${r.returned} of ${r.customersScored} customers came back).`;
}
