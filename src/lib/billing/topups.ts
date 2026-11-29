"use server";

/**
 * WhatsApp top-ups (paid plans): buy extra messages for this billing month.
 * 1. startTopUp creates a Razorpay order and a pending row (server only).
 * 2. The browser opens Razorpay Checkout for that order.
 * 3. verifyTopUp checks Razorpay's signature and marks the row paid.
 *    The order.paid webhook does the same if the browser step is lost.
 * Rows are written with the service role only (no browser policies).
 */

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBillingSnapshotForBusiness } from "./subscription";
import { getTopUpPack } from "./plans";
import { isRazorpayConfigured, razorpayPublicKeyId } from "./config";
import { createRazorpayOrder, verifyOrderCheckoutSignature } from "./razorpay";
import { markTopUpPaid } from "./topup-store";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

export async function startTopUp(packId: string): Promise<Result<{ orderId: string; amountPaise: number; razorpayKeyId: string; messages: number }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can buy top-ups." };
  }
  const pack = getTopUpPack(packId);
  if (!pack) return { error: "Choose a top-up pack." };
  if (!isRazorpayConfigured || !razorpayPublicKeyId) return { error: "Payments aren't set up yet." };

  const snapshot = await getBillingSnapshotForBusiness(business.id);
  if (!snapshot || !snapshot.isInGoodStanding) return { error: "Your subscription needs attention first. See Billing." };
  if (snapshot.plan.id === "free") return { error: "Top-ups are for Starter and Growth plans. Upgrade first." };

  const order = await createRazorpayOrder({
    amountPaise: pack.pricePaise,
    receipt: `topup_${Date.now()}`,
    notes: { business_id: business.id, kind: "whatsapp_topup", pack_id: pack.id },
  });
  if (!order.ok) return { error: order.error };

  const { error } = await createAdminClient().from("whatsapp_topups").insert({
    business_id: business.id,
    pack_id: pack.id,
    messages: pack.messages,
    amount_paise: pack.pricePaise,
    status: "pending",
    razorpay_order_id: order.data.id,
  });
  if (error) return { error: "Couldn't start the top-up (is migration 0030 applied?)." };
  return { orderId: order.data.id, amountPaise: pack.pricePaise, razorpayKeyId: razorpayPublicKeyId, messages: pack.messages };
}

export async function verifyTopUp(input: { orderId: string; paymentId: string; signature: string }): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  if (!verifyOrderCheckoutSignature(input)) return { error: "We couldn't verify that payment. If money was taken, contact support." };
  const marked = await markTopUpPaid(input.orderId, input.paymentId, business.id);
  if (!marked) return { error: "We couldn't find that top-up. If money was taken, contact support." };
  revalidatePath("/billing");
  return {};
}
