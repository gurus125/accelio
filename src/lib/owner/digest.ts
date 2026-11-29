/**
 * Milestone 5 — the owner on WhatsApp: when the morning digest and the
 * evening summary go out, who counts as "due today", the estimated ₹, and
 * reading the owner's reply. Pure (no Supabase import); unit-tested in
 * scripts/owner-tests.ts.
 */

import { canMessageCustomer, type CustomerConsentFields } from "@/lib/consent";
import { isEligibleToday, type OutreachContext } from "@/lib/recommendations/filters";
import { getZonedParts } from "@/lib/dates";
import type { Opportunity, OpportunityType } from "@/lib/opportunities/types";

/** Local-time windows (business time zone). The scheduler ticks every few
 * minutes; each message goes at most once per day (owner_notifications). */
export const MORNING_DIGEST_HOURS = { from: 9, to: 11 } as const;
export const EVENING_SUMMARY_HOURS = { from: 20, to: 22 } as const;

/** Never message more than this many customers from one approval. */
export const MAX_REMINDERS_PER_DIGEST = 300;

export type OwnerSlot = "morning_digest" | "evening_summary";

export function ownerSlotAt(now: Date, timeZone: string): OwnerSlot | null {
  const hour = getZonedParts(now, timeZone).hour;
  if (hour >= MORNING_DIGEST_HOURS.from && hour < MORNING_DIGEST_HOURS.to) return "morning_digest";
  if (hour >= EVENING_SUMMARY_HOURS.from && hour < EVENING_SUMMARY_HOURS.to) return "evening_summary";
  return null;
}

/** The opportunity types a "return reminder" is for. */
export const DUE_OPPORTUNITY_TYPES: OpportunityType[] = ["due_to_return", "service_reminder"];

export interface DueCandidate {
  opportunity: Opportunity;
  customer: CustomerConsentFields & { id: string };
  outreach?: OutreachContext;
  /** Average spend per visit, if known. */
  averageSpend: number | null;
  /** Price of the due service in the price list, if known. */
  servicePrice: number | null;
}

export interface DueCustomer {
  customerId: string;
  estimatedValue: number;
  /** Milestone 6 — identifies the due episode for the hold-back group. */
  lastVisitAt: string | null;
  opportunityType: OpportunityType;
}

/** Customers due today who we may message (consented, not opted out, not
 * contacted too recently, no unanswered reply), with an estimated ₹ each:
 * the due service's price if known, else their average spend per visit. */
export function pickDueCustomers(candidates: DueCandidate[], now: Date): DueCustomer[] {
  return candidates
    .filter((c) => DUE_OPPORTUNITY_TYPES.includes(c.opportunity.type))
    .filter((c) => canMessageCustomer(c.customer))
    .filter((c) => !c.outreach || isEligibleToday(c.opportunity, c.outreach, now))
    .map((c) => ({
      customerId: c.customer.id,
      estimatedValue: Math.max(0, Math.round(c.servicePrice ?? c.averageSpend ?? 0)),
      lastVisitAt: c.opportunity.lastVisitAt ?? null,
      opportunityType: c.opportunity.type,
    }))
    .slice(0, MAX_REMINDERS_PER_DIGEST);
}

export function sumEstimated(due: DueCustomer[]): number {
  return due.reduce((sum, d) => sum + d.estimatedValue, 0);
}

/** "4800" -> "4,800" (Indian grouping) for template values. */
export function formatAmount(n: number): string {
  return Math.round(n).toLocaleString("en-IN");
}

const SEND_WORDS = new Set(["send", "yes", "haan", "han", "ha", "ok", "okay", "bhejo", "bhej do", "भेजो", "भेज दो", "हाँ", "हां", "send reminders", "reminders bhejo", "रिमाइंडर भेजें", "হ্যাঁ", "পাঠান", "পাঠাও", "রিমাইন্ডার পাঠান"]);
const SKIP_WORDS = new Set(["skip", "no", "nahi", "nahin", "not today", "aaj nahi", "नहीं", "आज नहीं", "না", "আজ নয়", "আজ না"]);

/** The owner's answer to the morning digest — a button tap (payload) or a
 * short typed reply. Anything else is ignored. */
export function parseOwnerReply(payload: string | null | undefined, text: string | null | undefined): "send" | "skip" | null {
  if (payload === "DIGEST_SEND") return "send";
  if (payload === "DIGEST_SKIP") return "skip";
  const cleaned = (text ?? "").normalize("NFC").trim().toLowerCase().replace(/[!.?\s]+$/u, "").replace(/\s+/g, " ");
  if (!cleaned || cleaned.length > 25) return null;
  if (SEND_WORDS.has(cleaned)) return "send";
  if (SKIP_WORDS.has(cleaned)) return "skip";
  return null;
}

export function ownerFirstName(ownerName: string | null | undefined, language: "en" | "hi" | "hinglish" | "bn"): string {
  const first = (ownerName ?? "").trim().split(/\s+/)[0];
  return first || (language === "hi" ? "जी" : language === "bn" ? "বন্ধু" : "there");
}
