/**
 * Paying at the counter: split payments (part cash, part UPI, part card)
 * and the UPI QR code with the amount filled in. Pure; money in rupees,
 * checked in paise so nothing is off by a paisa.
 */

export interface SplitAmounts {
  cash: number;
  upi: number;
  card: number;
}

export const SPLIT_PARTS = ["cash", "upi", "card"] as const;
export type SplitPart = (typeof SPLIT_PARTS)[number];

const paise = (rupees: number) => Math.round((Number(rupees) || 0) * 100);

/** Why a split can't be saved, or null when it adds up. */
export function splitProblem(split: SplitAmounts, amountDue: number): string | null {
  const parts = SPLIT_PARTS.map((p) => paise(split[p]));
  if (parts.some((p) => p < 0)) return "Amounts can't be negative.";
  if (parts.filter((p) => p > 0).length < 2) return "A split needs at least two ways of paying. Otherwise pick Cash, UPI or Card.";
  const sum = parts.reduce((a, b) => a + b, 0);
  const due = paise(amountDue);
  if (sum !== due) {
    const diff = (due - sum) / 100;
    return diff > 0 ? `₹${diff.toLocaleString("en-IN")} still to collect.` : `₹${(-diff).toLocaleString("en-IN")} more than the bill.`;
  }
  return null;
}

/**
 * Staff type one part; the rest goes to the next part so they rarely type
 * twice: cash typed → UPI gets the remainder (card stays as it was).
 */
export function fillSplit(current: SplitAmounts, changed: SplitPart, value: number, amountDue: number): SplitAmounts {
  const next: SplitAmounts = { ...current, [changed]: Math.max(0, Number(value) || 0) };
  const target: SplitPart = changed === "cash" ? "upi" : changed === "upi" ? (next.cash > 0 ? "cash" : "card") : "cash";
  const others = SPLIT_PARTS.filter((p) => p !== target).reduce((a, p) => a + paise(next[p]), 0);
  next[target] = Math.max(0, paise(amountDue) - others) / 100;
  return next;
}

/** "name@bank" style UPI id (VPA). */
export function isValidUpiId(value: string | null | undefined): boolean {
  return Boolean(value && /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,64}$/.test(value.trim()));
}

/**
 * The link inside the QR code. Any UPI app opens it with the amount and the
 * salon's name filled in; the customer only confirms and enters their PIN.
 */
export function upiPayLink(input: { upiId: string; payeeName: string; amount: number; note?: string | null }): string {
  const params = new URLSearchParams();
  params.set("pa", input.upiId.trim());
  params.set("pn", input.payeeName.trim().slice(0, 50) || "Salon");
  params.set("am", (paise(input.amount) / 100).toFixed(2));
  params.set("cu", "INR");
  if (input.note) params.set("tn", input.note.slice(0, 50));
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}
