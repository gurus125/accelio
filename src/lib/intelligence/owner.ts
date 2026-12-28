/**
 * Business intelligence for the owner. Pure.
 *
 *  - daily series (sales, visits, new vs returning) for trends;
 *  - weekly health score and "what changed";
 *  - 7/30-day forecast of customers and ₹, with staff needed;
 *  - service insights: growing/fading, which bring people back, price changes;
 *  - unusual days: cash much lower than usual, discounts much higher.
 */

import { addDaysToDateKey, daysBetweenDateKeys, parseDateKey, type DateKey } from "@/lib/dates";
import { loyaltyPrior, returnCdf, stillWithUs as chanceStillWithUs, type Cycle } from "./models";
import { ticketOf, type CustomerInsight, type Occasion } from "./engine";
import type { SalonHistory, Tenure } from "./history";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const weekdayOf = (d: DateKey) => {
  const { year, month, day } = parseDateKey(d);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};
function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ------------------------------ Daily series ----------------------------- */

export interface DailyPoint {
  date: DateKey;
  sales: number;
  visits: number;
  /** Customers Accelio knows were new that day (0 on warm-up days, where it can't tell). */
  newCustomers: number;
  /**
   * The salon's first weeks on Accelio: a first bill that day may be an old
   * customer, so "new customers" is not known. Anything comparing new
   * customers must leave these days out.
   */
  warmup?: boolean;
}

/**
 * The last `days` complete days (oldest first), from every customer's visit
 * days. With `known.history` the series starts where the salon's real data
 * starts: days from before it are not zero-sales days, they are days Accelio
 * never saw, and averaging over them makes every week look like growth.
 */
export function dailySeries(
  occasionsByCustomer: Map<string, Occasion[]>,
  today: DateKey,
  days = 120,
  known?: { history?: SalonHistory; tenures?: Map<string, Tenure> }
): DailyPoint[] {
  const history = known?.history;
  if (history && !history.observedFrom) return [];
  const back = addDaysToDateKey(today, -days);
  const start = history?.observedFrom && history.observedFrom > back ? history.observedFrom : back;
  const byDay = new Map<DateKey, DailyPoint>();
  for (let d = start; d < today; d = addDaysToDateKey(d, 1)) {
    const p: DailyPoint = { date: d, sales: 0, visits: 0, newCustomers: 0 };
    if (history?.warmupUntil && d < history.warmupUntil) p.warmup = true;
    byDay.set(d, p);
  }
  for (const [id, occs] of occasionsByCustomer) {
    const isNew = known?.tenures ? known.tenures.get(id) === "new" : true;
    occs.forEach((o, i) => {
      // A register date is a last visit, not a day's trade.
      if (o.imported) return;
      const p = byDay.get(o.date);
      if (!p) return;
      p.sales += o.amount;
      p.visits++;
      if (i === 0 && isNew && !p.warmup) p.newCustomers++;
    });
  }
  return Array.from(byDay.values());
}

/** True when "new customers" is known on every one of these days. */
export function newKnown(points: DailyPoint[]): boolean {
  return points.length > 0 && !points.some((p) => p.warmup);
}

/* ------------------------- Weekly health score --------------------------- */

export interface HealthPart {
  label: string;
  /** 0..100 */
  score: number;
  detail: string;
}

export interface WeeklyHealth {
  /** 0..100, null until there are 5 weeks of history. */
  score: number | null;
  /** "Good", "Okay", "Needs attention". */
  label: string;
  parts: HealthPart[];
  /** Biggest changes this week vs your usual, in plain words. */
  changes: string[];
}

function sum(points: DailyPoint[], f: (p: DailyPoint) => number) {
  return points.reduce((a, p) => a + f(p), 0);
}

/** score from a change: −30% → 20, 0 → 60, +30% → 100 */
function changeScore(change: number | null): number {
  if (change == null) return 60;
  return Math.max(0, Math.min(100, Math.round(60 + change * 133)));
}

export interface HealthInput {
  daily: DailyPoint[];
  retentionScore: number | null;
  monthlyAtRisk: number;
  /** Rough monthly sales, to judge ₹ at risk against. */
  serviceChanges?: string[];
}

export function weeklyHealth({ daily, retentionScore, monthlyAtRisk, serviceChanges = [] }: HealthInput): WeeklyHealth {
  const firstWithVisits = daily.findIndex((p) => p.visits > 0);
  const covered = firstWithVisits < 0 ? 0 : daily.length - firstWithVisits;
  if (daily.length < 35 || covered < 35) {
    return { score: null, label: "Not enough history yet", parts: [], changes: ["Accelio needs about 5 weeks of bills to compare this week with your usual."] };
  }
  const week = daily.slice(-7);
  const prior = daily.slice(-35, -7);
  const usual = (f: (p: DailyPoint) => number) => sum(prior, f) / 4;
  const pct = (a: number, b: number) => (b > 0 ? (a - b) / b : null);

  const salesNow = sum(week, (p) => p.sales);
  const salesUsual = usual((p) => p.sales);
  const visitsNow = sum(week, (p) => p.visits);
  const visitsUsual = usual((p) => p.visits);
  const newNow = sum(week, (p) => p.newCustomers);
  const newUsual = usual((p) => p.newCustomers);
  // In the salon's first weeks a first bill is usually an old customer: "new customers" isn't known yet.
  const newIsKnown = newKnown(week) && newKnown(prior);

  const monthlySales = salesUsual * 4.3;
  const riskShare = monthlySales > 0 ? monthlyAtRisk / monthlySales : 0;
  const parts: HealthPart[] = [
    { label: "Sales vs usual", score: changeScore(pct(salesNow, salesUsual)), detail: `${rupees(salesNow)} this week, usually ${rupees(salesUsual)}` },
    { label: "Visits vs usual", score: changeScore(pct(visitsNow, visitsUsual)), detail: `${visitsNow} visits, usually ${Math.round(visitsUsual)}` },
    newIsKnown
      ? { label: "New customers", score: changeScore(pct(newNow, newUsual)), detail: `${newNow} new, usually ${Math.round(newUsual)}` }
      : { label: "New customers", score: 60, detail: "Not counted yet: in your first weeks on Accelio most first bills are your old customers" },
    {
      label: "Regulars still coming",
      score: retentionScore == null ? 60 : Math.round(Math.max(0, Math.min(100, (retentionScore - 0.4) * 200))),
      detail: retentionScore == null ? "Not enough repeat customers yet" : `${Math.round(retentionScore * 100)}% of repeat customers are still yours`,
    },
    { label: "Money at risk", score: Math.round(Math.max(0, Math.min(100, 100 - riskShare * 250))), detail: `${rupees(monthlyAtRisk)} a month from overdue or slipping customers` },
  ];
  const weights = [0.3, 0.15, 0.15, 0.25, 0.15];
  const score = Math.round(parts.reduce((a, p, i) => a + p.score * weights[i], 0));

  // What changed: overall lines, then weekdays that dropped or rose.
  const changes: { text: string; size: number }[] = [];
  const add = (label: string, now: number, before: number, money = false, minAbs = 0) => {
    const c = pct(now, before);
    if (c == null || Math.abs(c) < 0.15 || Math.abs(now - before) < minAbs) return;
    changes.push({
      text: `${label} ${c > 0 ? "up" : "down"} ${Math.round(Math.abs(c) * 100)}% vs your usual (${money ? rupees(now) : Math.round(now)} vs ${money ? rupees(before) : Math.round(before)})`,
      size: Math.abs(c),
    });
  };
  add("Sales", salesNow, salesUsual, true, 500);
  add("Visits", visitsNow, visitsUsual, false, 3);
  if (newIsKnown) add("New customers", newNow, newUsual, false, 2);
  for (const p of week) {
    const wd = weekdayOf(p.date);
    const same = prior.filter((q) => weekdayOf(q.date) === wd).map((q) => q.sales);
    const usualDay = median(same);
    if (usualDay == null || usualDay < 500) continue;
    const c = (p.sales - usualDay) / usualDay;
    if (Math.abs(c) >= 0.3) changes.push({ text: `${WEEKDAYS[wd]} was ${c > 0 ? "busier" : "quieter"} than usual (${rupees(p.sales)} vs ${rupees(usualDay)})`, size: Math.abs(c) * 0.9 });
  }
  const lines = changes.sort((a, b) => b.size - a.size).map((c) => c.text);
  const all = [...lines, ...serviceChanges].slice(0, 6);
  return {
    score,
    label: score >= 70 ? "Good" : score >= 50 ? "Okay" : "Needs attention",
    parts,
    changes: all.length ? all : ["A steady week: nothing changed much from your usual."],
  };
}

/* -------------------------------- Forecast ------------------------------- */

export interface ForecastDay {
  date: DateKey;
  weekday: string;
  customers: number;
  sales: number;
  /** Staff to have in, from customers per staff on a normal day. Never more than the team. */
  staffNeeded: number | null;
  /** More customers than the whole team has handled even on its busy days: everyone in, and it will be a stretch. */
  full?: boolean;
}

export interface Forecast {
  days: ForecastDay[];
  next7: { customers: number; sales: number };
  next30: { customers: number; sales: number };
  /** Customers one staff member usually handles in a day (from your busy days). */
  perStaff: number | null;
  /** The most staff seen working on one day lately: "staff needed" never goes above it. */
  team?: number | null;
  /**
   * How it was worked out. rhythm: each customer's own chance of coming.
   * pattern: what the salon's days have looked like so far (its first
   * weeks, when Accelio hasn't met most regulars). blend: part of each.
   */
  basis?: "rhythm" | "pattern" | "blend";
}

/**
 * Expected customers and ₹ per day for the next `days` days: each known
 * customer's expected visits that day (their next visit and the ones after
 * it, from their rhythm and how likely they're still yours), plus the usual
 * number of new customers for that weekday, shaped by how busy each weekday
 * usually is.
 */
/**
 * Expected visits on each of the next `horizon` days for one rhythm: the
 * chance their next visit falls on that day, plus the visits after that
 * one (someone who comes every 10 days comes three times in a month, not
 * once). After each return they stay a customer with a high but not
 * certain chance.
 */
export function expectedVisits(daysSince: number, cycle: Pick<Cycle, "days" | "sigma">, alive: number, visits: number, horizon: number): number[] {
  const m = new Array(horizon).fill(0);
  const since = Math.max(0, daysSince);
  const base = 1 - returnCdf(since, cycle);
  if (base <= 1e-6 || !(alive > 0)) return m;
  // first[t]: chance the next visit is on day t. gap[k]: chance the visit after a visit comes k days later.
  const first = new Array(horizon).fill(0);
  const gap = new Array(horizon).fill(0);
  let prevFirst = 1 - base;
  // A "return" within the same day is not a separate visit: gaps start at one day (this only matters for very short rhythms).
  const sameDay = returnCdf(1, cycle);
  const scale = sameDay < 0.95 ? 1 / (1 - sameDay) : 1;
  let prevGap = sameDay;
  for (let t = 0; t < horizon; t++) {
    const f = returnCdf(since + t + 1, cycle);
    first[t] = (alive * (f - prevFirst)) / base;
    prevFirst = f;
    const g = returnCdf(t + 2, cycle);
    gap[t] = (g - prevGap) * scale; // a gap of t + 1 days
    prevGap = g;
  }
  const stays = Math.min(0.97, loyaltyPrior(visits + 1));
  for (let t = 0; t < horizon; t++) {
    let v = first[t];
    for (let s = 0; s < t; s++) if (m[s] > 0) v += stays * m[s] * gap[t - s - 1];
    m[t] = v;
  }
  return m;
}

/** A customer's services come on different days when their visit days add up to (nearly) the days each service was had. */
const SEPARATE_DAYS_SHARE = 0.8;

/**
 * Expected visits per day for one customer. Someone whose services come on
 * the same day (haircut and beard together) is one rhythm. Someone whose
 * services come on different days (a beard trim every 10 days, a haircut
 * every month) is several rhythms at once, and following only "their next
 * visit" would miss the others. A service counts as a rhythm of its own
 * only once they have had it twice.
 */
export function customerVisits(c: ForecastCustomer, horizon: number): number[] {
  const known = Math.max(c.occasions, c.knownVisits ?? 0);
  const one = () => expectedVisits(c.daysSince as number, c.cycle as Cycle, c.stillWithUs, known, horizon);
  const services = (c.services ?? []).filter((s) => s.cycle);
  if (services.length < 2) return one();
  const serviceDays = services.reduce((a, s) => a + s.occasions, 0);
  // 1 when no two services ever shared a day; 0.5 when two services always come together.
  const separate = serviceDays > 0 ? Math.min(1, c.occasions / serviceDays) : 0;
  const streams = services.filter((s) => s.occasions >= 2);
  if (separate < SEPARATE_DAYS_SHARE || streams.length < 2) return one();
  const out = new Array(horizon).fill(0);
  for (const s of streams) {
    const had = s.knownVisits ?? s.occasions;
    // A service they stopped having long ago is not coming back just because they still come for something else.
    const alive = Math.min(c.stillWithUs, chanceStillWithUs(s.daysSince, s.cycle as Cycle, had));
    const m = expectedVisits(s.daysSince, s.cycle as Cycle, alive, had, horizon);
    for (let t = 0; t < horizon; t++) out[t] += separate * m[t];
  }
  return out;
}

export type ForecastCustomer = Pick<CustomerInsight, "occasions" | "daysSince" | "cycle" | "stillWithUs" | "averageTicket" | "status" | "valueTicket"> &
  Partial<Pick<CustomerInsight, "services" | "knownVisits">>;

export function forecast(input: {
  customers: ForecastCustomer[];
  daily: DailyPoint[];
  today: DateKey;
  days?: number;
  /** Visits per staff-day on a normal day, if known. */
  perStaff?: number | null;
  /** The salon's team size, if known: no day asks for more staff than there are. */
  team?: number | null;
  /** What one person has handled on the salon's busier days: a day is only called a stretch beyond that. */
  perStaffBusy?: number | null;
  /**
   * From the forecast check: a factor near 1 that corrects a steady lean in
   * past forecasts (they ran low or high several weeks in a row).
   */
  correction?: number | null;
}): Forecast {
  const horizon = input.days ?? 30;
  const correction = input.correction != null && Number.isFinite(input.correction) && input.correction > 0 ? input.correction : 1;
  const expected = new Array(horizon).fill(0);
  const expectedSales = new Array(horizon).fill(0);
  for (const c of input.customers) {
    if (c.occasions === 0 || !c.cycle || c.daysSince == null || c.status === "lost") continue;
    const ticket = ticketOf(c);
    const visits = customerVisits(c, horizon);
    for (let d = 0; d < horizon; d++) {
      expected[d] += visits[d];
      expectedSales[d] += visits[d] * ticket;
    }
  }
  // New customers and weekday shape from the last 8 weeks.
  const recent = input.daily.slice(-56);
  const newByWd = new Array(7).fill(0);
  const newCountByWd = new Array(7).fill(0);
  const visitsByWd = new Array(7).fill(0);
  const salesByWd = new Array(7).fill(0);
  const countByWd = new Array(7).fill(0);
  const newTicket: number[] = [];
  for (const p of recent) {
    const wd = weekdayOf(p.date);
    // New customers are only known on days after the salon's first weeks.
    if (!p.warmup) {
      newByWd[wd] += p.newCustomers;
      newCountByWd[wd]++;
    }
    visitsByWd[wd] += p.visits;
    salesByWd[wd] += p.sales;
    countByWd[wd]++;
    if (p.visits > 0) newTicket.push(p.sales / p.visits);
  }
  const seenDays = countByWd.reduce((a, b) => a + b, 0);
  const avgVisits = visitsByWd.reduce((a, b) => a + b, 0) / Math.max(1, seenDays);
  const avgSales = salesByWd.reduce((a, b) => a + b, 0) / Math.max(1, seenDays);
  const knownNewDays = newCountByWd.reduce((a, b) => a + b, 0);
  const avgNew = knownNewDays ? newByWd.reduce((a, b) => a + b, 0) / knownNewDays : 0;
  const ticketNew = median(newTicket) ?? 0;
  // How far to trust "who is due" over "what your days usually look like".
  // In a salon's first weeks Accelio hasn't met most regulars yet, so the
  // customer-by-customer sum is short; the days it has seen are the honest
  // guide. It takes over as the customer base becomes known (about 45 days
  // after the warm-up). With no days seen at all (register only), the
  // customer sum is all there is.
  const settledDays = input.daily.filter((p) => !p.warmup).length;
  const rhythmWeight = input.daily.length === 0 ? 1 : Math.max(0, Math.min(1, settledDays / 45));
  const days: ForecastDay[] = [];
  for (let d = 0; d < horizon; d++) {
    const date = addDaysToDateKey(input.today, d);
    const wd = weekdayOf(date);
    const shape = avgVisits > 0 && countByWd[wd] ? visitsByWd[wd] / countByWd[wd] / avgVisits : 1;
    // Customers come back on busy days: shift the rhythm-based number toward the weekday pattern.
    const returning = expected[d] * (0.5 + 0.5 * shape);
    const fresh = newCountByWd[wd] >= 2 ? newByWd[wd] / newCountByWd[wd] : avgNew;
    const byRhythm = returning + fresh;
    const byRhythmSales = expectedSales[d] * (0.5 + 0.5 * shape) + fresh * ticketNew;
    // The usual number for this weekday (the plain daily average until each weekday has been seen twice).
    const byPattern = countByWd[wd] >= 2 ? visitsByWd[wd] / countByWd[wd] : avgVisits;
    const byPatternSales = countByWd[wd] >= 2 ? salesByWd[wd] / countByWd[wd] : avgSales;
    const customers = (rhythmWeight * byRhythm + (1 - rhythmWeight) * byPattern) * correction;
    const sales = (rhythmWeight * byRhythmSales + (1 - rhythmWeight) * byPatternSales) * correction;
    const wanted = input.perStaff && input.perStaff > 0 ? Math.max(1, Math.ceil(customers / input.perStaff)) : null;
    const team = input.team && input.team > 0 ? input.team : null;
    // A stretch only if it is more than the whole team has handled even on its busy days.
    const stretch = team != null && input.perStaffBusy != null && input.perStaffBusy > 0 && customers > team * input.perStaffBusy;
    days.push({
      date,
      weekday: WEEKDAYS[wd],
      customers: Math.round(customers * 10) / 10,
      sales: Math.round(sales),
      staffNeeded: wanted != null && team != null ? Math.min(wanted, team) : wanted,
      ...(stretch ? { full: true } : {}),
    });
  }
  const total = (n: number) => days.slice(0, n).reduce((a, d) => ({ customers: a.customers + d.customers, sales: a.sales + d.sales }), { customers: 0, sales: 0 });
  const r = (x: { customers: number; sales: number }) => ({ customers: Math.round(x.customers), sales: Math.round(x.sales) });
  const basis: Forecast["basis"] = rhythmWeight >= 0.999 ? "rhythm" : rhythmWeight <= 0.001 ? "pattern" : "blend";
  return { days, next7: r(total(Math.min(7, horizon))), next30: r(total(horizon)), perStaff: input.perStaff ?? null, team: input.team ?? null, basis };
}

/* ---------------------- Accelio checks its own forecast ------------------ */

/** The forecast kept each morning: customers and ₹ expected over the 7 days after that day, as the owner saw it. */
export interface StoredForecast {
  day: DateKey;
  customers: number;
  sales: number;
  /** The correction that was already in it (absent or 1 = none). */
  factor?: number;
}

export interface ForecastCheck {
  /** The day the forecast was made; it covers the 7 days after it. */
  day: DateKey;
  expectedCustomers: number;
  cameCustomers: number;
  expectedSales: number;
  actualSales: number;
  /** (came − expected) ÷ expected: +0.1 = 10% more came than forecast. */
  miss: number;
}

export interface ForecastTrack {
  /** Weekly checks, newest first, at most 8, never overlapping. */
  checks: ForecastCheck[];
  /** The usual size of the miss, as a share of the customers who came (median). Null until there are 2 checks. */
  typicalMiss: number | null;
  /** How much more (+) or fewer (−) came than the forecast the owner saw, in the usual week (median). Null until 3. */
  lean: number | null;
  /** The same for the forecast before any correction: what the correction is worked out from. Null until 3. */
  ownLean?: number | null;
  /** Applied to new forecasts: 1 unless past ones leaned the same way week after week. */
  correction: number;
  text: string | null;
}

export const FORECAST_CHECK_WEEKS = 8;
/** Forecasts smaller than this are too small to judge in percent. */
const MIN_FORECAST_TO_CHECK = 5;

/** What the forecast made today should be remembered as: the 7 days after today (complete days, whenever in the day it runs). */
export function forecastToKeep(f: Forecast, factor: number | null = 1): { customers: number; sales: number; factor: number } | null {
  const week = f.days.slice(1, 8);
  if (week.length < 7) return null;
  return {
    customers: Math.round(week.reduce((a, d) => a + d.customers, 0) * 10) / 10,
    sales: Math.round(week.reduce((a, d) => a + d.sales, 0)),
    factor: usableFactor(factor),
  };
}

function usableFactor(factor: number | null | undefined): number {
  return factor != null && Number.isFinite(factor) && factor > 0 ? Math.round(factor * 1000) / 1000 : 1;
}

/** A steady lean under 5% is left alone; from 15% the correction is in full. In between it grows, so it never switches on and off around one line. */
const LEAN_FROM = 0.05;
const LEAN_FULL = 0.15;

/** "ran 12% low", "was about half what came": how a forecast compared with what came, in the owner's words. */
function leanWords(forecastOverCame: number): { low: boolean; text: string } {
  const low = forecastOverCame < 1;
  if (forecastOverCame >= 1.75) return { low, text: forecastOverCame < 2.5 ? "was about double what came" : `was about ${Math.round(forecastOverCame)} times what came` };
  if (forecastOverCame <= 0.57) return { low, text: forecastOverCame > 0.4 ? "was about half what came" : "was less than half what came" };
  return { low, text: `ran ${Math.round(Math.abs(forecastOverCame - 1) * 100)}% ${low ? "low" : "high"}` };
}

/**
 * Compares past forecasts with what happened. One check a week (the
 * forecast made 8, 15, 22… days ago against the 7 days that followed), and
 * no day is counted twice.
 *
 * A week is only judged if the salon was open as usual and its bills are
 * in: a week the salon was closed, or days a salon on its own billing
 * software has not uploaded yet, say nothing about the forecast.
 *
 * Two things are measured. How close the forecast the owner saw was: that
 * is what the card shows. And how far the forecast leans before any
 * correction: if it leaned the same way for weeks, new forecasts are moved
 * part of the way back, half after 3 checks and more as the checks add up
 * (enough to fix a steady lean, not enough to chase one odd week; the usual
 * week decides, so one freak week does not).
 */
export function forecastTrack(stored: StoredForecast[], daily: DailyPoint[], today: DateKey): ForecastTrack {
  const byDay = new Map(daily.map((p) => [p.date, p]));
  const storedByDay = new Map(stored.map((f) => [f.day, f]));
  // Days after the last bill may simply not be in yet.
  let lastBilled: DateKey | null = null;
  for (const p of daily) if (p.visits > 0 && (!lastBilled || p.date > lastBilled)) lastBilled = p.date;
  // How many days a week the salon is usually shut (its weekly off): clearly more than that is a closure.
  const shutPerWeek: number[] = [];
  if (lastBilled) {
    for (let w = 0; w < 12; w++) {
      let shut = 0;
      let known = true;
      for (let d = 0; d < 7; d++) {
        const p = byDay.get(addDaysToDateKey(lastBilled, -(w * 7 + d)));
        if (!p) {
          known = false;
          break;
        }
        if (p.visits === 0) shut++;
      }
      if (known) shutPerWeek.push(shut);
    }
  }
  const usualShut = median(shutPerWeek) ?? 0;

  const checks: ForecastCheck[] = [];
  /** What each checked forecast was before its correction. */
  const own: number[] = [];
  let newest: DateKey | null = null;
  for (let w = 0; w < FORECAST_CHECK_WEEKS; w++) {
    const target = addDaysToDateKey(today, -(8 + 7 * w));
    // The morning run can be missed on a day: the day before or after will do.
    const f = storedByDay.get(target) ?? storedByDay.get(addDaysToDateKey(target, -1)) ?? (w > 0 ? storedByDay.get(addDaysToDateKey(target, 1)) : undefined);
    if (!f || !(f.customers >= MIN_FORECAST_TO_CHECK)) continue;
    // Its week must end before the week of the check after it begins.
    if (newest && f.day > addDaysToDateKey(newest, -7)) continue;
    const end = addDaysToDateKey(f.day, 7);
    if (!lastBilled || end > lastBilled) continue;
    let came = 0;
    let sales = 0;
    let shut = 0;
    let complete = true;
    for (let d = 1; d <= 7; d++) {
      const p = byDay.get(addDaysToDateKey(f.day, d));
      if (!p) {
        complete = false;
        break;
      }
      came += p.visits;
      sales += p.sales;
      if (p.visits === 0) shut++;
    }
    if (!complete || came === 0 || shut > usualShut + 1) continue;
    newest = f.day;
    checks.push({ day: f.day, expectedCustomers: Math.round(f.customers), cameCustomers: came, expectedSales: Math.round(f.sales), actualSales: Math.round(sales), miss: (came - f.customers) / f.customers });
    own.push(f.customers / usableFactor(f.factor));
  }
  if (checks.length < 2) return { checks, typicalMiss: null, lean: null, ownLean: null, correction: 1, text: checks.length ? "One forecast checked so far. Accelio shows how close it usually is after two." : null };
  const n = checks.length;
  // How far off the forecast usually was, as a share of the customers who came.
  const typicalMiss = median(checks.map((c) => Math.abs(c.expectedCustomers - c.cameCustomers) / c.cameCustomers)) as number;
  // The usual week decides the lean: one freak week does not move it.
  const lean = n >= 3 ? (median(checks.map((c) => c.cameCustomers / c.expectedCustomers)) as number) - 1 : null;
  const ownLean = n >= 3 ? (median(checks.map((c, i) => c.cameCustomers / own[i])) as number) - 1 : null;
  // A steady lean: 3+ checks and at least 3 in 4 of them on the same side.
  const sameSide = ownLean != null ? checks.filter((c, i) => Math.sign(c.cameCustomers - own[i]) === Math.sign(ownLean)).length / n : 0;
  const strength = ownLean != null && sameSide >= 0.75 ? Math.max(0, Math.min(1, (Math.abs(ownLean) - LEAN_FROM) / (LEAN_FULL - LEAN_FROM))) : 0;
  const raw = ownLean != null ? Math.max(0.8, Math.min(1.25, 1 + ownLean * (n / (n + 3)) * strength)) : 1;
  // Under 1% either way is not worth telling the owner about.
  const correction = Math.abs(raw - 1) < 0.01 ? 1 : Math.round(raw * 1000) / 1000;
  let text = `Checked against ${n} past weeks: the 7-day forecast was usually within ${Math.round(typicalMiss * 100)}% of the customers who came.`;
  if (correction !== 1) {
    const raised = correction > 1;
    // Did the forecasts the owner saw lean too, or is the correction already doing its work?
    const sawIt = lean != null && Math.abs(lean) >= 0.1 && Math.sign(lean) === Math.sign(ownLean as number);
    text += sawIt
      ? ` It ${leanWords(1 / (1 + (lean as number))).text}, so the forecast is now ${raised ? "raised" : "lowered"} a little.`
      : ` On its own the forecast ${leanWords(1 / (1 + (ownLean as number))).text.replace(/^ran/, "runs").replace(/^was/, "is")} for your salon, so Accelio ${raised ? "raises" : "lowers"} it to match.`;
  }
  return { checks, typicalMiss, lean, ownLean, correction, text };
}

/** Staffing is judged on the last 12 weeks: what the salon was a year ago says little about next week. */
export const STAFFING_LOOKBACK_DAYS = 84;

/**
 * Visits one staff member handles on a normal day: the median over days
 * with staff recorded. With `since`, only days from then on count, unless
 * there are too few of them.
 */
export function visitsPerStaffDay(staffDays: Map<DateKey, { staff: Set<string>; visits: number }>, since?: DateKey): number | null {
  const ratesFrom = (from?: DateKey) => {
    const rates: number[] = [];
    for (const [date, d] of staffDays) if ((!from || date >= from) && d.staff.size >= 1 && d.visits >= 3) rates.push(d.visits / d.staff.size);
    return rates;
  };
  let rates = ratesFrom(since);
  if (since && rates.length < 10) rates = ratesFrom();
  if (rates.length < 10) return null;
  const m = median(rates) as number;
  return Math.max(2, Math.round(m * 10) / 10);
}

/**
 * The salon's team: the most staff seen billing on at least three days
 * lately (one day with a helper is not a bigger team). Null until 10 days
 * have staff recorded.
 */
export function teamSize(staffDays: Map<DateKey, { staff: Set<string>; visits: number }>, since?: DateKey): number | null {
  const sizes: number[] = [];
  for (const [date, d] of staffDays) if ((!since || date >= since) && d.staff.size >= 1) sizes.push(d.staff.size);
  if (sizes.length < 10) return null;
  sizes.sort((a, b) => b - a);
  return sizes[2];
}

/**
 * What one staff member has handled on the salon's busier days: the level
 * only 1 day in 10 goes above. Used to say when a day is more than the team
 * has coped with before. Null until there are 10 days to go by.
 */
export function visitsPerStaffBusyDay(staffDays: Map<DateKey, { staff: Set<string>; visits: number }>, since?: DateKey): number | null {
  const ratesFrom = (from?: DateKey) => {
    const rates: number[] = [];
    for (const [date, d] of staffDays) if ((!from || date >= from) && d.staff.size >= 1 && d.visits >= 3) rates.push(d.visits / d.staff.size);
    return rates;
  };
  let rates = ratesFrom(since);
  if (since && rates.length < 10) rates = ratesFrom();
  if (rates.length < 10) return null;
  rates.sort((a, b) => a - b);
  return Math.round(rates[Math.min(rates.length - 1, Math.floor(rates.length * 0.9))] * 10) / 10;
}

/* ---------------------------- Service insights --------------------------- */

export interface ServiceTrend {
  key: string;
  label: string;
  last90: number;
  prior90: number;
  /** (last90 − prior90) / prior90 */
  change: number | null;
  /** too_early: the salon doesn't have two stretches of bills to compare yet. */
  trend: "growing" | "fading" | "steady" | "new" | "too_early";
  /** Of customers whose first visit included it (60+ days ago), share who ever came back. */
  bringsBack: number | null;
  firstTimers: number;
  /** A price change in the last 6 months and what happened after. */
  priceChange: { from: number; to: number; on: DateKey; visitsPerWeekBefore: number; visitsPerWeekAfter: number } | null;
}

export interface ServiceLine {
  key: string;
  label: string;
  customerId: string;
  date: DateKey;
  amount: number | null;
}

/** Days of bills needed before the last 90 days can be compared with the time before. */
export const TREND_MIN_PRIOR_DAYS = 28;

export function serviceTrends(
  lines: ServiceLine[],
  firstVisitKeys: Map<string, { date: DateKey; keys: string[]; returned: boolean }>,
  today: DateKey,
  history?: Pick<SalonHistory, "observedFrom">
): ServiceTrend[] {
  const since90 = addDaysToDateKey(today, -90);
  const back180 = addDaysToDateKey(today, -180);
  // The "before" stretch can't start earlier than the salon's real data: a service isn't new just because the salon is.
  const since180 = history?.observedFrom && history.observedFrom > back180 ? history.observedFrom : back180;
  const priorDays = since180 < since90 ? daysBetweenDateKeys(since180, since90) : 0;
  const comparable = !history || priorDays >= TREND_MIN_PRIOR_DAYS;
  const byKey = new Map<string, ServiceLine[]>();
  for (const l of lines) {
    if (l.key === "general") continue;
    const list = byKey.get(l.key) ?? [];
    list.push(l);
    byKey.set(l.key, list);
  }
  const out: ServiceTrend[] = [];
  for (const [key, list] of byKey) {
    const last90 = new Set(list.filter((l) => l.date >= since90 && l.date < today).map((l) => `${l.customerId}|${l.date}`)).size;
    const priorSeen = new Set(list.filter((l) => l.date >= since180 && l.date < since90).map((l) => `${l.customerId}|${l.date}`)).size;
    if (last90 + priorSeen < 10) continue;
    // A shorter "before" stretch is scaled up to 90 days so the two compare like for like.
    const prior90 = comparable && priorDays > 0 && priorDays < 90 ? Math.round((priorSeen * 90) / priorDays) : priorSeen;
    const change = comparable && prior90 > 0 ? (last90 - prior90) / prior90 : null;
    const trend: ServiceTrend["trend"] = !comparable ? "too_early" : prior90 === 0 ? "new" : change! >= 0.2 ? "growing" : change! <= -0.2 ? "fading" : "steady";

    let firstTimers = 0;
    let backs = 0;
    for (const f of firstVisitKeys.values()) {
      if (!f.keys.includes(key) || daysBetweenDateKeys(f.date, today) < 60) continue;
      firstTimers++;
      if (f.returned) backs++;
    }

    out.push({
      key,
      label: list[0].label,
      last90,
      prior90,
      change,
      trend,
      bringsBack: firstTimers >= 8 ? backs / firstTimers : null,
      firstTimers,
      priceChange: detectPriceChange(list, today),
    });
  }
  return out.sort((a, b) => b.last90 - a.last90);
}

/** A 10%+ change in the usual price between two 30-day windows in the last 180 days. */
export function detectPriceChange(lines: ServiceLine[], today: DateKey): ServiceTrend["priceChange"] {
  const windows: { start: DateKey; end: DateKey; prices: number[]; visits: number }[] = [];
  for (let i = 6; i >= 1; i--) {
    const start = addDaysToDateKey(today, -i * 30);
    const end = addDaysToDateKey(today, -(i - 1) * 30);
    const inWin = lines.filter((l) => l.date >= start && l.date < end);
    windows.push({ start, end, prices: inWin.map((l) => l.amount ?? 0).filter((a) => a > 0), visits: inWin.length });
  }
  for (let i = windows.length - 1; i >= 1; i--) {
    const a = windows[i - 1];
    const b = windows[i];
    if (a.prices.length < 8 || b.prices.length < 8) continue;
    const pa = median(a.prices) as number;
    const pb = median(b.prices) as number;
    if (pa > 0 && Math.abs(pb - pa) / pa >= 0.1) {
      const before = windows.slice(0, i).filter((w) => w.visits > 0);
      const after = windows.slice(i);
      const perWeek = (ws: typeof windows) => (ws.length ? ws.reduce((s, w) => s + w.visits, 0) / (ws.length * 30 / 7) : 0);
      return {
        from: Math.round(pa),
        to: Math.round(pb),
        on: b.start,
        visitsPerWeekBefore: Math.round(perWeek(before) * 10) / 10,
        visitsPerWeekAfter: Math.round(perWeek(after) * 10) / 10,
      };
    }
  }
  return null;
}

/** Plain lines for the weekly "what changed" from service trends. */
export function serviceChangeLines(trends: ServiceTrend[]): string[] {
  const lines: string[] = [];
  for (const t of trends) {
    if (t.change != null && Math.abs(t.change) >= 0.3 && t.last90 + t.prior90 >= 20) {
      lines.push(`${t.label} ${t.change > 0 ? "up" : "down"} ${Math.round(Math.abs(t.change) * 100)}% over the last 3 months`);
    }
  }
  return lines.slice(0, 2);
}

/* ------------------------------ Unusual days ----------------------------- */

export interface BillDay {
  date: DateKey;
  total: number;
  cash: number;
  discount: number;
  bills: number;
}

export interface UnusualAlert {
  date: DateKey;
  kind: "low_cash" | "high_discount" | "low_sales";
  text: string;
}

/**
 * Compares a day with the same weekday over the previous 8 weeks. Flags
 * cash far below usual while bills look normal, discounts far above usual,
 * and sales far below usual on a normal number of bills.
 */
export function unusualDay(days: BillDay[], date: DateKey): UnusualAlert[] {
  const day = days.find((d) => d.date === date);
  if (!day || day.bills === 0) return [];
  const wd = weekdayOf(date);
  const same = days.filter((d) => d.date < date && d.date >= addDaysToDateKey(date, -56) && weekdayOf(d.date) === wd && d.bills > 0);
  if (same.length < 4) return [];
  const usualCashShare = median(same.map((d) => (d.total > 0 ? d.cash / d.total : 0))) as number;
  const usualDiscountShare = median(same.map((d) => (d.total + d.discount > 0 ? d.discount / (d.total + d.discount) : 0))) as number;
  const usualBills = median(same.map((d) => d.bills)) as number;
  const usualTicket = median(same.map((d) => d.total / d.bills)) as number;
  const out: UnusualAlert[] = [];
  const cashShare = day.total > 0 ? day.cash / day.total : 0;
  if (usualCashShare >= 0.2 && cashShare <= usualCashShare * 0.5 && day.bills >= usualBills * 0.7) {
    out.push({ date, kind: "low_cash", text: `Cash was only ${Math.round(cashShare * 100)}% of sales (usually ${Math.round(usualCashShare * 100)}%) with a normal number of bills. Worth checking the cash drawer.` });
  }
  const discountShare = day.total + day.discount > 0 ? day.discount / (day.total + day.discount) : 0;
  if (day.discount >= 300 && discountShare >= Math.max(0.08, usualDiscountShare * 2)) {
    out.push({ date, kind: "high_discount", text: `Discounts were ${rupees(day.discount)} (${Math.round(discountShare * 100)}% of sales, usually ${Math.round(usualDiscountShare * 100)}%).` });
  }
  const ticket = day.total / day.bills;
  if (day.bills >= usualBills * 0.8 && usualTicket > 0 && ticket <= usualTicket * 0.6) {
    out.push({ date, kind: "low_sales", text: `Average bill was ${rupees(ticket)}, usually ${rupees(usualTicket)}, on a normal number of bills.` });
  }
  return out;
}
