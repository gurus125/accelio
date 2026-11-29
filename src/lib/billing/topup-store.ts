/**
 * Server-only top-up writes. Deliberately NOT a "use server" file: every
 * export of a "use server" module can be called from the browser, and
 * marking a top-up paid must only ever happen after a verified Razorpay
 * signature (topups.ts verifyTopUp) or a verified webhook.
 */
import { createAdminClient } from "@/lib/supabase/admin";

/** Marks a top-up paid (idempotent). With businessId, only that business's row. */
export async function markTopUpPaid(orderId: string, paymentId: string | null, businessId?: string): Promise<boolean> {
  const admin = createAdminClient();
  let query = admin
    .from("whatsapp_topups")
    .update({ status: "paid", razorpay_payment_id: paymentId, paid_at: new Date().toISOString() })
    .eq("razorpay_order_id", orderId)
    .eq("status", "pending");
  if (businessId) query = query.eq("business_id", businessId);
  const { data, error } = await query.select("id");
  if (error) return false;
  if ((data ?? []).length > 0) return true;
  // Already paid (e.g. the webhook got there first) also counts as success.
  const { data: existing } = await admin.from("whatsapp_topups").select("id, status, business_id").eq("razorpay_order_id", orderId).maybeSingle();
  const row = existing as { status: string; business_id: string } | null;
  return Boolean(row && row.status === "paid" && (!businessId || row.business_id === businessId));
}
