/**
 * Monthly GST report for the salon's CA: totals by rate, the SAC summary,
 * business (B2B) invoices, and credit notes; plus CSV. Pure. Amounts in ₹.
 */

import type { InvoiceLine } from "./tax";
import { neutralizeFormulaInjection } from "@/lib/csv-safe";

export interface ReportInvoice {
  number: string;
  issued_at: string;
  kind: "tax_invoice" | "bill_of_supply";
  status: "issued" | "cancelled";
  customer_name: string | null;
  customer_gstin: string | null;
  place_of_supply: string;
  lines: InvoiceLine[];
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
}

export interface ReportCreditNote {
  number: string;
  issued_at: string;
  invoice_number: string;
  reason: string;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
}

export interface RateRow {
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface SacRow {
  sac: string;
  quantity: number;
  taxable: number;
  tax: number;
  total: number;
}

export interface GstReport {
  invoices: number;
  cancelled: number;
  billsOfSupply: number;
  byRate: RateRow[];
  bySac: SacRow[];
  b2b: ReportInvoice[];
  creditNotes: ReportCreditNote[];
  totals: { taxable: number; cgst: number; sgst: number; igst: number; total: number };
  /** Totals after taking credit notes off. */
  net: { taxable: number; cgst: number; sgst: number; igst: number; total: number };
}

const r2 = (paise: number) => Math.round(paise) / 100;

/** "2026-11" style month key. */
export function isMonthKey(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

export function addMonths(month: string, n: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + n;
  const year = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${year}-${String(mm + 1).padStart(2, "0")}`;
}

/** First day of the month and first day of the next, as date keys. */
export function monthDateKeys(month: string): { start: string; end: string } {
  return { start: `${month}-01`, end: `${addMonths(month, 1)}-01` };
}

export function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Invoices issued in the month (cancelled ones included, as issued) and
 * credit notes issued in the month (taken off in `net`), the way GSTR-1
 * reports them.
 */
export function buildGstReport(invoices: ReportInvoice[], creditNotes: ReportCreditNote[]): GstReport {
  const byRate = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();
  const bySac = new Map<string, { quantity: number; taxable: number; tax: number }>();
  let taxed = 0;
  let billsOfSupply = 0;
  for (const inv of invoices) {
    if (inv.kind === "bill_of_supply") billsOfSupply++;
    else taxed++;
    for (const l of inv.lines) {
      const r = byRate.get(l.rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      r.taxable += l.taxable;
      r.cgst += l.cgst;
      r.sgst += l.sgst;
      r.igst += l.igst;
      byRate.set(l.rate, r);
      const s = bySac.get(l.sac) ?? { quantity: 0, taxable: 0, tax: 0 };
      s.quantity += l.quantity;
      s.taxable += l.taxable;
      s.tax += l.cgst + l.sgst + l.igst;
      bySac.set(l.sac, s);
    }
  }
  const rateRows: RateRow[] = Array.from(byRate.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([rate, v]) => ({ rate, taxable: r2(v.taxable), cgst: r2(v.cgst), sgst: r2(v.sgst), igst: r2(v.igst), total: r2(v.taxable + v.cgst + v.sgst + v.igst) }));
  const sacRows: SacRow[] = Array.from(bySac.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([sac, v]) => ({ sac, quantity: v.quantity, taxable: r2(v.taxable), tax: r2(v.tax), total: r2(v.taxable + v.tax) }));
  const sum = (rows: { taxable_total: number; cgst_total: number; sgst_total: number; igst_total: number; grand_total: number }[]) => ({
    taxable: Math.round(rows.reduce((a, x) => a + Number(x.taxable_total), 0) * 100) / 100,
    cgst: Math.round(rows.reduce((a, x) => a + Number(x.cgst_total), 0) * 100) / 100,
    sgst: Math.round(rows.reduce((a, x) => a + Number(x.sgst_total), 0) * 100) / 100,
    igst: Math.round(rows.reduce((a, x) => a + Number(x.igst_total), 0) * 100) / 100,
    total: Math.round(rows.reduce((a, x) => a + Number(x.grand_total), 0) * 100) / 100,
  });
  const totals = sum(invoices);
  const cn = sum(creditNotes);
  return {
    invoices: taxed,
    cancelled: invoices.filter((i) => i.status === "cancelled").length,
    billsOfSupply,
    byRate: rateRows,
    bySac: sacRows,
    b2b: invoices.filter((i) => i.customer_gstin),
    creditNotes,
    totals,
    net: {
      taxable: Math.round((totals.taxable - cn.taxable) * 100) / 100,
      cgst: Math.round((totals.cgst - cn.cgst) * 100) / 100,
      sgst: Math.round((totals.sgst - cn.sgst) * 100) / 100,
      igst: Math.round((totals.igst - cn.igst) * 100) / 100,
      total: Math.round((totals.total - cn.total) * 100) / 100,
    },
  };
}

function csvCell(v: string | number | null | undefined): string {
  const s = v == null ? "" : typeof v === "number" ? String(v) : neutralizeFormulaInjection(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\n");
}

/** One CSV file with every section, ready for the CA (opens in Excel). */
export function gstReportCsv(report: GstReport, month: string, invoices: ReportInvoice[]): string {
  const sections: string[] = [];
  sections.push(csv([[`GST report ${month}`], ["Generated by Accelio. Check with your CA before filing."]]));
  sections.push(csv([["Summary by rate"], ["GST rate %", "Taxable value", "CGST", "SGST", "IGST", "Total"], ...report.byRate.map((r) => [r.rate, r.taxable, r.cgst, r.sgst, r.igst, r.total])]));
  sections.push(csv([["SAC summary"], ["SAC", "Quantity", "Taxable value", "Tax", "Total"], ...report.bySac.map((s) => [s.sac, s.quantity, s.taxable, s.tax, s.total])]));
  sections.push(
    csv([
      ["Totals"],
      ["", "Taxable value", "CGST", "SGST", "IGST", "Total"],
      ["Invoices", report.totals.taxable, report.totals.cgst, report.totals.sgst, report.totals.igst, report.totals.total],
      ["After credit notes", report.net.taxable, report.net.cgst, report.net.sgst, report.net.igst, report.net.total],
    ])
  );
  sections.push(
    csv([
      ["Business (B2B) invoices"],
      ["Invoice", "Date", "Customer", "GSTIN", "Place of supply", "Taxable value", "CGST", "SGST", "IGST", "Total"],
      ...report.b2b.map((i) => [i.number, i.issued_at.slice(0, 10), i.customer_name, i.customer_gstin, i.place_of_supply, i.taxable_total, i.cgst_total, i.sgst_total, i.igst_total, i.grand_total]),
    ])
  );
  sections.push(
    csv([
      ["Credit notes"],
      ["Credit note", "Date", "Against invoice", "Reason", "Taxable value", "CGST", "SGST", "IGST", "Total"],
      ...report.creditNotes.map((c) => [c.number, c.issued_at.slice(0, 10), c.invoice_number, c.reason, c.taxable_total, c.cgst_total, c.sgst_total, c.igst_total, c.grand_total]),
    ])
  );
  sections.push(
    csv([
      ["All invoices"],
      ["Invoice", "Date", "Type", "Status", "Customer", "GSTIN", "Taxable value", "CGST", "SGST", "IGST", "Total"],
      ...invoices.map((i) => [i.number, i.issued_at.slice(0, 10), i.kind === "tax_invoice" ? "Tax invoice" : "Bill of supply", i.status, i.customer_name, i.customer_gstin, i.taxable_total, i.cgst_total, i.sgst_total, i.igst_total, i.grand_total]),
    ])
  );
  return sections.join("\n\n") + "\n";
}
