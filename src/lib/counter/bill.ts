/**
 * Milestone 3 — bill arithmetic. All money is handled in whole paise
 * internally so totals never drift by a paisa. Pure (no Supabase import).
 */

export const PAYMENT_MODES = ["cash", "upi", "card"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/** How a saved bill was paid: one way, or split across several. */
export type BillPaymentMode = PaymentMode | "split";

export const PAYMENT_MODE_LABELS: Record<BillPaymentMode, string> = {
  cash: "Cash / नकद",
  upi: "UPI",
  card: "Card / कार्ड",
  split: "Split / बांटकर",
};

export interface BillLineInput {
  unitPrice: number; // rupees
  quantity: number;
}

export type DiscountInput = { type: "amount"; value: number } | { type: "percent"; value: number };

export interface BillTotals {
  subtotal: number; // rupees, 2dp
  discount: number;
  total: number;
  /** Each line's total after its proportional share of the discount — sums
   * exactly to `total`. Recorded as the visit amount per service. */
  lineNet: number[];
  lineTotals: number[];
}

const toPaise = (rupees: number) => Math.round((Number.isFinite(rupees) ? rupees : 0) * 100);
const toRupees = (paise: number) => paise / 100;

export function computeBill(lines: BillLineInput[], discount: DiscountInput | null = null): BillTotals {
  const linePaise = lines.map((l) => Math.max(0, toPaise(l.unitPrice)) * Math.max(1, Math.floor(l.quantity || 1)));
  const subtotal = linePaise.reduce((a, b) => a + b, 0);

  let discountPaise = 0;
  if (discount) {
    discountPaise =
      discount.type === "percent"
        ? Math.round((subtotal * Math.min(100, Math.max(0, discount.value))) / 100)
        : toPaise(Math.max(0, discount.value));
  }
  discountPaise = Math.min(discountPaise, subtotal);
  const total = subtotal - discountPaise;

  // Split the discount across lines in proportion to their value; the
  // largest line absorbs any rounding remainder so the parts add up.
  const net = linePaise.map((p) => (subtotal === 0 ? 0 : Math.floor((p * total) / subtotal)));
  const remainder = total - net.reduce((a, b) => a + b, 0);
  if (net.length > 0 && remainder !== 0) {
    const largest = linePaise.indexOf(Math.max(...linePaise));
    net[largest] += remainder;
  }

  return {
    subtotal: toRupees(subtotal),
    discount: toRupees(discountPaise),
    total: toRupees(total),
    lineNet: net.map(toRupees),
    lineTotals: linePaise.map(toRupees),
  };
}

export function isPaymentMode(value: unknown): value is PaymentMode {
  return typeof value === "string" && (PAYMENT_MODES as readonly string[]).includes(value);
}

export function isBillPaymentMode(value: unknown): value is BillPaymentMode {
  return value === "split" || isPaymentMode(value);
}
