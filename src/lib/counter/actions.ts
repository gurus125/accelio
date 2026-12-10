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
import { ensureBusinessForCurrentUser } from "@/lib/business/actions";
import { INVALID_PHONE_MESSAGE, normalizeIndianMobile } from "@/lib/phone";
import { computeBill, isBillPaymentMode, type BillPaymentMode, type DiscountInput } from "./bill";
import { splitProblem, isValidUpiId, type SplitAmounts } from "./payment";
import type { LocalCustomer } from "./local-search";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { rewardDiscountAmount, type StampSettings } from "./loyalty";
import { sendWhatsAppBill, type WhatsAppBillResult } from "./whatsapp-bill";
import { isSalonType, PRESET_SERVICES, requiresGender, type SalonType } from "./presets";
import { getCounterCustomerCard, searchCustomersForCounter, type CounterCustomerCard, type CounterSearchResult } from "./queries";
import type { BillRow, BusinessRow } from "@/types/database";
import { issueInvoiceForBill } from "@/lib/gst/queries";
import { getBusinessInsight, refreshCustomerInsight } from "@/lib/intelligence/queries";
import { expectedToday, type ExpectedCustomer } from "@/lib/intelligence/expected";

function stampSettings(business: BusinessRow): StampSettings {
  return {
    target: Number(business.stamp_target ?? 0),
    rewardType: business.stamp_reward_type === "amount" ? "amount" : "percent",
    rewardValue: Number(business.stamp_reward_value ?? 0),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
/**
 * Onboarding in ONE server call: create the salon (if needed) and apply its
 * type and starter price list. Two separate calls from the phone could
 * leave a salon with no type when the connection dropped in between.
 */
export async function setupSalonFromOnboarding(type: SalonType, businessTypeLabel?: string): Promise<{ error?: string }> {
  const created = await ensureBusinessForCurrentUser({ businessType: businessTypeLabel });
  if (created.error) return created;
  await applyOnboardingSalonType(type);
  return {};
}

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
    const card = await getCounterCustomerCard(business.id, customerId, undefined, {
      timeZone: business.timezone,
      salonType: business.salon_type ?? null,
    });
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
  const { data: existing } = await supabase.from("customers").select("id").eq("business_id", business.id).eq("phone", phone).is("family_of", null).maybeSingle();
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
  paymentMode: BillPaymentMode;
  /** Split payment parts (paymentMode "split"). */
  split?: SplitAmounts | null;
  /** The phone's id for this bill: the same bill sent twice is saved once. */
  clientRef?: string | null;
  /** When the bill was really made (a bill saved on the phone while offline). */
  billedAt?: string | null;
  notes?: string | null;
  /** Milestone 4 — ₹ to pay from the customer's wallet. */
  walletUse?: number;
  /** Milestone 4 — apply the stamp card reward on this (Nth) visit. */
  applyStampReward?: boolean;
  /** GST: a business customer's GSTIN, for a B2B tax invoice. */
  customerGstin?: string | null;
  /** 0042: packages sold on this bill (package ids; the bill has a line for each). */
  packageSales?: string[];
  /** 0042: package sessions used on this bill (the service lines are at ₹0). */
  packageUses?: { customerPackageId: string; serviceName: string; quantity: number }[];
}

export async function saveBill(input: SaveBillInput): Promise<Result<{ bill: BillRow; invoice: { id: string; number: string } | null; packageWarning?: string }>> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "You need to be part of a business to do that.") };
  }
  if (!isBillPaymentMode(input.paymentMode)) return { error: "Choose cash, UPI or card." };
  const clientRef = input.clientRef && UUID.test(input.clientRef) ? input.clientRef : null;
  const billedAt = input.billedAt && !Number.isNaN(Date.parse(input.billedAt)) ? new Date(input.billedAt).toISOString() : null;
  const lines = (input.lines ?? []).filter((l) => l && typeof l.name === "string" && l.name.trim());
  if (lines.length === 0) return { error: "Add at least one service." };
  if (lines.length > 50) return { error: "A bill can have at most 50 items." };
  for (const l of lines) {
    if (!Number.isFinite(l.unitPrice) || l.unitPrice < 0 || l.unitPrice > 1_000_000) return { error: `Check the price for ${l.name}.` };
  }

  const billLines = lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity }));
  let totals = computeBill(billLines, input.discount);
  const applyStampReward = Boolean(input.applyStampReward) && Boolean(input.customerId);
  if (applyStampReward) {
    // The reward is an extra discount on what's left after the manual one;
    // create_bill() checks the customer really earned it.
    const reward = rewardDiscountAmount(stampSettings(business), totals.total);
    totals = computeBill(billLines, { type: "amount", value: totals.discount + reward });
  }
  const walletUse = input.customerId ? Math.min(Math.max(0, Math.round((input.walletUse ?? 0) * 100) / 100), totals.total) : 0;
  const items = lines.map((l, i) => ({
    service_id: l.serviceId,
    service_name: l.name.trim().slice(0, 80),
    unit_price: Math.max(0, Math.round(l.unitPrice * 100) / 100),
    quantity: Math.min(50, Math.max(1, Math.floor(l.quantity || 1))),
    net_amount: totals.lineNet[i],
    staff_member_id: l.staffId,
    note: l.note?.trim().slice(0, 200) || null,
  }));

  let split: SplitAmounts | null = null;
  if (input.paymentMode === "split") {
    split = { cash: Number(input.split?.cash) || 0, upi: Number(input.split?.upi) || 0, card: Number(input.split?.card) || 0 };
    const problem = splitProblem(split, Math.round((totals.total - walletUse) * 100) / 100);
    if (problem) return { error: problem };
  }

  const supabase = createClient();
  const packageSales = (input.packageSales ?? []).filter((id) => UUID.test(id)).slice(0, 5);
  const packageUses = (input.packageUses ?? [])
    .filter((u) => u && UUID.test(u.customerPackageId) && typeof u.serviceName === "string")
    .map((u) => ({ customer_package_id: u.customerPackageId, service_name: u.serviceName.trim(), quantity: Math.max(1, Math.min(10, Math.floor(u.quantity || 1))) }))
    .slice(0, 20);
  if ((packageSales.length || packageUses.length) && !input.customerId) return { error: "Packages need a customer on the bill." };
  // Check sessions before saving, so a bill never saves with a package use that can't happen.
  if (packageUses.length) {
    const { data: held } = await supabase
      .from("customer_package_items")
      .select("customer_package_id, service_name, remaining")
      .in("customer_package_id", Array.from(new Set(packageUses.map((u) => u.customer_package_id))));
    for (const u of packageUses) {
      const item = ((held ?? []) as { customer_package_id: string; service_name: string; remaining: number }[]).find(
        (h) => h.customer_package_id === u.customer_package_id && h.service_name.toLowerCase() === u.service_name.toLowerCase()
      );
      const wanted = packageUses.filter((x) => x.customer_package_id === u.customer_package_id && x.service_name.toLowerCase() === u.service_name.toLowerCase()).reduce((a, x) => a + x.quantity, 0);
      if (!item || item.remaining < wanted) return { error: `Not enough ${u.service_name} sessions left in the package.` };
    }
  }

  const { data, error } = await supabase.rpc("create_bill", {
    p_business_id: business.id,
    p_customer_id: input.customerId,
    p_items: items,
    p_discount: totals.discount,
    p_payment_mode: input.paymentMode,
    p_notes: input.notes ?? null,
    p_wallet_use: walletUse,
    p_stamp_reward: applyStampReward,
    p_client_ref: clientRef,
    p_split: split,
    p_billed_at: billedAt,
  });
  if (error) {
    console.error("[counter] create_bill failed.", error.message);
    const known = [
      "Not enough wallet balance.",
      "This customer has not earned the stamp reward yet.",
      "Split payment must add up to the amount to pay.",
      "Bills older than 7 days can't be added.",
      "Bill time is in the future. Check the phone's clock.",
    ].find((m) => error.message.includes(m));
    return { error: known ?? "Couldn't save the bill. Please try again." };
  }
  // Packages sold and sessions used (safe to repeat for the same bill, e.g. an offline retry).
  let packageWarning: string | undefined;
  if (packageSales.length || packageUses.length) {
    const { error: pkgError } = await supabase.rpc("apply_bill_packages", {
      p_bill_id: (data as BillRow).id,
      p_sell: packageSales,
      p_use: packageUses,
    });
    if (pkgError) {
      console.error("[counter] apply_bill_packages failed.", pkgError.message);
      packageWarning = "The bill is saved, but the package wasn't updated. Fix the bill and try again.";
    }
  }
  // Nothing else here: the counter shows "Saved" now and calls finishBill()
  // for the slower follow-ups. (No revalidatePath either: in a server action
  // it makes the reply wait while the whole page is rebuilt; every page that
  // shows bills is dynamic and reads fresh data when opened.)
  return { bill: data as BillRow, invoice: null, packageWarning };
}

/**
 * After "Saved" is on screen: refresh this customer's prediction and make
 * the GST invoice (when on), side by side. The counter calls this without
 * waiting; the invoice link appears when it's ready.
 */
export async function finishBill(billId: string, customerGstin?: string | null): Promise<{ invoice: { id: string; number: string } | null }> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch {
    return { invoice: null };
  }
  if (!UUID.test(billId)) return { invoice: null };
  const supabase = createClient();
  const { data: bill } = await supabase.from("bills").select("id, customer_id").eq("business_id", business.id).eq("id", billId).maybeSingle();
  if (!bill) return { invoice: null };
  const customerId = (bill as { customer_id: string | null }).customer_id;
  const [, issued] = await Promise.all([
    customerId ? refreshCustomerInsight(business, customerId, supabase).catch(() => null) : Promise.resolve(null),
    business.gst_mode === "regular" || business.gst_mode === "composition"
      ? issueInvoiceForBill(business, billId, { customerGstin: customerGstin ?? null, supabase }).catch(() => null)
      : Promise.resolve(null),
  ]);
  return { invoice: issued ? { id: issued.id, number: issued.number } : null };
}

/**
 * The salon's customers for search on the phone: everything changed since
 * `since` (or all of them), in pages past the 1,000-row cap.
 */
export async function counterCustomerIndex(since: string | null): Promise<Result<{ customers: LocalCustomer[]; syncedAt: string; full: boolean }>> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "You need to be part of a business to do that.") };
  }
  // A few seconds of overlap so a change made during the sync isn't missed.
  const syncedAt = new Date(Date.now() - 5_000).toISOString();
  const sinceIso = since && !Number.isNaN(Date.parse(since)) ? new Date(since).toISOString() : null;
  const supabase = createClient();
  try {
    const rows = await fetchAllPages<{ id: string; name: string; phone: string; updated_at: string }>((from, to) => {
      let q = supabase.from("customers").select("id, name, phone, updated_at").eq("business_id", business.id);
      if (sinceIso) q = q.gt("updated_at", sinceIso);
      return q.order("updated_at").order("id").range(from, to);
    }, { maxRows: 50_000 });
    return { customers: rows.map((r) => ({ i: r.id, n: r.name, p: r.phone ?? "", u: r.updated_at })), syncedAt, full: !sinceIso };
  } catch (err) {
    return { error: errorMessage(err, "Couldn't load customers.") };
  }
}

/** Settings: the salon's UPI id, for the QR code at the counter. */
export async function saveUpiId(upiId: string): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can change this.") };
  }
  const value = upiId.trim();
  if (value && !isValidUpiId(value)) return { error: "That doesn't look like a UPI ID. It looks like name@bank, e.g. stylepoint@okaxis." };
  const { error } = await createClient().from("businesses").update({ upi_id: value || null }).eq("id", business.id);
  if (error) return { error: "Couldn't save (is migration 0038 applied?)." };
  revalidatePath("/settings");
  return {};
}

/** Milestone 4 — called by the counter right after a bill is saved. */
export async function sendBillOnWhatsApp(billId: string): Promise<WhatsAppBillResult> {
  try {
    const { business } = await requireStaffOrOwner();
    return await sendWhatsAppBill(business, billId);
  } catch (err) {
    console.error("[counter] WhatsApp bill failed.", errorMessage(err, ""));
    return { status: "failed", message: "Couldn't send the WhatsApp bill." };
  }
}

/** Milestone 4 — customer notes from the counter (e.g. colour shade). */
export async function saveCustomerNotes(customerId: string, notes: string): Promise<Result> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "You need to be part of a business to do that.") };
  }
  const supabase = createClient();
  const { error } = await supabase
    .from("customers")
    .update({ notes: notes.trim().slice(0, 1000) || null })
    .eq("id", customerId)
    .eq("business_id", business.id);
  if (error) return { error: "Couldn't save the note." };
  revalidatePath(`/customers/${customerId}`);
  return {};
}

export interface RewardSettingsInput {
  sendWhatsAppBills: boolean;
  cashbackPerVisit: number;
  walletExpiryDays: number;
  stampTarget: number;
  stampRewardType: "percent" | "amount";
  stampRewardValue: number;
}

export async function saveRewardSettings(input: RewardSettingsInput): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "Only the business owner can do that.") };
  }
  const cashback = Math.round(Number(input.cashbackPerVisit) * 100) / 100;
  const days = Math.round(Number(input.walletExpiryDays));
  const target = Math.round(Number(input.stampTarget));
  const value = Math.round(Number(input.stampRewardValue) * 100) / 100;
  if (!Number.isFinite(cashback) || cashback < 0 || cashback > 100000) return { error: "Cashback must be between ₹0 and ₹1,00,000." };
  if (!Number.isFinite(days) || days < 1 || days > 3650) return { error: "Expiry must be between 1 and 3650 days." };
  if (!Number.isFinite(target) || target < 0 || target > 50) return { error: "Stamp card: choose a visit number from 2 to 50, or 0 to turn it off." };
  if (target === 1) return { error: "Stamp card: the reward visit must be the 2nd visit or later." };
  if (!["percent", "amount"].includes(input.stampRewardType)) return { error: "Choose a reward type." };
  if (!Number.isFinite(value) || value < 0 || (input.stampRewardType === "percent" && value > 100)) return { error: "Enter a valid reward value." };

  const supabase = createClient();
  const { error } = await supabase
    .from("businesses")
    .update({
      send_whatsapp_bills: input.sendWhatsAppBills === true,
      wallet_cashback_per_visit: cashback,
      wallet_expiry_days: days,
      stamp_target: target,
      stamp_reward_type: input.stampRewardType,
      stamp_reward_value: value,
    })
    .eq("id", business.id);
  if (error) return { error: "Couldn't save. Please try again." };
  revalidatePath("/settings");
  revalidatePath("/counter");
  return {};
}

/** How long a bill took at the counter (migration 0035). Best effort: never blocks billing. */
export async function recordCounterTiming(billId: string | null, kind: "repeat" | "new" | "guest", seconds: number): Promise<void> {
  try {
    const membership = await requireStaffOrOwner();
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 3600) return;
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    await supabase.from("counter_timings").insert({
      business_id: membership.business.id,
      bill_id: billId,
      kind,
      seconds: Math.round(seconds),
      created_by: auth.user?.id ?? null,
    });
  } catch {
    /* timing is a nice-to-have */
  }
}

/** Regulars likely to walk in today, loaded after the counter is on screen (never blocks it). */
export async function counterExpectedToday(): Promise<ExpectedCustomer[]> {
  try {
    const { business } = await requireStaffOrOwner();
    return expectedToday((await getBusinessInsight(business)).customers);
  } catch {
    return [];
  }
}

/**
 * Fix a wrong bill: cancels it (visit removed, wallet and stamps put back,
 * GST invoice cancelled by a credit note) so it can be billed again. Staff
 * within 10 minutes, the owner within 24 hours (checked in void_bill()).
 */
export async function fixBill(target: { billId?: string | null; clientRef?: string | null }, reason: string): Promise<Result> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch (err) {
    return { error: errorMessage(err, "You need to be part of a business to do that.") };
  }
  const supabase = createClient();
  let billId = target.billId && UUID.test(target.billId) ? target.billId : null;
  // A bill saved offline and sent since: found by the phone's id.
  if (!billId && target.clientRef && UUID.test(target.clientRef)) {
    const { data } = await supabase.from("bills").select("id").eq("business_id", business.id).eq("client_ref", target.clientRef).maybeSingle();
    billId = (data as { id: string } | null)?.id ?? null;
  }
  if (!billId) return { error: "Bill not found." };
  const { data, error } = await supabase.rpc("void_bill", { p_bill_id: billId, p_reason: reason.slice(0, 200) });
  if (error) {
    const known = ["This bill is already cancelled.", "Only the owner can fix a bill after 10 minutes.", "Bills older than a day can't be fixed here.", "Bill not found."].find((m) =>
      error.message.includes(m)
    );
    if (!known) console.error("[counter] void_bill failed.", error.message);
    return { error: known ?? "Couldn't fix the bill. Please try again." };
  }
  const customerId = (data as BillRow | null)?.customer_id;
  if (customerId) await refreshCustomerInsight(business, customerId, supabase).catch(() => null);
  return {};
}
