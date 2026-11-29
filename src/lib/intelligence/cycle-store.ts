import type { SupabaseClient } from "@supabase/supabase-js";
import type { LearnedCycle } from "./engine";

interface CycleStatRow {
  service_key: string;
  label: string;
  standard_days: number | null;
  owner_days: number | null;
  salon_days: number | null;
  customers_measured: number;
}

/**
 * Saves a salon's learned cycles (migration 0027). Best effort: if the
 * table isn't there yet or the write fails, insights still work, the
 * counter just uses standard cycles.
 */
export async function saveLearnedCycles(supabase: SupabaseClient, businessId: string, cycles: LearnedCycle[]): Promise<void> {
  if (cycles.length === 0) return;
  const now = new Date().toISOString();
  const rows = cycles.slice(0, 500).map((c) => ({
    business_id: businessId,
    service_key: c.key.slice(0, 120),
    label: (c.label || c.key).slice(0, 120),
    standard_days: c.standardDays,
    owner_days: c.ownerDays,
    salon_days: c.salonDays,
    customers_measured: c.customersMeasured,
    computed_at: now,
  }));
  const { error } = await supabase.from("service_cycle_stats").upsert(rows, { onConflict: "business_id,service_key" });
  if (error) console.warn("[intelligence] Couldn't save learned cycles:", error.message);
}

/** The salon's saved learned cycles, keyed by service key (empty if none / not migrated). */
export async function loadLearnedCycles(supabase: SupabaseClient, businessId: string): Promise<Map<string, LearnedCycle>> {
  const { data, error } = await supabase
    .from("service_cycle_stats")
    .select("service_key, label, standard_days, owner_days, salon_days, customers_measured")
    .eq("business_id", businessId)
    .limit(500);
  const map = new Map<string, LearnedCycle>();
  if (error || !data) return map;
  for (const r of data as CycleStatRow[]) {
    map.set(r.service_key, {
      key: r.service_key,
      label: r.label,
      standardDays: r.standard_days,
      ownerDays: r.owner_days,
      salonDays: r.salon_days,
      customersMeasured: r.customers_measured,
    });
  }
  return map;
}
