/**
 * Nightly insight refresh, run from the scheduler tick (/api/automations/run).
 * For each business, once per local day after 2am: full analysis, the data
 * check and the accuracy test, stored in customer_insights /
 * insight_snapshots (migration 0032) so screens open without re-reading
 * every bill. Works with Vercel's daily cron or any external cron: each
 * tick does as many businesses as fit in its time budget, the rest next tick.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { businessDateKey, getBusinessTimeZone, getZonedParts } from "@/lib/dates";
import type { BusinessRow } from "@/types/database";
import { refreshInsightCache } from "./queries";

/** Local hour from which the nightly run may start. */
export const NIGHTLY_FROM_HOUR = 2;
/** Stop starting new businesses after this long in one tick. */
export const NIGHTLY_BUDGET_MS = 40_000;

export interface NightlySummary {
  refreshed: number;
  failed: number;
  remaining: number;
}

export async function runNightlyInsights(admin: SupabaseClient, now: Date = new Date()): Promise<NightlySummary> {
  const started = Date.now();
  const summary: NightlySummary = { refreshed: 0, failed: 0, remaining: 0 };
  const businesses = await fetchAllPages<BusinessRow>((from, to) => admin.from("businesses").select("*").order("id").range(from, to));

  const due: BusinessRow[] = [];
  for (const business of businesses) {
    const timeZone = getBusinessTimeZone(business);
    if (getZonedParts(now, timeZone).hour < NIGHTLY_FROM_HOUR) continue;
    const day = businessDateKey(now, timeZone);
    const { data } = await admin.from("insight_snapshots").select("backtest").eq("business_id", business.id).eq("day", day).maybeSingle();
    if (data && (data as { backtest: unknown }).backtest) continue; // already done today
    due.push(business);
  }

  for (const business of due) {
    if (Date.now() - started > NIGHTLY_BUDGET_MS) {
      summary.remaining++;
      continue;
    }
    try {
      await refreshInsightCache(business, { supabase: admin, now, withBacktest: true });
      summary.refreshed++;
    } catch (err) {
      summary.failed++;
      console.error("[insights] Nightly refresh failed for a business.", err instanceof Error ? err.message : err);
    }
  }
  return summary;
}
