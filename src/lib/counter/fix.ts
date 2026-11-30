/**
 * Fixing a wrong bill: staff can cancel a bill within 10 minutes of saving it
 * and bill again (the owner within 24 hours). Pure.
 */

export const STAFF_FIX_MINUTES = 10;

export const FIX_REASONS = [
  { id: "service", label: "Wrong service / गलत सर्विस" },
  { id: "price", label: "Wrong price / गलत दाम" },
  { id: "customer", label: "Wrong customer / गलत ग्राहक" },
  { id: "payment", label: "Wrong payment / गलत पेमेंट" },
] as const;
export type FixReason = (typeof FIX_REASONS)[number]["id"];

export const FIX_REASON_TEXT: Record<FixReason, string> = {
  service: "Wrong service",
  price: "Wrong price",
  customer: "Wrong customer",
  payment: "Wrong payment",
};

/** Whole minutes left for staff to fix a bill saved at `savedAt` (0 = too late). */
export function fixMinutesLeft(savedAt: string | null | undefined, now: Date = new Date()): number {
  if (!savedAt) return 0;
  const left = STAFF_FIX_MINUTES * 60_000 - (now.getTime() - new Date(savedAt).getTime());
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}
