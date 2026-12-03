"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { parseMonthlyTarget } from "./monthly";

/** Settings → Monthly target (owner only). An empty value removes the target. */
export async function saveMonthlyTarget(input: string): Promise<{ error?: string; target?: number | null }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  const target = parseMonthlyTarget(input);
  if (target === "invalid") return { error: "Type the target in rupees, e.g. 200000 or 2 lakh (at least ₹1,000)." };
  const { error } = await createClient().from("businesses").update({ monthly_target: target }).eq("id", business.id);
  if (error) return { error: "Couldn't save (is migration 0044 applied?)." };
  revalidatePath("/settings");
  revalidatePath("/insights");
  revalidatePath("/dashboard");
  return { target };
}
