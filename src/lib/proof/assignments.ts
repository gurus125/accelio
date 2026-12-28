/**
 * Milestone 6 — recording hold-back assignments (reminder_assignments).
 * Every place that decides "remind these due customers" asks this first and
 * leaves out the held-back ones; every reminder that goes out is recorded
 * against the customer's open assignment.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { chunk } from "@/lib/supabase/paginate";
import { assignReminderGroup, clampHoldoutPercent, dueEpisodeKey, type ReminderGroup } from "./holdout";
import type { BusinessRow } from "@/types/database";
import { maybeStartFreeMonthClock } from "@/lib/billing/free-month-server";
import { isLegacySegment } from "@/lib/intelligence/signals";

export interface DueEpisode {
  customerId: string;
  lastVisitAt: string | null;
  opportunityType: string | null;
  /** Customer group when assigned (migration 0033), for results per group. */
  segment?: string | null;
}

/** customerId -> group for these due customers. With `record`, assignments
 * seen for the first time are stored (the stored group always wins, so a
 * later change of the hold-back % never flips an existing assignment). */
export async function assignDueGroups(
  business: Pick<BusinessRow, "id" | "holdout_percent">,
  due: DueEpisode[],
  supabase: SupabaseClient,
  options: { record?: boolean; now?: Date } = {}
): Promise<Map<string, ReminderGroup>> {
  const percent = clampHoldoutPercent(business.holdout_percent);
  const groups = new Map<string, ReminderGroup>();
  const byEpisode = new Map<string, DueEpisode & { key: string; group: ReminderGroup }>();
  for (const d of due) {
    const key = dueEpisodeKey(d.customerId, d.lastVisitAt);
    const group = assignReminderGroup(business.id, key, percent);
    byEpisode.set(key, { ...d, key, group });
    groups.set(d.customerId, group);
  }
  if (byEpisode.size === 0) return groups;

  try {
    // Stored assignments win.
    for (const keys of chunk(Array.from(byEpisode.keys()), 150)) {
      const { data, error } = await supabase
        .from("reminder_assignments")
        .select("customer_id, group_name")
        .eq("business_id", business.id)
        .in("episode_key", keys);
      if (error) throw new Error(error.message);
      for (const row of data ?? []) groups.set(row.customer_id as string, row.group_name as ReminderGroup);
    }
    if (options.record) {
      const at = (options.now ?? new Date()).toISOString();
      const rows = Array.from(byEpisode.values()).map((e) => ({
        business_id: business.id,
        customer_id: e.customerId,
        episode_key: e.key,
        group_name: groups.get(e.customerId) ?? e.group,
        opportunity_type: e.opportunityType,
        holdout_percent: percent,
        assigned_at: at,
        segment: e.segment ?? null,
      }));
      for (const part of chunk(rows, 200)) {
        let { error } = await supabase.from("reminder_assignments").upsert(part, { onConflict: "business_id,episode_key", ignoreDuplicates: true });
        // Before migration 0048 the database only accepts the older group names: save the day-one groups without a group, keep the rest.
        if (error && /segment/.test(error.message) && part.some((row) => row.segment && !isLegacySegment(row.segment))) {
          ({ error } = await supabase
            .from("reminder_assignments")
            .upsert(part.map((row) => (row.segment && !isLegacySegment(row.segment) ? { ...row, segment: null } : row)), { onConflict: "business_id,episode_key", ignoreDuplicates: true }));
        }
        // Before migration 0033 there's no segment column: save without it.
        if (error && /segment/.test(error.message)) {
          ({ error } = await supabase
            .from("reminder_assignments")
            .upsert(part.map(({ segment: _segment, ...rest }) => rest), { onConflict: "business_id,episode_key", ignoreDuplicates: true }));
        }
        if (error) throw new Error(error.message);
      }
    }
  } catch (err) {
    // Table only exists once migration 0024 is applied: then nobody is held
    // back (never silently drop reminders because of a missing table).
    console.error("[proof] Hold-back assignments unavailable.", err instanceof Error ? err.message : err);
    return new Map(due.map((d) => [d.customerId, "messaged" as ReminderGroup]));
  }
  return groups;
}

/** Marks the customer's open 'messaged' assignment as actually reminded. */
export async function markReminderSent(businessId: string, customerId: string, at: Date, supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase
    .from("reminder_assignments")
    .update({ messaged_at: at.toISOString() })
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .eq("group_name", "messaged")
    .is("messaged_at", null)
    .lte("assigned_at", at.toISOString());
  if (error) console.error("[proof] Couldn't record reminder on assignment.", error.message);
  // The first reminder starts the salon's free month (if it's armed and waiting).
  await maybeStartFreeMonthClock(businessId, at);
}

/** True when the customer is held back for their current due episode. */
export async function isCurrentlyHeldBack(businessId: string, customerId: string, supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase
    .from("reminder_assignments")
    .select("group_name")
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .order("assigned_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return false;
  return data?.group_name === "held_back";
}
