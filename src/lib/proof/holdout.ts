/**
 * Milestone 6 — the hold-back group.
 *
 * To prove reminders bring customers back, a fixed share of due customers
 * (default 20%) is deliberately NOT sent a reminder. Their return rate is
 * the baseline; the difference in the messaged group's return rate is what
 * Accelio recovered.
 *
 * Assignment is per "due episode": a customer who is due after a given
 * last visit. It is random but deterministic (a hash of business +
 * customer + episode), so every scheduler tick, page and the digest agree
 * on the same answer without coordination, and it's stored the first time
 * it's seen (reminder_assignments) so the report has a record.
 *
 * Pure (no Supabase import); unit-tested in scripts/proof-tests.ts.
 */

export const DEFAULT_HOLDOUT_PERCENT = 20;
export const MAX_HOLDOUT_PERCENT = 50;

export type ReminderGroup = "messaged" | "held_back";

/** One due episode = this customer, due again after this last visit. */
export function dueEpisodeKey(customerId: string, lastVisitAt: string | null): string {
  return `${customerId}:${(lastVisitAt ?? "none").slice(0, 10)}`;
}

/** FNV-1a 32-bit — small, fast, well spread; plenty for a 0–99 bucket. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** 0–99, stable for the same business + episode. */
export function holdoutBucket(businessId: string, episodeKey: string): number {
  return fnv1a(`${businessId}|${episodeKey}`) % 100;
}

export function clampHoldoutPercent(value: number | null | undefined): number {
  const n = Math.round(Number(value ?? DEFAULT_HOLDOUT_PERCENT));
  if (!Number.isFinite(n)) return DEFAULT_HOLDOUT_PERCENT;
  return Math.min(MAX_HOLDOUT_PERCENT, Math.max(0, n));
}

export function assignReminderGroup(businessId: string, episodeKey: string, holdoutPercent: number): ReminderGroup {
  return holdoutBucket(businessId, episodeKey) < clampHoldoutPercent(holdoutPercent) ? "held_back" : "messaged";
}
