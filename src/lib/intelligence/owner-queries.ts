/**
 * Bills by day for the unusual-day check (cash vs usual, discounts vs usual).
 * RLS scopes reads to the member's business; the scheduler passes the
 * service-role client.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import type { BusinessRow } from "@/types/database";
import { unusualDay, type BillDay, type UnusualAlert } from "./owner";

export async function loadBillDays(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date(), days = 63): Promise<BillDay[]> {
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const since = zonedTimeToUtc(addDaysToDateKey(today, -days), "00:00", timeZone).toISOString();
  const rows = await fetchAllPages<{ billed_at: string; total: number | string; discount: number | string; payment_mode: string; paid_cash?: number | string | null }>((from, to) =>
    supabase
      .from("bills")
      .select("billed_at, total, discount, payment_mode, paid_cash")
      .eq("business_id", business.id)
      .is("voided_at", null)
      .gte("billed_at", since)
      .order("billed_at")
      .range(from, to)
  ).catch(() => []);
  const byDay = new Map<string, BillDay>();
  for (const r of rows) {
    const date = businessDateKey(new Date(r.billed_at), timeZone);
    const d = byDay.get(date) ?? { date, total: 0, cash: 0, discount: 0, bills: 0 };
    const total = Number(r.total) || 0;
    d.total += total;
    d.discount += Number(r.discount) || 0;
    if (r.payment_mode === "cash") d.cash += total;
    else if (r.payment_mode === "split") d.cash += Number(r.paid_cash) || 0;
    d.bills++;
    byDay.set(date, d);
  }
  return Array.from(byDay.values()).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Unusual things about today (so far) and yesterday. */
export async function loadUnusualAlerts(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<UnusualAlert[]> {
  const days = await loadBillDays(business, supabase, now);
  const today = businessDateKey(now, getBusinessTimeZone(business));
  return [...unusualDay(days, addDaysToDateKey(today, -1)), ...unusualDay(days, today).filter((a) => a.kind !== "low_sales")];
}
