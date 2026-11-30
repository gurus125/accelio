/**
 * GST on a salon bill, turned into an invoice document. Pure; money in
 * paise (integers) so totals always add up.
 *
 *  - Regular GST salon: a tax invoice. Each line's GST rate comes from the
 *    service (or the salon's default, 5% for salon services, confirm with a
 *    CA). Prices usually already include GST, so the tax is taken out of the
 *    price; otherwise it's added on top.
 *  - Same state as the customer (the usual case, a walk-in): CGST + SGST,
 *    half each. A business customer from another state (their GSTIN says
 *    so): IGST.
 *  - Composition salon: a bill of supply with no tax shown.
 */

import { matchService, type ServiceCategory } from "@/lib/intelligence/knowledge";
import { DEFAULT_STATE_CODE, normalizeGstin, stateName, stateOfGstin } from "./gstin";

export type GstMode = "none" | "composition" | "regular";
export type GstRate = 0 | 5 | 12 | 18 | 28;
export const GST_RATES: GstRate[] = [0, 5, 12, 18, 28];

/** Salon and barber services: 5% (without input tax credit) from 22 Sep 2025, per our reading. Confirm with a CA. */
export const DEFAULT_SALON_RATE: GstRate = 5;

/** SAC codes: 999721 hairdressing and barbers' services; 999722 cosmetic treatment, manicure and pedicure. */
export const SAC_HAIR = "999721";
export const SAC_BEAUTY = "999722";

const HAIR_CATEGORIES: ServiceCategory[] = ["hair", "beard", "colour", "treatment"];

export function defaultSac(serviceName: string): string {
  const known = matchService(serviceName);
  return known && HAIR_CATEGORIES.includes(known.category) ? SAC_HAIR : SAC_BEAUTY;
}

export const COMPOSITION_NOTE = "Composition taxable person, not eligible to collect tax on supplies.";

export interface SupplierDetails {
  name: string;
  legalName: string;
  gstin: string | null;
  address: string;
  stateCode: string;
  phone?: string | null;
}

export interface InvoiceLineInput {
  name: string;
  quantity: number;
  /** What the customer paid for this line after its share of the bill discount, ₹. */
  netAmount: number;
  rate?: number | null;
  sac?: string | null;
}

export interface InvoiceLine {
  name: string;
  sac: string;
  quantity: number;
  rate: number;
  /** Paise. */
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface InvoiceDoc {
  kind: "tax_invoice" | "bill_of_supply";
  fy: string;
  supplier: SupplierDetails;
  customer_id: string | null;
  customer_name: string | null;
  customer_gstin: string | null;
  place_of_supply: string;
  lines: InvoiceLine[];
  /** ₹ (2 decimals), as stored. */
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
}

export interface BuildInvoiceInput {
  mode: Exclude<GstMode, "none">;
  supplier: SupplierDetails;
  pricesIncludeTax: boolean;
  defaultRate: number;
  lines: InvoiceLineInput[];
  customerId?: string | null;
  customerName?: string | null;
  customerGstin?: string | null;
  /** Business date of the bill (for the financial year). */
  date: string;
}

const toPaise = (rupees: number) => Math.round(rupees * 100);
const toRupees = (paise: number) => Math.round(paise) / 100;

/** "2026-11-30" -> "26-27" (April to March). */
export function financialYear(dateKey: string): string {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Splits a line amount into taxable value and tax (paise), inclusive or exclusive of GST. */
export function splitTax(amountPaise: number, rate: number, inclusive: boolean): { taxable: number; tax: number } {
  if (rate <= 0) return { taxable: amountPaise, tax: 0 };
  if (inclusive) {
    const taxable = Math.round((amountPaise * 100) / (100 + rate));
    return { taxable, tax: amountPaise - taxable };
  }
  return { taxable: amountPaise, tax: Math.round((amountPaise * rate) / 100) };
}

export function buildInvoice(input: BuildInvoiceInput): InvoiceDoc {
  const gstin = input.customerGstin ? normalizeGstin(input.customerGstin) : null;
  const supplierState = input.supplier.stateCode || DEFAULT_STATE_CODE;
  // Walk-in customers are served in the salon's state; a business customer's GSTIN says where they are.
  const placeOfSupply = (gstin && stateOfGstin(gstin)) || supplierState;
  const interState = placeOfSupply !== supplierState;
  const composition = input.mode === "composition";

  const lines: InvoiceLine[] = input.lines.map((l) => {
    const amount = toPaise(l.netAmount);
    const rate = composition ? 0 : Number(l.rate ?? input.defaultRate);
    const { taxable, tax } = splitTax(amount, rate, composition ? true : input.pricesIncludeTax);
    const half = Math.floor(tax / 2);
    return {
      name: l.name,
      sac: l.sac || defaultSac(l.name),
      quantity: l.quantity,
      rate,
      taxable,
      cgst: interState ? 0 : half,
      sgst: interState ? 0 : tax - half,
      igst: interState ? tax : 0,
      total: taxable + tax,
    };
  });
  const sum = (f: (l: InvoiceLine) => number) => lines.reduce((a, l) => a + f(l), 0);
  return {
    kind: composition ? "bill_of_supply" : "tax_invoice",
    fy: financialYear(input.date),
    supplier: input.supplier,
    customer_id: input.customerId ?? null,
    customer_name: input.customerName?.trim() || null,
    customer_gstin: gstin,
    place_of_supply: placeOfSupply,
    lines,
    taxable_total: toRupees(sum((l) => l.taxable)),
    cgst_total: toRupees(sum((l) => l.cgst)),
    sgst_total: toRupees(sum((l) => l.sgst)),
    igst_total: toRupees(sum((l) => l.igst)),
    grand_total: toRupees(sum((l) => l.total)),
  };
}

export function placeOfSupplyLabel(code: string): string {
  return `${stateName(code)} (${code})`;
}

/** "One thousand fifty rupees only" style amount in words (Indian numbering). */
export function amountInWords(rupees: number): string {
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const two = (n: number) => (n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? `-${ones[n % 10]}` : ""}`);
  const three = (n: number) => (n >= 100 ? `${ones[Math.floor(n / 100)]} hundred${n % 100 ? ` ${two(n % 100)}` : ""}` : two(n));
  const words = (n: number): string => {
    if (n === 0) return "zero";
    const parts: string[] = [];
    const crore = Math.floor(n / 10_000_000);
    const lakh = Math.floor((n % 10_000_000) / 100_000);
    const thousand = Math.floor((n % 100_000) / 1000);
    const rest = n % 1000;
    if (crore) parts.push(`${words(crore)} crore`);
    if (lakh) parts.push(`${two(lakh)} lakh`);
    if (thousand) parts.push(`${two(thousand)} thousand`);
    if (rest) parts.push(three(rest));
    return parts.join(" ");
  };
  const whole = Math.floor(rupees);
  const paise = Math.round((rupees - whole) * 100);
  const text = `${words(whole)} rupees${paise ? ` and ${two(paise)} paise` : ""} only`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
