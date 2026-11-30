"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlanId, type PlanId } from "./plans";
import { billingTestModeOn } from "./test-mode-config";

/**
 * Test mode only (BILLING_TEST_MODE=on, no live Razorpay key): put the
 * owner's own business on a plan without payment. Refused otherwise.
 */
export async function switchPlanForTesting(planId: string): Promise<{ error?: string }> {
  if (!billingTestModeOn()) return { error: "Test mode is off." };
  let membership;
  try {
    membership = await requireOwner();
  } catch {
    return { error: "Only the business owner can change the plan." };
  }
  if (!isPlanId(planId)) return { error: "That plan doesn't exist." };
  const now = new Date();
  const paid = (planId as PlanId) !== "free";
  const { error } = await createAdminClient()
    .from("subscriptions")
    .update({
      plan_id: planId,
      status: "active",
      current_period_start: paid ? now.toISOString() : null,
      current_period_end: paid ? new Date(now.getTime() + 365 * 86_400_000).toISOString() : null,
      trial_started_at: null,
      trial_ends_at: null,
      cancel_at_period_end: false,
      cancelled_at: null,
      downgrade_to_plan_id: null,
      updated_at: now.toISOString(),
    })
    .eq("business_id", membership.business.id);
  if (error) {
    console.error("[billing] Test-mode plan switch failed.", error.message);
    return { error: "Couldn't switch the plan." };
  }
  console.warn(`[billing] TEST MODE: business ${membership.business.id} switched to ${planId} without payment.`);
  revalidatePath("/", "layout");
  return {};
}
