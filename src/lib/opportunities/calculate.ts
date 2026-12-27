/**
 * Opportunities = Accelio Intelligence's view of each customer, in the
 * shape the older screens (Opportunities, customer list, recommendations,
 * campaigns, automations) already understand. There is ONE engine
 * (`src/lib/intelligence`); this file only translates its answer, so every
 * screen agrees about who is due, slipping or lost. Pure.
 */

import type { BusinessRow, CustomerEventRow, CustomerRow, ServiceBaselineRow } from "@/types/database";
import { lifetimeSpent, ticketOf, visitsKnown, type CustomerInsight } from "@/lib/intelligence/engine";
import { insightFromRows } from "@/lib/intelligence/from-rows";
import { normalizeServiceName } from "@/lib/intelligence/knowledge";
import type { Opportunity, OpportunityConfidence, OpportunitySource, OpportunityType } from "./types";

/** A customer who has spent at least this much (or brings this much a year) counts as high value. */
export const HIGH_VALUE_RUPEES = 5000;

/** First-time customers get a gentle follow-up in this window after their visit. */
export const FOLLOW_UP_WINDOW = { from: 3, to: 14 } as const;

function sourceOf(insight: CustomerInsight): OpportunitySource | undefined {
  const cycle = insight.focus?.cycle ?? insight.cycle;
  if (!cycle) return undefined;
  if (cycle.source === "personal") return "personal_pattern";
  if (cycle.source === "blended") return "personal_with_baseline_support";
  return "business_baseline";
}

function confidenceOf(insight: CustomerInsight): OpportunityConfidence {
  const cycle = insight.focus?.cycle ?? insight.cycle;
  if (insight.occasions >= 4 && cycle?.confidence === "high") return "high";
  if (insight.occasions >= 2) return cycle?.confidence === "low" ? "low" : "medium";
  return "low";
}

function isHighValue(insight: CustomerInsight): boolean {
  const yearly = ticketOf(insight) * (insight.visitsPerYear ?? 0);
  return lifetimeSpent(insight) >= HIGH_VALUE_RUPEES || yearly >= HIGH_VALUE_RUPEES * 2;
}

function typeOf(insight: CustomerInsight): OpportunityType | null {
  const status = insight.status;
  if (!status || insight.occasions === 0) return null;
  if (status === "slipping" || status === "lost") return isHighValue(insight) ? "high_value_inactive" : "inactive";
  if (status === "due" || status === "overdue") {
    return insight.focus && insight.focus.key !== "general" ? "service_reminder" : "due_to_return";
  }
  // The focus service can be due even when the overall rhythm isn't.
  if (insight.focus && (insight.focus.status === "due" || insight.focus.status === "overdue")) return "service_reminder";
  // "First visit: say thanks" is only for customers Accelio knows are new: not someone
  // from the register, and not an old regular billed here for the first time.
  if (
    insight.occasions === 1 &&
    visitsKnown(insight) === 1 &&
    (insight.tenure ?? "new") === "new" &&
    insight.daysSince != null &&
    insight.daysSince >= FOLLOW_UP_WINDOW.from &&
    insight.daysSince <= FOLLOW_UP_WINDOW.to
  ) {
    return "follow_up";
  }
  return null;
}

function titleOf(type: OpportunityType, insight: CustomerInsight): string {
  const service = insight.focus && insight.focus.key !== "general" ? insight.focus.label : null;
  switch (type) {
    case "high_value_inactive":
      return "Big spender gone quiet";
    case "inactive":
      return insight.status === "lost" ? "Probably lost" : "Slipping away";
    case "service_reminder":
      return service && !insight.focus?.discreet ? `Due for ${service}` : "Due for their usual service";
    case "due_to_return":
      return insight.status === "overdue" ? "Overdue to come back" : "Due to come back";
    case "follow_up":
      return "First visit: say thanks";
  }
}

/** Ranking: expected ₹ from a reminder first, then money at risk, then lifetime spend. */
export function opportunityScore(insight: CustomerInsight): number {
  return Math.round(insight.reminderPotential * 100 + insight.monthlyAtRisk * 10 + lifetimeSpent(insight) / 10);
}

export function opportunityFromInsight(insight: CustomerInsight): Opportunity | null {
  const type = typeOf(insight);
  if (!type) return null;
  const focusService = insight.focus && insight.focus.key !== "general" ? insight.focus.label : null;
  return {
    id: `${insight.customer.id}:${type}`,
    customerId: insight.customer.id,
    customerName: insight.customer.name,
    customerPhone: insight.customer.phone,
    customerCanMessage: insight.customer.canMessage,
    type,
    title: titleOf(type, insight),
    explanation:
      type === "follow_up"
        ? `Came for the first time ${insight.daysSince} days ago. A thank-you now makes a second visit more likely.`
        : insight.reasons.join(". ") + ".",
    confidence: confidenceOf(insight),
    source: type === "inactive" || type === "high_value_inactive" || type === "follow_up" ? undefined : sourceOf(insight),
    service: focusService,
    score: opportunityScore(insight),
    daysSinceLastVisit: insight.daysSince,
    lastVisitAt: insight.lastVisitAt,
    // What is known about them, the register included: a customer with 12 visits on record is not "1 visit, ₹0".
    visitCount: visitsKnown(insight),
    totalSpent: lifetimeSpent(insight),
  };
}

/** Every customer's opportunity (if any), highest priority first. */
export function opportunitiesFromInsights(insights: CustomerInsight[]): Opportunity[] {
  const list: Opportunity[] = [];
  for (const insight of insights) {
    const o = opportunityFromInsight(insight);
    if (o) list.push(o);
  }
  return list.sort((a, b) => b.score - a.score);
}

/** Groups a flat list of a business's events by customer id. */
export function groupEventsByCustomer(events: CustomerEventRow[]): Map<string, CustomerEventRow[]> {
  const map = new Map<string, CustomerEventRow[]>();
  for (const event of events) {
    const list = map.get(event.customer_id);
    if (list) list.push(event);
    else map.set(event.customer_id, [event]);
  }
  return map;
}

/**
 * One customer's opportunity straight from their rows (for tests and code
 * that already holds the rows). Owner-set return days from
 * `service_baselines` are honoured, like in the full run.
 */
export function calculateOpportunityForCustomer(
  customer: CustomerRow,
  events: CustomerEventRow[],
  business: Pick<BusinessRow, "salon_type"> & Partial<BusinessRow>,
  serviceBaselines: Pick<ServiceBaselineRow, "service" | "expected_return_days">[] = [],
  now: Date = new Date()
): Opportunity | null {
  const ownerReturnDays: Record<string, number> = {};
  for (const b of serviceBaselines) {
    if (b.expected_return_days > 0) ownerReturnDays[normalizeServiceName(b.service)] = b.expected_return_days;
  }
  return opportunityFromInsight(insightFromRows(customer, events, business, now, { ownerReturnDays }));
}
