/**
 * Phase 14 — candidate identification. For each allowed automation type,
 * finds the real records that match its trigger condition, using ONLY
 * existing opportunity-engine / leads logic — never a second, parallel
 * definition of "due to return" or "new lead." The one exception is
 * `recurring_schedule`, which is deliberately NOT opportunity-based (see
 * `lib/recurring-schedules/` and its own comment below) — a calendar
 * anchor date is a different kind of trigger than a visit pattern, and the
 * spec is explicit that the two must not be merged into one calculation.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { opportunitiesFromInsights } from "@/lib/opportunities/calculate";
import { analyzeBusiness } from "@/lib/intelligence/business";
import type { OpportunityType } from "@/lib/opportunities/types";
import { listLeadsForBusiness } from "@/lib/leads/queries";
import { findDueRecurringSchedules, periodKeyForRecurringSchedule } from "@/lib/recurring-schedules/queries";
import type { BusinessRow, CustomerRow } from "@/types/database";
import type { CustomerConsentFields } from "@/lib/consent";
import { DEFAULT_BUSINESS_TIMEZONE, getBusinessTimeZone } from "@/lib/dates";
import { assignDueGroups } from "@/lib/proof/assignments";
import { getOutreachContextForBusiness } from "@/lib/recommendations/utils";
import { loadBusinessInsight, loadIntelInputs } from "@/lib/intelligence/queries";
import { pickReminders } from "@/lib/intelligence/reminders";
import { isSendHourReached, monthEndOf, planAllowance } from "@/lib/intelligence/learning";
import { getRemainingWhatsAppMessageQuota } from "@/lib/billing/limits";
import { businessDateKey } from "@/lib/dates";

const timeZoneOf = (business: BusinessRow) => getBusinessTimeZone(business);
import type { AutomationCandidate, AutomationType } from "./types";

function pickConsent(customer: CustomerRow | undefined): CustomerConsentFields | undefined {
  return customer ? { whatsapp_consent: customer.whatsapp_consent, opted_out_at: customer.opted_out_at } : undefined;
}

/** Maps each opportunity-based automation type to the one `OpportunityType`
 * it's allowed to act on. */
const AUTOMATION_TYPE_TO_OPPORTUNITY_TYPE: Partial<Record<AutomationType, OpportunityType>> = {
  due_for_return: "due_to_return",
  follow_up_reminder: "follow_up",
  service_reminder: "service_reminder",
};

/**
 * Candidates for the "new website lead follow-up" automation: every lead
 * still in Phase 13's `status: "new"` state (i.e. never yet contacted).
 * The `entity_event_key` is `lead:<lead_id>` — stable for the lead's whole
 * lifetime, so the DB-level duplicate guard can never double-send to the
 * same lead for this automation.
 */
export async function findNewLeadFollowupCandidates(
  businessId: string,
  supabase: SupabaseClient
): Promise<AutomationCandidate[]> {
  const leads = await listLeadsForBusiness(businessId, supabase);

  return leads
    .filter((lead) => lead.status === "new")
    .map((lead) => ({
      entityEventKey: `lead:${lead.id}`,
      leadId: lead.id,
      triggeredAt: new Date(lead.captured_at),
      templateContext: {
        leadName: lead.name ?? undefined,
        interest: lead.interest ?? undefined,
      },
      phone: lead.phone,
    }));
}

/**
 * Candidates for the three opportunity-based automation types. Reuses the
 * opportunity engine verbatim (never a second calculation) and simply
 * filters to the one opportunity type this automation is allowed to act
 * on. `entity_event_key` reuses the engine's own deterministic
 * `Opportunity.id` (`<customerId>:<opportunityType>`), which already
 * ceases to exist once the underlying condition resolves (e.g. a fresh
 * visit) — exactly the identifier the duplicate-send guard needs.
 */
export async function findOpportunityBasedCandidates(
  automationType: AutomationType,
  business: BusinessRow,
  supabase: SupabaseClient,
  now: Date = new Date()
): Promise<AutomationCandidate[]> {
  const opportunityType = AUTOMATION_TYPE_TO_OPPORTUNITY_TYPE[automationType];
  if (!opportunityType) return [];
  if (opportunityType === "due_to_return" || opportunityType === "service_reminder") {
    return findIntelligentReminderCandidates(opportunityType, business, supabase, now);
  }

  const inputs = await loadIntelInputs(business, { supabase, now });
  const analysed = analyzeBusiness({ customers: inputs.customers, visits: inputs.visits, ctx: inputs.ctx });
  const opportunities = opportunitiesFromInsights(analysed.customers);
  const customerById = new Map(inputs.customerRows.map((c) => [c.id, c]));

  // Only follow-up remains here: due reminders go through Accelio
  // Intelligence above (with the hold-back group).
  const matching = opportunities.filter((opportunity) => opportunity.type === opportunityType);
  return matching.map((opportunity) => ({
      entityEventKey: opportunity.id,
      customerId: opportunity.customerId,
      // Opportunities are recomputed fresh every tick with no stored
      // "became due at" timestamp, so the delay is measured from "now" —
      // see eligibility.ts's comment on why this still safely honors a
      // configured delay without ever sending too early.
      triggeredAt: now,
      templateContext: { customerName: opportunity.customerName },
      phone: opportunity.customerPhone,
      customerConsent: pickConsent(customerById.get(opportunity.customerId)),
    }));
}

/**
 * Due-for-return and service-reminder candidates, picked and ranked by
 * Accelio Intelligence (src/lib/intelligence/reminders.ts): consent,
 * unanswered replies and the 7-day contact cooldown are checked there, the
 * hold-back group here, and every send-time gate in the executor still runs.
 * Keys stay `<customerId>:<opportunityType>`, the same as before, so the
 * duplicate-send guard keeps working across the switch.
 */
async function findIntelligentReminderCandidates(
  opportunityType: "due_to_return" | "service_reminder",
  business: BusinessRow,
  supabase: SupabaseClient,
  now: Date
): Promise<AutomationCandidate[]> {
  const outreach = await getOutreachContextForBusiness(business.id, supabase);
  const lastMessagedAt = new Map<string, string | null>();
  for (const [id, ctx] of outreach) lastMessagedAt.set(id, ctx.lastQualifyingMessageAt);
  const insight = await loadBusinessInsight(business, { supabase, now, lastMessagedAt, saveCycles: false });
  // Spend this month's messages where they bring the most: skip anyone below the cut-off.
  const timeZone = timeZoneOf(business);
  const remaining = await getRemainingWhatsAppMessageQuota(business.id, supabase).catch(() => Infinity);
  const today = businessDateKey(now, timeZone);
  const allowance = Number.isFinite(remaining)
    ? planAllowance(
        insight.customers.map((c) => ({ reminderPotential: c.reminderPotential, canMessage: c.customer.canMessage, nextFrom: c.nextVisit?.from ?? null, status: c.status })),
        remaining,
        today,
        monthEndOf(today)
      )
    : null;
  const { send } = pickReminders(insight.customers, { now, timeZone, outreach, minGain: allowance && Number.isFinite(allowance.minGain) ? allowance.minGain : 0 });
  // Each customer at their best time (only when the scheduler runs through the day; see SEND_AT_BEST_TIME).
  const atBestTime = process.env.SEND_AT_BEST_TIME === "true";
  // Automations send only the first, friendly reminder; win-back offers (steps 2–3) go in the owner's digest.
  const matching = send.filter((p) => p.ladderStep === 1 && p.opportunityType === opportunityType && (!atBestTime || isSendHourReached(p.sendHour, now, timeZone)));
  const groups = await assignDueGroups(
    business,
    matching.map((p) => ({ customerId: p.customerId, lastVisitAt: p.lastVisitAt, opportunityType: p.opportunityType, segment: p.segment })),
    supabase,
    { record: true, now }
  );
  return matching
    .filter((p) => groups.get(p.customerId) !== "held_back")
    .map((p) => ({
      entityEventKey: `${p.customerId}:${opportunityType}`,
      customerId: p.customerId,
      triggeredAt: now,
      templateContext: { customerName: p.name },
      phone: p.phone,
      // pickReminders only returns customers who agreed and haven't opted out.
      customerConsent: { whatsapp_consent: true, opted_out_at: null },
    }));
}

/**
 * Candidates for the `recurring_schedule` automation type: every active
 * `recurring_schedules` row for this business whose current period is due
 * today and hasn't been sent yet. Deliberately separate from the
 * opportunity engine above — a calendar anchor date isn't a visit pattern,
 * and the spec is explicit these must not be merged into one calculation.
 * `entity_event_key` is period-scoped (`recurring:<scheduleId>:<period>`),
 * so the same automation_runs uniqueness guard that already protects every
 * other automation type also guarantees at most one send per schedule per
 * period, with no new mechanism needed.
 */
export async function findRecurringScheduleCandidates(
  businessId: string,
  supabase: SupabaseClient,
  now: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE
): Promise<AutomationCandidate[]> {
  const due = await findDueRecurringSchedules(businessId, supabase, now, timeZone);

  return due.map(({ schedule, customer }) => ({
    entityEventKey: `recurring:${schedule.id}:${periodKeyForRecurringSchedule(schedule, now, timeZone)}`,
    customerId: schedule.customer_id,
    triggeredAt: now,
    templateContext: { customerName: customer.name, reminderLabel: schedule.label },
    phone: customer.phone,
    customerConsent: pickConsent(customer),
  }));
}

/** Single entry point the executor calls per automation. */
export async function findCandidatesForAutomation(
  automationType: AutomationType,
  business: BusinessRow,
  supabase: SupabaseClient,
  now: Date = new Date()
): Promise<AutomationCandidate[]> {
  if (automationType === "new_lead_followup") {
    return findNewLeadFollowupCandidates(business.id, supabase);
  }
  if (automationType === "recurring_schedule") {
    return findRecurringScheduleCandidates(business.id, supabase, now, getBusinessTimeZone(business));
  }
  return findOpportunityBasedCandidates(automationType, business, supabase, now);
}
