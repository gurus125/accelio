/**
 * Milestone 6 — the money-back estimate, from money_back_report() numbers.
 *
 *   recovered returns = (messaged return rate − held-back return rate)
 *                       × customers messaged
 *   ₹ recovered       = recovered returns × average spend of a messaged
 *                       customer's return visit
 *
 * Always labelled "estimated": it's a comparison of two groups, not a
 * receipt. With few held-back customers the baseline is noisy, so the
 * result carries a confidence flag. Pure (no Supabase import).
 */

export interface MoneyBackCounts {
  messaged_count: number;
  messaged_returned: number;
  messaged_return_amount: number;
  held_back_count: number;
  held_back_returned: number;
  held_back_return_amount: number;
  not_sent_count: number;
}

export interface MoneyBackEstimate {
  messagedRate: number | null; // 0–1
  heldBackRate: number | null;
  /** Percentage points (messaged − held back); can be negative. */
  upliftPoints: number | null;
  /** Extra customers who came back because of reminders (≥ 0). */
  recoveredCustomers: number | null;
  /** Estimated ₹ (≥ 0), null when there's no baseline yet. */
  recoveredAmount: number | null;
  averageReturnValue: number | null;
  confidence: "none" | "low" | "ok";
}

export const MIN_GROUP_SIZE_FOR_CONFIDENCE = 20;

const rate = (returned: number, count: number) => (count > 0 ? returned / count : null);

export function estimateMoneyBack(c: MoneyBackCounts): MoneyBackEstimate {
  const messagedRate = rate(Number(c.messaged_returned), Number(c.messaged_count));
  const heldBackRate = rate(Number(c.held_back_returned), Number(c.held_back_count));
  const averageReturnValue = Number(c.messaged_returned) > 0 ? Number(c.messaged_return_amount) / Number(c.messaged_returned) : null;

  if (messagedRate === null || heldBackRate === null) {
    return { messagedRate, heldBackRate, upliftPoints: null, recoveredCustomers: null, recoveredAmount: null, averageReturnValue, confidence: "none" };
  }
  const uplift = messagedRate - heldBackRate;
  const recoveredCustomers = Math.max(0, uplift * Number(c.messaged_count));
  const recoveredAmount = Math.round(recoveredCustomers * (averageReturnValue ?? 0));
  const confidence =
    Number(c.messaged_count) >= MIN_GROUP_SIZE_FOR_CONFIDENCE && Number(c.held_back_count) >= MIN_GROUP_SIZE_FOR_CONFIDENCE ? "ok" : "low";
  return {
    messagedRate,
    heldBackRate,
    upliftPoints: Math.round(uplift * 1000) / 10,
    recoveredCustomers: Math.round(recoveredCustomers * 10) / 10,
    recoveredAmount,
    averageReturnValue: averageReturnValue === null ? null : Math.round(averageReturnValue),
    confidence,
  };
}
