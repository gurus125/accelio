/**
 * Turning engine answers into stored rows and back (customer_insights,
 * insight_snapshots). Pure, so the round trip is unit-tested.
 */

import type { BusinessInsight } from "./business";
import { summarizeCustomers } from "./business";
import { predictedWindow, type BacktestReport } from "./backtest";
import type { CustomerDataFlag } from "./data-quality";
import { EMPTY_SALON_SIGNALS } from "./signals";
import { refreshOutreach, type CustomerInsight, type IntelContext, type IntelCustomer } from "./engine";

export type InsightConfidence = "high" | "medium" | "low" | "thin";

export interface CustomerInsightRow {
  business_id: string;
  customer_id: string;
  status: CustomerInsight["status"];
  occasions: number;
  last_visit_at: string | null;
  next_due_from: string | null;
  next_due_to: string | null;
  still_with_us: number | null;
  return_this_week: number | null;
  expected_year_value: number;
  monthly_at_risk: number;
  reminder_potential: number;
  focus_service: string | null;
  confidence: InsightConfidence;
  data_flags: string[];
  detail: StoredDetail;
  computed_at: string;
}

/** The insight without the customer (names, consent and phones are read fresh). */
export type StoredDetail = Omit<CustomerInsight, "customer">;

/** The business-level parts of an insight that don't come from per-customer rows. */
export type StoredSummary = Pick<
  BusinessInsight,
  "learnedCycles" | "staff" | "weekdays" | "slowDays" | "pulse" | "pairs" | "upliftUsed" | "upliftMeasured" | "salon" | "staffLoyalty" | "learning" | "daily" | "serviceTrends" | "perStaff" | "team" | "perStaffBusy" | "leaks" | "forecastTrack"
> & {
  /** The 7-day forecast made that morning, kept so Accelio can check itself against what happened. */
  forecast7?: { customers: number; sales: number; factor?: number } | null;
};

export interface InsightSnapshotRow {
  business_id: string;
  day: string;
  status_counts: BusinessInsight["statusCounts"];
  customers_with_visits: number;
  monthly_at_risk: number;
  retention_score: number | null;
  data_quality_score: number | null;
  summary: StoredSummary;
  backtest: BacktestReport | null;
  computed_at: string;
}

/** How far to trust a customer's prediction, from how much history backs it. */
export function insightConfidence(insight: CustomerInsight, flags: readonly string[] = []): InsightConfidence {
  if (insight.occasions <= 1 || flags.includes("import_date")) return "thin";
  const cycle = insight.focus?.cycle ?? insight.cycle;
  if (flags.includes("possible_duplicate") || !cycle) return "low";
  if (insight.occasions >= 4 && cycle.confidence === "high") return "high";
  if (cycle.confidence === "low") return "low";
  return "medium";
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function toInsightRow(
  businessId: string,
  insight: CustomerInsight,
  computedAt: string,
  flags: CustomerDataFlag[] = []
): CustomerInsightRow {
  const { customer, ...detail } = insight;
  const window = insight.nextVisit ? { low: insight.nextVisit.from, high: insight.nextVisit.to } : insight.occasions > 0 ? predictedWindow(insight) : null;
  return {
    business_id: businessId,
    customer_id: customer.id,
    status: insight.status,
    occasions: insight.occasions,
    last_visit_at: insight.lastVisitAt,
    next_due_from: window?.low ?? null,
    next_due_to: window?.high ?? null,
    still_with_us: insight.occasions > 0 ? round2(insight.stillWithUs) : null,
    return_this_week: insight.occasions > 0 ? round2(insight.returnThisWeek) : null,
    expected_year_value: round2(insight.expectedYearValue),
    monthly_at_risk: round2(insight.monthlyAtRisk),
    reminder_potential: round2(insight.reminderPotential),
    focus_service: insight.focus?.label?.slice(0, 120) ?? null,
    confidence: insightConfidence(insight, flags),
    data_flags: flags,
    detail,
    computed_at: computedAt,
  };
}

/** Rebuilds a customer insight from its stored row, re-checking consent and cooldown against the customer now. */
export function fromInsightRow(
  row: Pick<CustomerInsightRow, "detail">,
  customer: IntelCustomer,
  ctx: Pick<IntelContext, "now" | "timeZone" | "cooldownDays">
): CustomerInsight {
  const detail = row.detail as StoredDetail;
  const insight: CustomerInsight = {
    ...detail,
    reminderPotential: detail.reminderPotential ?? 0,
    customer,
  };
  return refreshOutreach(insight, customer, ctx);
}

/** An insight for a customer with no visits yet (not stored). */
export function emptyInsight(customer: IntelCustomer): CustomerInsight {
  return {
    customer,
    occasions: 0,
    firstDate: null,
    lastDate: null,
    lastVisitAt: null,
    daysSince: null,
    cycle: null,
    status: null,
    stillWithUs: 0,
    returnThisWeek: 0,
    averageTicket: null,
    totalSpent: 0,
    visitsPerYear: null,
    expectedYearValue: 0,
    monthlyAtRisk: 0,
    services: [],
    focus: null,
    usualWeekday: null,
    usualTime: null,
    reminderGain: 0,
    reminderPotential: 0,
    canRemindNow: false,
    blockedReason: "No visits yet",
    reasons: [],
  };
}

export function toSnapshotRow(
  businessId: string,
  day: string,
  insight: BusinessInsight,
  computedAt: string,
  extras: { dataQualityScore?: number | null; backtest?: BacktestReport | null; forecast7?: { customers: number; sales: number; factor?: number } | null } = {}
): InsightSnapshotRow {
  return {
    business_id: businessId,
    day,
    status_counts: insight.statusCounts,
    customers_with_visits: insight.customers.filter((c) => c.occasions > 0).length,
    monthly_at_risk: round2(insight.monthlyAtRisk),
    retention_score: insight.retentionScore == null ? null : round2(insight.retentionScore),
    data_quality_score: extras.dataQualityScore ?? null,
    summary: {
      learnedCycles: insight.learnedCycles,
      staff: insight.staff,
      weekdays: insight.weekdays,
      slowDays: insight.slowDays,
      pulse: insight.pulse,
      pairs: insight.pairs,
      upliftUsed: insight.upliftUsed,
      upliftMeasured: insight.upliftMeasured,
      salon: insight.salon,
      staffLoyalty: insight.staffLoyalty,
      learning: insight.learning ?? null,
      daily: insight.daily,
      serviceTrends: insight.serviceTrends,
      perStaff: insight.perStaff,
      team: insight.team ?? null,
      perStaffBusy: insight.perStaffBusy ?? null,
      leaks: insight.leaks ?? null,
      forecastTrack: insight.forecastTrack ?? null,
      forecast7: extras.forecast7 ?? null,
    },
    backtest: extras.backtest ?? null,
    computed_at: computedAt,
  };
}

/** A full BusinessInsight from stored customer insights plus the day's stored summary. */
export function rebuildBusinessInsight(customers: CustomerInsight[], summary: StoredSummary, remindLimit = 20): BusinessInsight {
  return {
    ...summarizeCustomers(customers, remindLimit),
    ...summary,
    salon: summary.salon ?? EMPTY_SALON_SIGNALS,
    staffLoyalty: summary.staffLoyalty ?? [],
    daily: summary.daily ?? [],
    serviceTrends: summary.serviceTrends ?? [],
    perStaff: summary.perStaff ?? null,
    team: summary.team ?? null,
    perStaffBusy: summary.perStaffBusy ?? null,
    leaks: summary.leaks ?? null,
    forecastTrack: summary.forecastTrack ?? null,
  };
}
