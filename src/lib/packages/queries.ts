import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { PackageRow } from "@/types/database";
import type { HeldPackage } from "./packages";

export async function listPackages(businessId: string, includeInactive = false, supabase: SupabaseClient = createClient()): Promise<PackageRow[]> {
  let q = supabase.from("packages").select("*").eq("business_id", businessId).order("created_at");
  if (!includeInactive) q = q.eq("active", true);
  const { data, error } = await q.limit(200);
  if (error) return []; // table exists once migration 0042 is applied
  return (data ?? []) as PackageRow[];
}

/** A customer's packages that can still be used (active, not expired), with sessions left. */
export async function listHeldPackages(supabase: SupabaseClient, businessId: string, customerId: string, now: Date = new Date()): Promise<HeldPackage[]> {
  const { data, error } = await supabase
    .from("customer_packages")
    .select("id, name, expires_at, customer_package_items(service_name, remaining, total)")
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .eq("status", "active")
    .gt("expires_at", now.toISOString())
    .order("expires_at")
    .limit(20);
  if (error) return [];
  return ((data ?? []) as { id: string; name: string; expires_at: string; customer_package_items: { service_name: string; remaining: number; total: number }[] | null }[]).map((p) => ({
    id: p.id,
    name: p.name,
    expiresAt: p.expires_at,
    items: (p.customer_package_items ?? []).map((i) => ({ serviceName: i.service_name, remaining: Number(i.remaining), total: Number(i.total) })),
  }));
}
