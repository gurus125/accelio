"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth/access";
import { MAX_HOLDOUT_PERCENT } from "./holdout";

/** Milestone 6 — owner sets the hold-back share (0–50%). Only affects due
 * customers assigned from now on; existing assignments never change. */
export async function saveHoldoutPercent(percent: number): Promise<{ error?: string }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Only the business owner can do that." };
  }
  const value = Math.round(Number(percent));
  if (!Number.isFinite(value) || value < 0 || value > MAX_HOLDOUT_PERCENT) return { error: `Choose between 0% and ${MAX_HOLDOUT_PERCENT}%.` };
  const { error } = await createClient().from("businesses").update({ holdout_percent: value }).eq("id", business.id);
  if (error) return { error: "Couldn't save. Please try again." };
  revalidatePath("/reports/money-back");
  return {};
}
