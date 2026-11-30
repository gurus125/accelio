"use server";

import { revalidatePath } from "next/cache";
import { requireOwner, requireStaffOrOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { GSTIN_PROBLEM_TEXT, gstinProblem, normalizeGstin, stateOfGstin, STATES } from "./gstin";
import { financialYear, GST_RATES } from "./tax";
import { issueInvoiceForBill } from "./queries";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

export interface GstSettingsInput {
  mode: "none" | "composition" | "regular";
  gstin?: string;
  legalName?: string;
  address?: string;
  stateCode?: string;
  pricesIncludeTax?: boolean;
  defaultRate?: number;
  prefix?: string;
}

/** Settings → GST. */
export async function saveGstSettings(input: GstSettingsInput): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  if (!["none", "composition", "regular"].includes(input.mode)) return { error: "Choose how you're registered for GST." };
  const gstin = input.gstin ? normalizeGstin(input.gstin) : "";
  if (input.mode === "regular") {
    const problem = gstinProblem(gstin);
    if (problem) return { error: GSTIN_PROBLEM_TEXT[problem] };
  } else if (gstin && gstinProblem(gstin)) {
    return { error: GSTIN_PROBLEM_TEXT[gstinProblem(gstin)!] };
  }
  const legalName = (input.legalName ?? "").trim().slice(0, 120);
  const address = (input.address ?? "").trim().slice(0, 300);
  if (input.mode !== "none" && (!legalName || !address)) return { error: "Add your legal business name and address (as on your GST certificate)." };
  const stateCode = (gstin && stateOfGstin(gstin)) || (input.stateCode && STATES[input.stateCode] ? input.stateCode : "19");
  const rate = Number(input.defaultRate ?? 5);
  if (!GST_RATES.includes(rate as never)) return { error: "Choose a GST rate." };
  const prefix = (input.prefix ?? "INV").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5) || "INV";

  const { error } = await createClient()
    .from("businesses")
    .update({
      gst_mode: input.mode,
      gstin: gstin || null,
      gst_legal_name: legalName || null,
      gst_address: address || null,
      gst_state_code: stateCode,
      gst_prices_include_tax: input.pricesIncludeTax !== false,
      gst_default_rate: rate,
      invoice_prefix: prefix,
    })
    .eq("id", business.id);
  if (error) {
    console.error("[gst] Couldn't save settings.", error.message);
    return { error: "Couldn't save (is migration 0037 applied?)." };
  }
  revalidatePath("/settings");
  return {};
}

/** Per-service GST rate (e.g. products at 18%) and SAC code. */
export async function saveServiceGst(serviceId: string, rate: number | null, sac: string | null): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  if (rate !== null && !GST_RATES.includes(rate as never)) return { error: "Choose a GST rate." };
  const cleanSac = sac ? sac.replace(/\D/g, "").slice(0, 8) : null;
  if (cleanSac && cleanSac.length < 4) return { error: "A SAC/HSN code has at least 4 digits." };
  const { error } = await createClient().from("services").update({ gst_rate: rate, sac_code: cleanSac || null }).eq("business_id", business.id).eq("id", serviceId);
  if (error) return { error: "Couldn't save (is migration 0037 applied?)." };
  revalidatePath("/settings");
  return {};
}

/** Issue (or open) the invoice for a bill, e.g. from the counter or the bill's page. */
export async function createInvoiceForBill(billId: string, customerGstin?: string | null): Promise<Result<{ invoiceId: string; number: string }>> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch {
    return { error: "You need to be part of a business to do that." };
  }
  if (customerGstin && gstinProblem(customerGstin)) return { error: GSTIN_PROBLEM_TEXT[gstinProblem(customerGstin)!] };
  const invoice = await issueInvoiceForBill(business, billId, { customerGstin: customerGstin ? normalizeGstin(customerGstin) : null });
  if (!invoice) return { error: "GST invoices need a paid plan (or the free month) and GST details in Settings." };
  revalidatePath("/invoices");
  return { invoiceId: invoice.id, number: invoice.number };
}

/** Cancel an invoice with a credit note (owner only). */
export async function cancelInvoice(invoiceId: string, reason: string): Promise<Result<{ number: string }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can cancel an invoice." };
  }
  const why = reason.trim();
  if (why.length < 3) return { error: "Write why you're cancelling it (for your records)." };
  const fy = financialYear(businessDateKey(new Date(), getBusinessTimeZone(business)));
  const { data, error } = await createClient().rpc("create_credit_note", { p_invoice_id: invoiceId, p_reason: why.slice(0, 200), p_fy: fy });
  if (error) return { error: error.message.includes("already cancelled") ? "This invoice is already cancelled." : "Couldn't cancel it. Please try again." };
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices");
  return { number: (data as { number: string }).number };
}
