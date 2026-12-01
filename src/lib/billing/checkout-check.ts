/**
 * Decides what a finished Razorpay checkout really bought, from Razorpay's
 * own copy of the subscription, never from what the browser says.
 *
 * Pure (no Supabase / network) so it can be unit-tested.
 */
import type { PlanId } from "./plans";

export interface FetchedSubscription {
  id: string;
  status: string;
  plan_id: string;
  notes?: Record<string, unknown> | null;
}

export type CheckoutCheck = { ok: true; planId: PlanId } | { ok: false; reason: string };

/** Razorpay statuses that mean the first payment went through. */
const PAID_STATUSES = new Set(["active", "authenticated"]);

export function checkPaidSubscription(
  sub: FetchedSubscription | null,
  expected: { subscriptionId: string; businessId: string; razorpayPlanIds: Partial<Record<PlanId, string>> }
): CheckoutCheck {
  if (!sub) return { ok: false, reason: "subscription not found at Razorpay" };
  if (sub.id !== expected.subscriptionId) return { ok: false, reason: "subscription id mismatch" };
  const notedBusiness = typeof sub.notes?.business_id === "string" ? sub.notes.business_id : null;
  if (notedBusiness !== expected.businessId) return { ok: false, reason: "subscription belongs to another business" };
  if (!PAID_STATUSES.has(sub.status)) return { ok: false, reason: `subscription status is ${sub.status}` };
  const match = (Object.entries(expected.razorpayPlanIds) as [PlanId, string | undefined][]).find(
    ([, razorpayPlanId]) => Boolean(razorpayPlanId) && razorpayPlanId === sub.plan_id
  );
  if (!match) return { ok: false, reason: "unknown Razorpay plan" };
  return { ok: true, planId: match[0] };
}
