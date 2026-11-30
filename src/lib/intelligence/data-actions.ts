"use server";

/**
 * Data check: the owner's one-time fixes. "hair cut", "Hair-cut" -> "Haircut",
 * or "RICA FL" -> "Waxing". Saved as service aliases (migration 0032); the
 * engine applies them to every visit, so nothing in the bills is rewritten.
 */

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { normalizeServiceName } from "./knowledge";
import { invalidateInsightCache } from "./queries";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

export async function saveServiceAliases(pairs: { alias: string; serviceName: string }[]): Promise<Result<{ saved: number }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  const rows = (pairs ?? [])
    .map((p) => ({ alias: normalizeServiceName(String(p.alias ?? "")), service_name: String(p.serviceName ?? "").trim().slice(0, 120) }))
    .filter((r) => r.alias && r.service_name && r.alias !== normalizeServiceName(r.service_name))
    .slice(0, 100)
    .map((r) => ({ ...r, alias: r.alias.slice(0, 120), business_id: business.id }));
  if (rows.length === 0) return { error: "Nothing to save." };

  const supabase = createClient();
  const { error } = await supabase.from("service_aliases").upsert(rows, { onConflict: "business_id,alias" });
  if (error) {
    console.error("[data-check] Couldn't save aliases.", error.message);
    return { error: "Couldn't save. Is migration 0032 applied?" };
  }
  await invalidateInsightCache(business.id, supabase);
  revalidatePath("/insights/data-check");
  revalidatePath("/insights");
  return { saved: rows.length };
}

export async function deleteServiceAlias(id: string): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  const supabase = createClient();
  const { error } = await supabase.from("service_aliases").delete().eq("business_id", business.id).eq("id", id);
  if (error) return { error: "Couldn't remove it. Please try again." };
  await invalidateInsightCache(business.id, supabase);
  revalidatePath("/insights/data-check");
  return {};
}
