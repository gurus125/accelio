"use server";

/**
 * The owner corrects Accelio about one customer: "moved away", "don't
 * remind", "pause for 30 days", "comes less often". Stored in
 * customer_overrides (migration 0034) and applied on every run.
 */

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import type { CustomerOverride } from "./engine";
import { refreshCustomerInsight } from "./queries";

type Result = { error?: string };
const KINDS: CustomerOverride["kind"][] = ["moved_away", "do_not_remind", "pause", "comes_less_often"];

export async function setCustomerOverride(customerId: string, kind: CustomerOverride["kind"], pauseDays = 30): Promise<Result> {
  let membership;
  try {
    membership = await requireOwner();
  } catch {
    return { error: "Only the business owner can do that." };
  }
  if (!KINDS.includes(kind)) return { error: "Unknown choice." };
  const business = membership.business;
  const supabase = createClient();
  const today = businessDateKey(new Date(), getBusinessTimeZone(business));
  const days = Math.min(365, Math.max(1, Math.round(pauseDays)));
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase.from("customer_overrides").upsert(
    {
      business_id: business.id,
      customer_id: customerId,
      kind,
      until: kind === "pause" ? addDaysToDateKey(today, days) : null,
      created_by: auth.user?.id ?? null,
      created_at: new Date().toISOString(),
    },
    { onConflict: "business_id,customer_id" }
  );
  if (error) {
    console.error("[overrides] Couldn't save.", error.message);
    return { error: "Couldn't save. Is migration 0034 applied?" };
  }
  await refreshCustomerInsight(business, customerId, supabase);
  revalidatePath(`/customers/${customerId}`);
  revalidatePath("/insights");
  return {};
}

export async function clearCustomerOverride(customerId: string): Promise<Result> {
  let membership;
  try {
    membership = await requireOwner();
  } catch {
    return { error: "Only the business owner can do that." };
  }
  const supabase = createClient();
  const { error } = await supabase.from("customer_overrides").delete().eq("business_id", membership.business.id).eq("customer_id", customerId);
  if (error) return { error: "Couldn't undo. Please try again." };
  await refreshCustomerInsight(membership.business, customerId, supabase);
  revalidatePath(`/customers/${customerId}`);
  return {};
}
