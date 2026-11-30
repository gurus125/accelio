"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SubscriptionRow } from "@/types/database";
import { armFreeMonth, freeMonthPhase } from "./free-month";
import { numberAlreadyClaimed } from "./free-month-server";

/** "Start my free month": Growth features; the 30 days start with the first reminder. */
export async function startFreeMonth(): Promise<{ error?: string }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: "Billing isn't set up on this server yet." };
  }
  const { data: sub } = await admin.from("subscriptions").select("*").eq("business_id", business.id).maybeSingle();
  if (freeMonthPhase(sub as SubscriptionRow | null) !== "available") return { error: "Your free month has already been used." };
  if (await numberAlreadyClaimed(business.id, admin)) return { error: "This WhatsApp number already had a free month with another salon." };
  const { error } = await admin.from("subscriptions").update(armFreeMonth()).eq("business_id", business.id);
  if (error) {
    console.error("[free-month] Couldn't start.", error.message);
    return { error: "Couldn't start it. Is migration 0036 applied?" };
  }
  revalidatePath("/", "layout");
  return {};
}
