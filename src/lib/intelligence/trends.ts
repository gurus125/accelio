/**
 * "Slipping customers: 14 last week -> 9 this week", from the daily
 * insight snapshots. Pure.
 */

import { addDaysToDateKey } from "@/lib/dates";
import type { InsightSnapshotRow } from "./cache";

export interface TrendLine {
  label: string;
  lastWeek: string;
  thisWeek: string;
  /** true = moving the right way, false = wrong way, null = flat. */
  better: boolean | null;
}

type Snap = Pick<InsightSnapshotRow, "day" | "status_counts" | "monthly_at_risk" | "retention_score">;

/** The snapshot closest to (on or before) a date, within 3 days. */
function snapshotNear(history: Snap[], day: string): Snap | null {
  let best: Snap | null = null;
  for (const s of history) {
    if (s.day > day || s.day < addDaysToDateKey(day, -3)) continue;
    if (!best || s.day > best.day) best = s;
  }
  return best;
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Compares the newest snapshot with the one about 7 days before it. Null until both exist. */
export function weekOverWeek(history: Snap[]): TrendLine[] | null {
  if (history.length < 2) return null;
  const newest = [...history].sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const before = snapshotNear(history, addDaysToDateKey(newest.day, -7));
  if (!before) return null;
  const slipping = (s: Snap) => (s.status_counts?.slipping ?? 0) + (s.status_counts?.overdue ?? 0);
  const lines: TrendLine[] = [];
  const a = slipping(before);
  const b = slipping(newest);
  lines.push({ label: "Overdue or slipping", lastWeek: String(a), thisWeek: String(b), better: a === b ? null : b < a });
  const ra = Number(before.monthly_at_risk ?? 0);
  const rb = Number(newest.monthly_at_risk ?? 0);
  lines.push({ label: "₹ a month at risk", lastWeek: rupees(ra), thisWeek: rupees(rb), better: Math.round(ra) === Math.round(rb) ? null : rb < ra });
  if (before.retention_score != null && newest.retention_score != null) {
    const pa = Math.round(before.retention_score * 100);
    const pb = Math.round(newest.retention_score * 100);
    lines.push({ label: "Regulars still coming", lastWeek: `${pa}%`, thisWeek: `${pb}%`, better: pa === pb ? null : pb > pa });
  }
  return lines;
}
