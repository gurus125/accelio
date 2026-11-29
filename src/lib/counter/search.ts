/**
 * Milestone 3 — what the counter search box is looking for. Digits search
 * by phone once 4 are typed; letters search by name once 2 are typed.
 * Pure (no Supabase import).
 */

export type CounterQuery = { kind: "phone"; digits: string } | { kind: "name"; text: string } | null;

export const MIN_PHONE_DIGITS = 4;
export const MIN_NAME_CHARS = 2;

export function parseCounterQuery(raw: string): CounterQuery {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[\d\s+\-()]+$/.test(trimmed)) {
    let digits = trimmed.replace(/\D/g, "");
    if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    return digits.length >= MIN_PHONE_DIGITS ? { kind: "phone", digits: digits.slice(0, 10) } : null;
  }
  const text = trimmed.replace(/[%_\\,()]/g, " ").replace(/\s+/g, " ").trim();
  return text.length >= MIN_NAME_CHARS ? { kind: "name", text: text.slice(0, 40) } : null;
}
