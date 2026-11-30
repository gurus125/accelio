/**
 * GST invoices, server side: who may issue them (paid plans and the free
 * month), issuing one for a bill, and reading invoices and credit notes.
 * RLS scopes every read to the member's business; invoices are created only
 * through the create_invoice() function (migration 0037).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getBillingSnapshotForBusiness } from "@/lib/billing/subscription";
import type { BillingSnapshot } from "@/lib/billing/types";
import { businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import type { BusinessRow } from "@/types/database";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { isValidGstin, DEFAULT_STATE_CODE } from "./gstin";
import { buildInvoice, type GstMode, type InvoiceDoc, type InvoiceLine } from "./tax";
import { monthDateKeys } from "./report";

export interface InvoiceRow {
  id: string;
  business_id: string;
  bill_id: string | null;
  customer_id: string | null;
  kind: "tax_invoice" | "bill_of_supply";
  fy: string;
  seq: number;
  number: string;
  issued_at: string;
  status: "issued" | "cancelled";
  supplier: InvoiceDoc["supplier"];
  customer_name: string | null;
  customer_gstin: string | null;
  place_of_supply: string;
  lines: InvoiceLine[];
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
  share_token: string;
}

export interface CreditNoteRow {
  id: string;
  business_id: string;
  invoice_id: string;
  number: string;
  issued_at: string;
  reason: string;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
}

/** GST invoices are in the paid plans and the free month. */
export function planAllowsGst(snapshot: Pick<BillingSnapshot, "plan" | "isInGoodStanding"> | null): boolean {
  return Boolean(snapshot && snapshot.plan.id !== "free" && snapshot.isInGoodStanding);
}

export function gstMode(business: BusinessRow): GstMode {
  const m = business.gst_mode;
  return m === "regular" || m === "composition" ? m : "none";
}

/** What's missing in Settings before invoices can be issued, or null when ready. */
export function gstSetupProblem(business: BusinessRow): string | null {
  const mode = gstMode(business);
  if (mode === "none") return "GST is off in Settings.";
  if (!business.gst_legal_name?.trim()) return "Add your legal business name in Settings → GST.";
  if (!business.gst_address?.trim()) return "Add your business address in Settings → GST.";
  if (mode === "regular" && !isValidGstin(business.gstin)) return "Add a valid GSTIN in Settings → GST.";
  return null;
}

/**
 * Issues the GST invoice (or bill of supply) for a saved bill. Returns the
 * existing one if the bill already has it. Returns null when the salon
 * isn't set up for GST or its plan doesn't include it.
 */
export async function issueInvoiceForBill(
  business: BusinessRow,
  billId: string,
  options: { customerGstin?: string | null; customerName?: string | null; supabase?: SupabaseClient } = {}
): Promise<InvoiceRow | null> {
  const supabase = options.supabase ?? createClient();
  if (gstSetupProblem(business)) return null;
  const snapshot = await getBillingSnapshotForBusiness(business.id, supabase).catch(() => null);
  if (!planAllowsGst(snapshot)) return null;

  const [{ data: bill }, { data: items }] = await Promise.all([
    supabase.from("bills").select("id, customer_id, billed_at, total, voided_at").eq("business_id", business.id).eq("id", billId).maybeSingle(),
    supabase.from("bill_items").select("service_id, service_name, quantity, net_amount").eq("business_id", business.id).eq("bill_id", billId).order("created_at"),
  ]);
  if (!bill || (bill as { voided_at?: string | null }).voided_at) return null; // a fixed (cancelled) bill gets no invoice
  const rows = (items ?? []) as { service_id: string | null; service_name: string; quantity: number; net_amount: number }[];
  const serviceIds = Array.from(new Set(rows.map((r) => r.service_id).filter((id): id is string => Boolean(id))));
  const services = new Map<string, { gst_rate: number | null; sac_code: string | null }>();
  if (serviceIds.length) {
    const { data } = await supabase.from("services").select("id, gst_rate, sac_code").in("id", serviceIds);
    for (const s of (data ?? []) as { id: string; gst_rate: number | null; sac_code: string | null }[]) services.set(s.id, s);
  }
  let customerName = options.customerName ?? null;
  const b = bill as { id: string; customer_id: string | null; billed_at: string; total: number };
  if (!customerName && b.customer_id) {
    const { data: c } = await supabase.from("customers").select("name").eq("id", b.customer_id).maybeSingle();
    customerName = (c as { name: string } | null)?.name ?? null;
  }

  const doc = buildInvoice({
    mode: gstMode(business) as "regular" | "composition",
    supplier: {
      name: business.name,
      legalName: business.gst_legal_name ?? business.name,
      gstin: business.gstin ?? null,
      address: business.gst_address ?? "",
      stateCode: business.gst_state_code ?? DEFAULT_STATE_CODE,
      phone: business.phone ?? null,
    },
    pricesIncludeTax: business.gst_prices_include_tax !== false,
    defaultRate: Number(business.gst_default_rate ?? 5),
    lines: rows.map((r) => {
      const s = r.service_id ? services.get(r.service_id) : undefined;
      return { name: r.service_name, quantity: r.quantity, netAmount: Number(r.net_amount), rate: s?.gst_rate ?? null, sac: s?.sac_code ?? null };
    }),
    customerId: b.customer_id,
    customerName,
    customerGstin: options.customerGstin && isValidGstin(options.customerGstin) ? options.customerGstin : null,
    date: businessDateKey(new Date(b.billed_at), getBusinessTimeZone(business)),
  });
  const { data, error } = await supabase.rpc("create_invoice", { p_business_id: business.id, p_bill_id: billId, p_doc: doc });
  if (error) {
    console.error("[gst] create_invoice failed.", error.message);
    return null;
  }
  return data as InvoiceRow;
}

export async function getInvoice(id: string, supabase: SupabaseClient = createClient()): Promise<InvoiceRow | null> {
  const { data } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();
  return (data as InvoiceRow | null) ?? null;
}

export async function getInvoiceForBill(billId: string, supabase: SupabaseClient = createClient()): Promise<InvoiceRow | null> {
  const { data } = await supabase.from("invoices").select("*").eq("bill_id", billId).maybeSingle();
  return (data as InvoiceRow | null) ?? null;
}

export async function getCreditNoteForInvoice(invoiceId: string, supabase: SupabaseClient = createClient()): Promise<CreditNoteRow | null> {
  const { data } = await supabase.from("credit_notes").select("*").eq("invoice_id", invoiceId).maybeSingle();
  return (data as CreditNoteRow | null) ?? null;
}

/** Every invoice issued in [from, to), paged past the 1,000-row cap (newest first). */
export async function listInvoices(businessId: string, from: string, to: string, supabase: SupabaseClient = createClient()): Promise<InvoiceRow[]> {
  return fetchAllPages<InvoiceRow>((a, b) =>
    supabase
      .from("invoices")
      .select("*")
      .eq("business_id", businessId)
      .gte("issued_at", from)
      .lt("issued_at", to)
      .order("issued_at", { ascending: false })
      .order("id")
      .range(a, b)
      .then((r) => ({ data: r.data as InvoiceRow[] | null, error: r.error }))
  );
}

export async function listCreditNotes(businessId: string, from: string, to: string, supabase: SupabaseClient = createClient()): Promise<(CreditNoteRow & { invoice_number: string })[]> {
  const rows = await fetchAllPages<CreditNoteRow & { invoices: { number: string } | { number: string }[] | null }>((a, b) =>
    supabase
      .from("credit_notes")
      .select("*, invoices(number)")
      .eq("business_id", businessId)
      .gte("issued_at", from)
      .lt("issued_at", to)
      .order("issued_at")
      .order("id")
      .range(a, b)
      .then((r) => ({ data: r.data as (CreditNoteRow & { invoices: { number: string } | { number: string }[] | null })[] | null, error: r.error }))
  );
  return rows.map(({ invoices, ...c }) => ({
    ...c,
    invoice_number: (Array.isArray(invoices) ? invoices[0]?.number : invoices?.number) ?? "",
  }));
}

/** UTC bounds of a business-local calendar month ("2026-11"). */
export function monthBounds(month: string, timeZone: string): { from: string; to: string } {
  const { start, end } = monthDateKeys(month);
  return { from: zonedTimeToUtc(start, "00:00", timeZone).toISOString(), to: zonedTimeToUtc(end, "00:00", timeZone).toISOString() };
}
