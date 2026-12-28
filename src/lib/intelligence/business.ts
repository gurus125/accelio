/**
 * Accelio Intelligence: whole-salon analysis built on engine.ts.
 * Pure (no Supabase).
 */

import { addDaysToDateKey, businessDateKeyFast as businessDateKey, daysBetweenDateKeys, getZonedPartsFast as getZonedParts, parseDateKey, type DateKey } from "@/lib/dates";
import { getServiceKnowledge } from "./knowledge";
import {
  WEEKDAY_NAMES,
  analyzeCustomerWithOccasions,
  applyOverride,
  applySalonSignals,
  groupOccasions,
  labelForKey,
  learnSalonCycles,
  learnTickets,
  serviceKeyFor,
  ticketOf,
  type CustomerInsight,
  type IntelContext,
  type IntelCustomer,
  type IntelVisit,
  type LearnedCycle,
  type Occasion,
} from "./engine";
import { effectiveUplift, median, type ReturnStatus } from "./models";
import { computeSalonSignals, staffLoyalty, type SalonSignals, type StaffLoyalty } from "./signals";
import type { StoredLearning } from "./learning";
import { STAFFING_LOOKBACK_DAYS, dailySeries, forecast, serviceTrends, teamSize, visitsPerStaffBusyDay, visitsPerStaffDay, type DailyPoint, type Forecast, type ForecastTrack, type ServiceTrend, type ServiceLine } from "./owner";
import { maturity, salonHistory, warmupDaysFor, type Maturity, type SalonHistory, type Tenure } from "./history";
import { findLeaks, type LeakReport } from "./leaks";

export interface StaffInsight {
  staff: string;
  /** Sales in the last 90 days. */
  sales90: number;
  visits90: number;
  averageTicket: number | null;
  /** Customers whose latest visit with them is older than their normal return window. */
  eligible: number;
  /** Of those, how many came back in time after it. */
  returned: number;
  /** returned / eligible, when eligible >= MIN_STAFF_ELIGIBLE. */
  retention: number | null;
  regulars: number;
  /** Share of their visits (90 days) with 2+ services, once they have 20+ visits. */
  addOnRate: number | null;
}

export const MIN_STAFF_ELIGIBLE = 5;
export const MIN_STAFF_VISITS_FOR_ADDON = 20;

export interface WeekdayProfile {
  weekday: number;
  name: string;
  averageSales: number;
  averageVisits: number;
}

export interface Pulse {
  /** Yesterday: the last complete business day. */
  day: DateKey;
  daySales: number;
  dayVisits: number;
  /** Median sales on the same weekday over the 8 weeks before. */
  usualSales: number | null;
  changePct: number | null;
  /** The last 7 complete days. */
  last7Sales: number;
  /** Average 7-day sales over the 4 weeks before that. */
  usual7Sales: number | null;
  change7Pct: number | null;
  newCustomers30: number;
  returningCustomers30: number;
  /**
   * Customers billed for the first time in the last 30 days while the salon
   * was in its first weeks on Accelio: they may be old customers, so they
   * are counted here and not as new.
   */
  firstBills30?: number;
}

export interface ServicePair {
  from: string;
  fromLabel: string;
  to: string;
  toLabel: string;
  /** P(to | from) in this salon's visits. */
  share: number;
  together: number;
}

export interface BusinessInsight {
  customers: CustomerInsight[];
  /** Best people to remind today, highest expected ₹ first. */
  remindToday: CustomerInsight[];
  statusCounts: Record<ReturnStatus, number>;
  /** ₹ a month from customers who are overdue or slipping. */
  monthlyAtRisk: number;
  /** Expected extra ₹ if everyone in remindToday is reminded. */
  expectedGainToday: number;
  /** Share of customers with 2+ visits who are still with us (weighted by probability). */
  retentionScore: number | null;
  learnedCycles: LearnedCycle[];
  staff: StaffInsight[];
  weekdays: WeekdayProfile[];
  slowDays: WeekdayProfile[];
  pulse: Pulse;
  pairs: ServicePair[];
  upliftUsed: number;
  upliftMeasured: boolean;
  /** Salon-wide numbers behind the smarter signals. */
  salon: SalonSignals;
  /** Staff whose regulars almost always see them (at risk when they're away or gone). */
  staffLoyalty: StaffLoyalty[];
  /** What Accelio learned from past sends (filled by the loader). */
  learning?: StoredLearning | null;
  /** Last 120 complete days: sales, visits, new customers. */
  daily: DailyPoint[];
  /** Per service: growing/fading, brings people back, price changes. */
  serviceTrends: ServiceTrend[];
  /** Visits one staff member handles on a normal day (last 12 weeks). */
  perStaff: number | null;
  /** The most staff seen billing on at least three days in the last 12 weeks. */
  team?: number | null;
  /** What one staff member has handled on the salon's busier days (the level 1 day in 10 goes above). */
  perStaffBusy?: number | null;
  /** Where more customers than usual never come back (by staff, service, busy days, discounts). */
  leaks?: LeakReport | null;
  /** Past 7-day forecasts against what happened (filled by the loader, which reads the stored forecasts). */
  forecastTrack?: ForecastTrack | null;
}

/** The forecast for a salon's screens: the engine's forecast, corrected by how past ones turned out. */
export function insightForecast(insight: Pick<BusinessInsight, "customers" | "daily" | "perStaff" | "forecastTrack"> & Pick<Partial<BusinessInsight>, "team" | "perStaffBusy">, today: DateKey, days?: number): Forecast {
  return forecast({
    customers: insight.customers,
    daily: insight.daily ?? [],
    today,
    days,
    perStaff: insight.perStaff,
    team: insight.team ?? null,
    perStaffBusy: insight.perStaffBusy ?? null,
    correction: insight.forecastTrack?.correction ?? 1,
  });
}

/* ---------------------------------------------------------------------- */

function emptyStatusCounts(): Record<ReturnStatus, number> {
  return { early: 0, due_soon: 0, due: 0, overdue: 0, slipping: 0, lost: 0 };
}

export interface AnalyzeBusinessInput {
  customers: IntelCustomer[];
  visits: IntelVisit[];
  ctx: IntelContext;
  /** Max people in remindToday (e.g. the daily send cap). Default 20. */
  remindLimit?: number;
}

export function analyzeBusiness({ customers, visits, ctx, remindLimit = 20 }: AnalyzeBusinessInput): BusinessInsight {
  const byCustomer = new Map<string, IntelVisit[]>();
  for (const v of visits) {
    const list = byCustomer.get(v.customerId) ?? [];
    list.push(v);
    byCustomer.set(v.customerId, list);
  }
  const customerById = new Map(customers.map((c) => [c.id, c]));

  // Learn this salon's cycles from everyone's visits.
  const originalNames = new Map<string, string>();
  const occasionsByCustomer = new Map<string, Occasion[]>();
  for (const [customerId, list] of byCustomer) {
    const customer = customerById.get(customerId);
    const keyFor = (v: IntelVisit) => {
      const key = serviceKeyFor(v.service, { gender: customer?.gender, salonType: ctx.salonType });
      if (v.service && !originalNames.has(key)) originalNames.set(key, v.service);
      return key;
    };
    occasionsByCustomer.set(customerId, groupOccasions(list, ctx.timeZone, keyFor));
  }
  const learned = learnSalonCycles(occasionsByCustomer, ctx.ownerReturnDays ?? {}, originalNames);
  const today = businessDateKey(ctx.now, ctx.timeZone);
  // Where the salon's real data starts, and what its visits are worth: every customer is read against these.
  const history = ctx.history ?? ctx.salon?.history ?? salonHistory(occasionsByCustomer.values(), today, warmupDaysFor(ctx.salonType));
  const tickets = ctx.tickets ?? ctx.salon?.tickets ?? learnTickets(occasionsByCustomer.values());
  const baseCtx: IntelContext = { ...ctx, history, tickets };

  // Pass 1: each customer's rhythm. Pass 2: salon-wide signals (gold
  // cut-off, first-return gap, salary week, staff last seen) feed back into
  // every customer's range, warnings, group and first-timer nudge.
  const first = customers.map((customer) =>
    analyzeCustomerWithOccasions({ customer, visits: byCustomer.get(customer.id) ?? [], ctx: { ...baseCtx, salon: undefined }, learned })
  );
  const tenures = new Map<string, Tenure>();
  for (const f of first) if (f.insight.occasions > 0 && f.insight.tenure) tenures.set(f.insight.customer.id, f.insight.tenure);
  const salon: SalonSignals = ctx.salon
    ? { ...ctx.salon, history: ctx.salon.history ?? history, tickets: ctx.salon.tickets ?? tickets }
    : {
        ...computeSalonSignals(
          new Map(first.map((f) => [f.insight.customer.id, f.occasions])),
          first.map((f) => f.insight),
          today,
          ctx.inactiveStaff ?? [],
          tenures
        ),
        history,
        tickets,
      };
  const salonCtx: IntelContext = { ...baseCtx, salon };
  const insights = first.map((f) => applyOverride(applySalonSignals(f.insight, f.occasions, salonCtx), salonCtx));
  // Day-by-day patterns come from days Accelio saw. Register dates are last visits only, not a day's trade.
  const seen = seenOccasions(occasionsByCustomer);

  return {
    ...summarizeCustomers(insights, remindLimit),
    learnedCycles: Array.from(learned.values())
      .filter((l) => l.customersMeasured > 0)
      .sort((a, b) => b.customersMeasured - a.customersMeasured),
    staff: staffInsights(visits, insights, ctx),
    ...weekdayProfile(seen, ctx, 12, history),
    pulse: pulse(occasionsByCustomer, ctx, { history, tenures }),
    pairs: servicePairs(seen),
    upliftUsed: effectiveUplift(ctx.measuredUplift),
    upliftMeasured: ctx.measuredUplift != null && Number.isFinite(ctx.measuredUplift),
    salon,
    ...ownerSeries(visits, occasionsByCustomer, customerById, ctx, today, history, tenures),
    leaks: findLeaks({
      today,
      serviceLabel: (key) => labelForKey(key, originalNames.get(key) ?? null),
      customers: first
        .map((f, i) => ({ f, insight: insights[i] }))
        .filter(({ insight }) => insight.occasions > 0 && insight.cycle != null)
        .map(({ f, insight }) => {
          const seenDays = f.occasions.filter((o) => !o.imported);
          const cycle = insight.cycle as NonNullable<CustomerInsight["cycle"]>;
          return {
            id: insight.customer.id,
            occasions: seenDays,
            // The same "normal return window" the staff scorecard uses.
            windowDays: Math.round(cycle.high * 1.25),
            tenure: insight.tenure ?? "unknown",
            earlierVisits: Math.max(0, (insight.knownVisits ?? insight.occasions) - seenDays.length),
            monthly: ticketOf(insight) * Math.min(30 / cycle.days, 4),
            // The owner said they moved away: not something the salon lost.
            movedAway: ctx.overrides?.get(insight.customer.id)?.kind === "moved_away",
          };
        }),
    }),
    staffLoyalty: staffLoyalty(
      insights.map((i) => ({
        id: i.customer.id,
        name: i.customer.name,
        favouriteStaff: i.favouriteStaff ?? null,
        stillWithUs: i.stillWithUs,
        averageTicket: i.averageTicket,
        visitsPerYear: i.visitsPerYear,
      })),
      salon
    ),
  };
}

/**
 * What Accelio can already tell this salon and when the rest unlocks. Null
 * for answers stored before Accelio tracked where a salon's data starts
 * (they are replaced at the next nightly run).
 */
export function salonMaturity(insight: Pick<BusinessInsight, "customers" | "salon" | "upliftMeasured">, today: DateKey): Maturity | null {
  const history = insight.salon?.history;
  if (!history) return null;
  const withVisits = insight.customers.filter((c) => c.occasions > 0);
  return maturity({
    today,
    history,
    customersWithVisits: withVisits.length,
    repeatCustomers: withVisits.filter((c) => c.occasions >= 2).length,
    firstReturnMeasured: insight.salon?.firstReturn != null,
    upliftMeasured: insight.upliftMeasured,
  });
}

/** Every customer's visit days that Accelio saw itself (no register-import days). */
export function seenOccasions(occasionsByCustomer: Map<string, Occasion[]>): Map<string, Occasion[]> {
  const out = new Map<string, Occasion[]>();
  for (const [id, occs] of occasionsByCustomer) {
    const real = occs.some((o) => o.imported) ? occs.filter((o) => !o.imported) : occs;
    if (real.length) out.set(id, real);
  }
  return out;
}

/** Daily series, service trends and staff capacity for the owner screens. */
function ownerSeries(
  visits: IntelVisit[],
  occasionsByCustomer: Map<string, Occasion[]>,
  customerById: Map<string, IntelCustomer>,
  ctx: IntelContext,
  today: DateKey,
  history: SalonHistory,
  tenures: Map<string, Tenure>
): Pick<BusinessInsight, "daily" | "serviceTrends" | "perStaff" | "team" | "perStaffBusy"> {
  const lines: ServiceLine[] = [];
  const staffDays = new Map<DateKey, { staff: Set<string>; visits: number }>();
  const seen = new Set<string>();
  for (const v of visits) {
    if (v.imported) continue;
    const date = businessDateKey(new Date(v.at), ctx.timeZone);
    const customer = customerById.get(v.customerId);
    const key = serviceKeyFor(v.service, { gender: customer?.gender, salonType: ctx.salonType });
    lines.push({ key, label: labelForKey(key, v.service), customerId: v.customerId, date, amount: v.amount });
    const day = staffDays.get(date) ?? { staff: new Set<string>(), visits: 0 };
    if (v.staff) day.staff.add(v.staff);
    const visitKey = `${v.customerId}|${date}`;
    if (!seen.has(visitKey)) {
      seen.add(visitKey);
      day.visits++;
    }
    staffDays.set(date, day);
  }
  // "Which first service brings people back" only counts customers Accelio knows were new.
  const firstVisitKeys = new Map<string, { date: DateKey; keys: string[]; returned: boolean }>();
  for (const [id, occs] of occasionsByCustomer) {
    if (occs.length && tenures.get(id) === "new") firstVisitKeys.set(id, { date: occs[0].date, keys: occs[0].services, returned: occs.length > 1 });
  }
  return {
    daily: dailySeries(occasionsByCustomer, today, 120, { history, tenures }),
    serviceTrends: serviceTrends(lines, firstVisitKeys, today, history),
    perStaff: visitsPerStaffDay(staffDays, addDaysToDateKey(today, -STAFFING_LOOKBACK_DAYS)),
    team: teamSize(staffDays, addDaysToDateKey(today, -STAFFING_LOOKBACK_DAYS)),
    perStaffBusy: visitsPerStaffBusyDay(staffDays, addDaysToDateKey(today, -STAFFING_LOOKBACK_DAYS)),
  };
}

/** The parts of a BusinessInsight that come straight from the per-customer answers. */
export type CustomerSummary = Pick<
  BusinessInsight,
  "customers" | "remindToday" | "statusCounts" | "monthlyAtRisk" | "expectedGainToday" | "retentionScore"
>;

/** Totals and today's reminder list from per-customer insights (also used on cached insights). */
export function summarizeCustomers(insights: CustomerInsight[], remindLimit = 20): CustomerSummary {
  const withVisits = insights.filter((i) => i.occasions > 0);
  const statusCounts = emptyStatusCounts();
  for (const i of withVisits) if (i.status) statusCounts[i.status]++;
  const remindToday = withVisits
    .filter((i) => i.canRemindNow)
    .sort((a, b) => b.reminderGain - a.reminderGain)
    .slice(0, remindLimit);
  const repeat = withVisits.filter((i) => i.occasions >= 2);
  return {
    customers: insights,
    remindToday,
    statusCounts,
    monthlyAtRisk: withVisits.reduce((a, i) => a + i.monthlyAtRisk, 0),
    expectedGainToday: remindToday.reduce((a, i) => a + i.reminderGain, 0),
    retentionScore: repeat.length ? repeat.reduce((a, i) => a + i.stillWithUs, 0) / repeat.length : null,
  };
}

/* ------------------------------- Staff --------------------------------- */

/**
 * For each staff member: of the customers they served (last visit with
 * them), whose normal return window has now passed, how many came back
 * within it. "Do my customers come back after Rahul serves them?"
 */
export function staffInsights(visits: IntelVisit[], insights: CustomerInsight[], ctx: IntelContext): StaffInsight[] {
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const since90 = addDaysToDateKey(today, -90);
  const insightById = new Map(insights.map((i) => [i.customer.id, i]));

  // customer -> sorted visit dates (any service)
  const datesByCustomer = new Map<string, DateKey[]>();
  for (const v of visits) {
    const d = businessDateKey(new Date(v.at), ctx.timeZone);
    const list = datesByCustomer.get(v.customerId) ?? [];
    if (!list.includes(d)) list.push(d);
    datesByCustomer.set(v.customerId, list);
  }
  for (const list of datesByCustomer.values()) list.sort();

  interface Acc { sales: number; visitDays: Set<string>; served: Map<string, DateKey[]>; linesPerVisit: Map<string, number> }
  const acc = new Map<string, Acc>();
  for (const v of visits) {
    if (!v.staff) continue;
    const d = businessDateKey(new Date(v.at), ctx.timeZone);
    let a = acc.get(v.staff);
    if (!a) {
      a = { sales: 0, visitDays: new Set(), served: new Map(), linesPerVisit: new Map() };
      acc.set(v.staff, a);
    }
    if (d >= since90) {
      a.sales += v.amount && v.amount > 0 ? v.amount : 0;
      a.visitDays.add(`${v.customerId}|${d}`);
      a.linesPerVisit.set(`${v.customerId}|${d}`, (a.linesPerVisit.get(`${v.customerId}|${d}`) ?? 0) + 1);
    }
    const days = a.served.get(v.customerId) ?? [];
    if (!days.includes(d)) days.push(d);
    a.served.set(v.customerId, days);
  }

  const result: StaffInsight[] = [];
  for (const [staff, a] of acc) {
    let eligible = 0;
    let returned = 0;
    let regulars = 0;
    for (const [customerId, servedDays] of a.served) {
      if (servedDays.length >= 3) regulars++;
      const insight = insightById.get(customerId);
      if (!insight?.cycle) continue;
      const window = Math.round(insight.cycle.high * 1.25);
      const all = datesByCustomer.get(customerId) ?? [];
      // Judge the latest time they served this customer, once its window has
      // passed: did the customer come back after that, in time?
      const latest = [...servedDays].sort().pop() as DateKey;
      if (daysBetweenDateKeys(latest, today) > window) {
        eligible++;
        const next = all.find((d) => d > latest);
        if (next && daysBetweenDateKeys(latest, next) <= window) returned++;
      }
    }
    const visits90 = a.visitDays.size;
    result.push({
      staff,
      sales90: a.sales,
      visits90,
      averageTicket: visits90 ? a.sales / visits90 : null,
      eligible,
      returned,
      retention: eligible >= MIN_STAFF_ELIGIBLE ? returned / eligible : null,
      regulars,
      addOnRate: visits90 >= MIN_STAFF_VISITS_FOR_ADDON ? Array.from(a.linesPerVisit.values()).filter((n) => n >= 2).length / visits90 : null,
    });
  }
  return result.sort((x, y) => y.sales90 - x.sales90);
}

/* ----------------------------- Weekdays -------------------------------- */

export const MIN_WEEKS_FOR_SLOW_DAYS = 4;
/** A slow day sells at least this much less than the salon's average open day. */
export const SLOW_DAY_MIN_GAP = 0.1;

export function weekdayProfile(
  occasionsByCustomer: Map<string, Occasion[]>,
  ctx: IntelContext,
  weeks = 12,
  history?: Pick<SalonHistory, "observedFrom">
): { weekdays: WeekdayProfile[]; slowDays: WeekdayProfile[] } {
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const back = addDaysToDateKey(today, -weeks * 7);
  // Never read days from before the salon's real data starts (a stray old entry is not a quiet Tuesday).
  const start = history?.observedFrom && history.observedFrom > back ? history.observedFrom : back;
  const sales = new Array(7).fill(0);
  const visits = new Array(7).fill(0);
  let first: DateKey | null = null;
  for (const list of occasionsByCustomer.values()) {
    for (const o of list) {
      if (o.date < start || o.date >= today) continue;
      if (!first || o.date < first) first = o.date;
      const { year, month, day } = parseDateKey(o.date);
      const wd = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      sales[wd] += o.amount;
      visits[wd]++;
    }
  }
  // Count how many of each weekday the data actually covers.
  const counts = new Array(7).fill(0);
  if (first) {
    for (let d: DateKey = first; d < today; d = addDaysToDateKey(d, 1)) {
      const { year, month, day } = parseDateKey(d);
      counts[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]++;
    }
  }
  const weekdays = WEEKDAY_NAMES.map((name, wd) => ({
    weekday: wd,
    name,
    averageSales: counts[wd] ? sales[wd] / counts[wd] : 0,
    averageVisits: counts[wd] ? visits[wd] / counts[wd] : 0,
  }));
  // Four of each weekday before naming a slow one: three is still chance.
  const enoughData = counts.every((c) => c >= MIN_WEEKS_FOR_SLOW_DAYS);
  const open = weekdays.filter((w) => w.averageVisits > 0);
  const openAverage = open.length ? open.reduce((a, w) => a + w.averageSales, 0) / open.length : 0;
  // A slow day is one clearly below the salon's usual day, not just the lowest of seven equal days.
  const slowDays =
    enoughData && open.length >= 4
      ? [...open]
          .filter((w) => w.averageSales <= openAverage * (1 - SLOW_DAY_MIN_GAP))
          .sort((a, b) => a.averageSales - b.averageSales)
          .slice(0, 2)
      : [];
  return { weekdays, slowDays };
}

/* ------------------------------- Pulse --------------------------------- */

export function pulse(
  occasionsByCustomer: Map<string, Occasion[]>,
  ctx: IntelContext,
  known?: { history?: Pick<SalonHistory, "observedFrom">; tenures?: Map<string, Tenure> }
): Pulse {
  const today = businessDateKey(ctx.now, ctx.timeZone);
  const salesByDay = new Map<DateKey, number>();
  const visitsByDay = new Map<DateKey, number>();
  let firstDay: DateKey | null = null;
  let newCustomers30 = 0;
  let returningCustomers30 = 0;
  let firstBills30 = 0;
  const since30 = addDaysToDateKey(today, -30);

  for (const [id, list] of occasionsByCustomer) {
    if (list.length === 0) continue;
    const firstVisit = list[0].date;
    const firstSeen = list.find((o) => !o.imported)?.date ?? null;
    if (firstSeen && (!firstDay || firstSeen < firstDay)) firstDay = firstSeen;
    // Register dates are not visits Accelio saw: only real days count as "came in the last 30 days".
    const recent = list.some((o) => !o.imported && o.date > since30 && o.date <= today);
    if (recent) {
      const tenure = known?.tenures ? (known.tenures.get(id) ?? "new") : "new";
      if (firstVisit <= since30 || tenure === "existing") returningCustomers30++;
      else if (tenure === "unknown") firstBills30++;
      else newCustomers30++;
    }
    for (const o of list) {
      if (o.imported) continue;
      salesByDay.set(o.date, (salesByDay.get(o.date) ?? 0) + o.amount);
      visitsByDay.set(o.date, (visitsByDay.get(o.date) ?? 0) + 1);
    }
  }
  if (known?.history?.observedFrom) firstDay = known.history.observedFrom;

  // Today isn't over yet, so compare complete days only.
  const day = addDaysToDateKey(today, -1);
  const sameWeekday: number[] = [];
  for (let w = 1; w <= 8; w++) {
    const d = addDaysToDateKey(day, -7 * w);
    if (firstDay && d >= firstDay) sameWeekday.push(salesByDay.get(d) ?? 0);
  }
  const usualSales = sameWeekday.length >= 3 ? (median(sameWeekday) as number) : null;
  const daySales = salesByDay.get(day) ?? 0;

  const sumRange = (fromDaysAgo: number, toDaysAgo: number) => {
    let s = 0;
    for (let i = fromDaysAgo; i >= toDaysAgo; i--) s += salesByDay.get(addDaysToDateKey(today, -i)) ?? 0;
    return s;
  };
  const last7Sales = sumRange(7, 1);
  const coversPrior4Weeks = firstDay != null && firstDay <= addDaysToDateKey(today, -35);
  const usual7Sales = coversPrior4Weeks ? sumRange(35, 8) / 4 : null;

  return {
    day,
    daySales,
    dayVisits: visitsByDay.get(day) ?? 0,
    usualSales,
    changePct: usualSales && usualSales > 0 ? (daySales - usualSales) / usualSales : null,
    last7Sales,
    usual7Sales,
    change7Pct: usual7Sales && usual7Sales > 0 ? (last7Sales - usual7Sales) / usual7Sales : null,
    newCustomers30,
    returningCustomers30,
    ...(firstBills30 ? { firstBills30 } : {}),
  };
}

/* ------------------------------- Pairs --------------------------------- */

/** Services this salon's customers often have together (at least 5 times, 25%+). */
export function servicePairs(occasionsByCustomer: Map<string, Occasion[]>, minTogether = 5, minShare = 0.25): ServicePair[] {
  const single = new Map<string, number>();
  const pair = new Map<string, number>();
  for (const list of occasionsByCustomer.values()) {
    for (const o of list) {
      const keys = o.services.filter((k) => k !== "general");
      for (const a of keys) {
        single.set(a, (single.get(a) ?? 0) + 1);
        for (const b of keys) if (a !== b) pair.set(`${a}\u0000${b}`, (pair.get(`${a}\u0000${b}`) ?? 0) + 1);
      }
    }
  }
  const result: ServicePair[] = [];
  for (const [k, together] of pair) {
    const [from, to] = k.split("\u0000");
    const share = together / (single.get(from) ?? 1);
    if (together >= minTogether && share >= minShare) {
      result.push({ from, fromLabel: labelForKey(from), to, toLabel: labelForKey(to), share, together });
    }
  }
  return result.sort((a, b) => b.share - a.share);
}

/* ------------------------ Counter suggestions -------------------------- */

export interface CounterSuggestion {
  key: string;
  label: string;
  reason: string;
}

/**
 * What to suggest while billing this customer, given what's already on the
 * bill: services they're due for, their own habits, then what this salon's
 * customers usually add. At most 3, never a service already on the bill.
 */
export function counterSuggestions(
  insight: CustomerInsight,
  onBillKeys: string[],
  pairs: ServicePair[] = [],
  limit = 3
): CounterSuggestion[] {
  const out: CounterSuggestion[] = [];
  const taken = new Set(onBillKeys);
  const push = (s: CounterSuggestion) => {
    if (out.length < limit && !taken.has(s.key) && s.key !== "general") {
      out.push(s);
      taken.add(s.key);
    }
  };

  for (const s of insight.services) {
    if (s.cycle && (s.status === "due" || s.status === "overdue" || (s.status === "due_soon" && s.daysSince >= s.cycle.days * 0.85))) {
      push({ key: s.key, label: s.label, reason: `Due: last ${s.label.toLowerCase()} ${s.daysSince} days ago (usually every ${s.cycle.days})` });
    }
  }
  if (insight.occasions >= 3) {
    for (const s of insight.services) {
      if (s.occasions / insight.occasions >= 0.5) push({ key: s.key, label: s.label, reason: `Usually has it (${s.occasions} of ${insight.occasions} visits)` });
    }
  }
  for (const key of onBillKeys) {
    for (const p of pairs.filter((x) => x.from === key)) {
      push({ key: p.to, label: p.toLabel, reason: `${Math.round(p.share * 100)}% of ${p.fromLabel.toLowerCase()} customers here add it` });
    }
    const knowledge = getServiceKnowledge(key);
    for (const to of knowledge?.pairsWith ?? []) {
      const known = getServiceKnowledge(to);
      if (known && (!insight.customer.gender || known.audience === "all" || (known.audience === "women") === (insight.customer.gender === "female"))) {
        push({ key: to, label: known.label, reason: `Often done with ${labelForKey(key).toLowerCase()}` });
      }
    }
  }
  return out;
}

/* ------------------------------ Helpers -------------------------------- */

export function weekdayOf(instant: Date, timeZone: string): number {
  return getZonedParts(instant, timeZone).weekday;
}
