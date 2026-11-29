"use server";

/**
 * Milestone 3 — server actions for the billing counter, the price list and
 * staff. business_id always comes from the session; RLS and create_bill()
 * enforce the same boundary again in the database.
 */

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOwner, requireStaffOrOwner } from "@/lib/auth/access";
import { assertCanAddCustomer } from "@/lib/billing/limits";
import { INVALID_PHONE_MESSAGE, normalizeIndianMobile } from "@/lib/phone";
import { computeBill, isPaymentMode, type DiscountInput, type PaymentMode } from "./bill";
import { isSalonType, PRESET_SERVICES, requiresGender, type SalonType } from "./presets";
import { getCounterCustomerCard, searchCustomersForCounter, type CounterCustomerCard, type CounterSearchResult } from "./queries";
import type { BillRow } from "@/types/database";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

// ---------------------------------------------------------------------------
// Business type + price list (owner only)
// ---------------------------------------------------------------------------

/** Adds any preset services the business doesn't have yet (by name). Never
 * changes a price or return days the owner already set. */
export async function loadPresetServices(type: SalonType): Promise<Result<{ added: number }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can do that.") };
  }
  if (!isSalonType(type)) return { error: "Choose salon, parlour or unisex." };
  const added = await insertPresets(business.id, type);
  revalidatePath("/settings");
  revalidatePath("/counter");
  return { added };
}

async function insertPresets(businessId: string, type: SalonType): Promise<number> {
  const supabase = createClient();
  const { data: existing } = await supabase.from("services").select("name").eq("business_id", businessId).limit(500);
  const have = new Set((existing ?? []).map((s) => (s.name as string).toLowerCase()));
  const rows = PRESET_SERVICES[type]
    .filter((s) => !have.has(s.name.toLowerCase()))
    .map((s, i) => ({ business_id: businessId, name: s.name, price: s.price, default_return_days: s.returnDays, sort_order: have.size + i }));
  if (rows.length === 0) return 0;
  const { error } = await supabase.from("services").insert(rows);
  if (error) throw new Error(error.message);
  return rows.length;
}

export async function setSalonType(type: SalonType, loadPresets: boolean): Promise<Result<{ added: number }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can do that.") };
  }
  if (!isSalonType(type)) return { error: "Choose salon, parlour or unisex." };
  const supabase = createClient();
  const { error } = await supabase.from("businesses").update({ salon_type: type }).eq("id", business.id);
  if (error) return { error: "Couldn't save the business type." };
  const added = loadPresets ? await insertPresets(business.id, type) : 0;
  revalidatePath("/settings");
  revalidatePath("/counter");
  return { added };
}

/** Called once from onboarding — the new owner picks their type and gets the
 * preset price list. Best effort: never blocks onboarding. */
export async function applyOnboardingSalonType(type: SalonType): Promise<void> {
  try {
    const business = (await requireOwner()).business;
    if (!isSalonType(type)) return;
    const supabase = createClient();
    await supabase
      .from("businesses")
      .update({ salon_type: type, discreet_reminders: type === "parlour" ? true : business.discreet_reminders ?? false })
      .eq("id", business.id);
    await insertPresets(business.id, type);
  } catch (err) {
    console.error("[counter] Onboarding presets failed.", errorMessage(err, ""));
  }
}

export interface ServiceInput {
  id?: string;
  name: string;
  price: number;
  defaultReturnDays: number | null;
}

export async function saveService(input: ServiceInput): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can do that.") };
  }
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80) return { error: "Service name is required (up to 80 characters)." };
  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return { error: "Enter a valid price." };
  const days = input.defaultReturnDays === null ? null : Math.round(Number(input.defaultReturnDays));
  if (days !== null && (!Number.isFinite(days) || days < 1 || days > 3650)) return { error: "Return days must be between 1 and 3650." };

  const supabase = createClient();
  const row = { name, price: Math.round(price * 100) / 100, default_return_days: days };
  const { error } = input.id
    ? await supabase.from("services").update(row).eq("id", input.id).eq("business_id", business.id)
    : await supabase.from("services").insert({ ...row, business_id: business.id, sort_order: 999 });
  if (error) return { error: error.code === "23505" ? "A service with this name already exists." : "Couldn't save the service." };
  revalidatePath("/settings");
  revalidatePath("/counter");
  return {};
}

export async function setServiceActive(serviceId: string, active: boolean): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can do that.") };
  }
  const supabase = createClient();
  const { error } = await supabase.from("services").update({ active }).eq("id", serviceId).eq("business_id", business.id);
  if (error) return { error: "Couldn't update the service." };
  revalidatePath("/settings");
  revalidatePath("/counter");
  return {};
}

// ---------------------------------------------------------------------------
// Staff (owner only)
// ---------------------------------------------------------------------------

export async function saveStaffMember(input: { id?: string; name: string; active?: boolean }): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can do that.") };
  }
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 60) return { error: "Staff name is required (up to 60 characters)." };
  const supabase = createClient();
  const row: Record<string, unknown> = { name };
  if (typeof input.active === "boolean") row.active = input.active;
  const { error } = input.id
    ? await supabase.from("staff_members").update(row).eq("id", input.id).eq("business_id", business.id)
    : await supabase.from("staff_members").insert({ ...row, business_id: business.id });
  if (error) return { error: "Couldn't save the staff member." };
  revalidatePath("/settings");
  revalidatePath("/counter");
  return {};
}

// ---------------------------------------------------------------------------
// Counter (any staff member)
// ---------------------------------------------------------------------------

export async function counterSearch(query: string): Promise<Result<{ results: CounterSearchResult[] }>> {
  try {
    const { business } = await requireStaffOrOwner();
    return { results: await searchCustomersForCounter(business.id, query) };
  } catch (err) {
    return { error: errorMessage(err, "Search failed.") };
  }
}

export async function counterCustomerCard(customerId: string): Promise<Result<{ card: CounterCustomerCard }>> {
  try {
    const { business } = await requireStaffOrOwner();
    const card = await getCounterCustomerCard(business.id, customerId);
    return card ? { card } : { error: "Customer not found." };
  } catch (err) {
    return { error: errorMessage(err, "Couldn't load the customer.") };
  }
}

export interface CounterNewCustomerInput {
  name: string;
  phone: string;
  gender: "female" | "male" | "other" | null;
  whatsappConsent: boolean;
}

/** New customer at the counter: name + phone (+ gender at parlours/unisex).
 * If the number already exists, that customer is returned instead. */
export async function createCounterCustomer(input: CounterNewCustomerInput): Promise<Result<{ customerId: string; existed: boolean }>> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "You need to be part of a business to do that.") };
  }
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) return { error: "Enter the customer's name." };
  const phone = normalizeIndianMobile(input.phone);
  if (!phone) return { error: INVALID_PHONE_MESSAGE };
  if (requiresGender(business.salon_type) && !input.gender) return { error: "Choose the customer's gender." };

  const supabase = createClient();
  const { data: existing } = await supabase.from("customers").select("id").eq("business_id", business.id).eq("phone", phone).maybeSingle();
  if (existing) return { customerId: existing.id as string, existed: true };

  try {
    await assertCanAddCustomer(business.id);
  } catch (err) {
    return { error: errorMessage(err, "You've reached your plan's customer limit.") };
  }

  const consent = input.whatsappConsent === true;
  const { data, error } = await supabase
    .from("customers")
    .insert({
      business_id: business.id,
      name,
      phone,
      gender: input.gender,
      whatsapp_consent: consent,
      consent_source: consent ? "billing" : null,
      consent_at: consent ? new Date().toISOString() : null,
    })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? "A customer with this phone number already exists." : "Couldn't add the customer." };
  revalidatePath("/customers");
  return { customerId: data.id as string, existed: false };
}

export interface CounterBillLine {
  serviceId: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
  staffId: string | null;
  note?: string | null;
}

export interface SaveBillInput {
  customerId: string | null; // null = guest bill
  lines: CounterBillLine[];
  discount: DiscountInput | null;
  paymentMode: PaymentMode;
  notes?: string | null;
}

export async function saveBill(input: SaveBillInput): Promise<Result<{ bill: BillRow }>> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "You need to be part of a business to do that.") };
  }
  if (!isPaymentMode(input.paymentMode)) return { error: "Choose cash, UPI or card." };
  const lines = (input.lines ?? []).filter((l) => l && typeof l.name === "string" && l.name.trim());
  if (lines.length === 0) return { error: "Add at least one service." };
  if (lines.length > 50) return { error: "A bill can have at most 50 items." };
  for (const l of lines) {
    if (!Number.isFinite(l.unitPrice) || l.unitPrice < 0 || l.unitPrice > 1_000_000) return { error: `Check the price for ${l.name}.` };
  }

  const totals = computeBill(
    lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
    input.discount
  );
  const items = lines.map((l, i) => ({
    service_id: l.serviceId,
    service_name: l.name.trim().slice(0, 80),
    unit_price: Math.max(0, Math.round(l.unitPrice * 100) / 100),
    quantity: Math.min(50, Math.max(1, Math.floor(l.quantity || 1))),
    net_amount: totals.lineNet[i],
    staff_member_id: l.staffId,
    note: l.note?.trim().slice(0, 200) || null,
  }));

  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_bill", {
    p_business_id: business.id,
    p_customer_id: input.customerId,
    p_items: items,
    p_discount: totals.discount,
    p_payment_mode: input.paymentMode,
    p_notes: input.notes ?? null,
  });
  if (error) {
    console.error("[counter] create_bill failed.", error.message);
    return { error: "Couldn't save the bill. Please try again." };
  }

  revalidatePath("/counter");
  revalidatePath("/reports/day");
  revalidatePath("/dashboard");
  if (input.customerId) revalidatePath(`/customers/${input.customerId}`);
  return { bill: data as BillRow };
}
