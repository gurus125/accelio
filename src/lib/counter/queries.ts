/**
 * Milestone 3 — reads for the billing counter and day-end report.
 * Every list here is per business and small (price list, staff), or
 * explicitly limited (search, card history), or aggregated in SQL (report).
 */

import { familyOf, type FamilyPerson } from "@/lib/customers/family";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { parseCounterQuery } from "./search";
import { summariseCustomerCard, type CustomerCardSummary, type CardBillItem } from "./customer-card";
import { nextWalletExpiry, walletBalance, type WalletCredit } from "./loyalty";
import type { BillItemRow, BillRow, CustomerRow, ServiceRow, StaffMemberRow } from "@/types/database";
import { canMessageCustomer } from "@/lib/consent";
import { DEFAULT_BUSINESS_TIMEZONE } from "@/lib/dates";
import { normalizeServiceName } from "@/lib/intelligence/knowledge";
import { buildCounterRhythm, type CounterRhythm } from "@/lib/intelligence/counter";
import { loadLearnedCycles } from "@/lib/intelligence/cycle-store";
import { listHeldPackages } from "@/lib/packages/queries";
import type { HeldPackage } from "@/lib/packages/packages";

export async function listServices(businessId: string, supabase: SupabaseClient = createClient(), includeInactive = false): Promise<ServiceRow[]> {
  let query = supabase.from("services").select("*").eq("business_id", businessId);
  if (!includeInactive) query = query.eq("active", true);
  const { data, error } = await query.order("sort_order").order("name").limit(500);
  if (error) {
    console.error("[counter] Couldn't load services.", error.message);
    return [];
  }
  return (data ?? []) as ServiceRow[];
}

export async function listStaff(businessId: string, supabase: SupabaseClient = createClient(), includeInactive = false): Promise<StaffMemberRow[]> {
  let query = supabase.from("staff_members").select("*").eq("business_id", businessId);
  if (!includeInactive) query = query.eq("active", true);
  const { data, error } = await query.order("created_at").limit(200);
  if (error) {
    console.error("[counter] Couldn't load staff.", error.message);
    return [];
  }
  return (data ?? []) as StaffMemberRow[];
}

export type CounterSearchResult = Pick<CustomerRow, "id" | "name" | "phone">;

export async function searchCustomersForCounter(
  businessId: string,
  raw: string,
  supabase: SupabaseClient = createClient()
): Promise<CounterSearchResult[]> {
  const query = parseCounterQuery(raw);
  if (!query) return [];
  let builder = supabase.from("customers").select("id, name, phone").eq("business_id", businessId);
  builder = query.kind === "phone" ? builder.ilike("phone", `%${query.digits}%`) : builder.ilike("name", `%${query.text}%`);
  const { data, error } = await builder.order("updated_at", { ascending: false }).limit(8);
  if (error) throw new Error(error.message);
  return (data ?? []) as CounterSearchResult[];
}

export interface CardHistoryBill {
  id: string;
  bill_number: number;
  billed_at: string;
  total: number;
  items: { service_name: string; staff_name: string | null; note: string | null }[];
}

export interface CounterCustomerCard extends CustomerCardSummary {
  customer: CustomerRow;
  /** Milestone 4 */
  walletBalance: number;
  walletNextExpiry: string | null;
  stampCount: number;
  history: CardHistoryBill[];
  /** Accelio Intelligence: this customer's rhythm per service (for counter suggestions). */
  rhythm: CounterRhythm | null;
  /** 0042: packages they can still use, with sessions left. */
  packages?: HeldPackage[];
  /** 0045: others on the same number (main customer first). */
  family?: { id: string; name: string; isMain: boolean }[];
}

export interface CounterCardContext {
  timeZone?: string | null;
  salonType?: "salon" | "parlour" | "unisex" | null;
}

export async function getCounterCustomerCard(
  businessId: string,
  customerId: string,
  supabase: SupabaseClient = createClient(),
  context: CounterCardContext = {}
): Promise<CounterCustomerCard | null> {
  const { data: customer, error } = await supabase
    .from("customers")
    .select("*")
    .eq("business_id", businessId)
    .eq("id", customerId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!customer) return null;

  const familyPromise = supabase
    .from("customers")
    .select("id, name, family_of")
    .eq("business_id", businessId)
    .eq("phone", (customer as { phone: string }).phone)
    .limit(20)
    .then((r) => (r.error ? [] : ((r.data ?? []) as FamilyPerson[])));
  const [eventsResult, billsResult, servicesResult, learned] = await Promise.all([
    supabase
      .from("customer_events")
      .select("occurred_at, service, event_type, amount")
      .eq("customer_id", customerId)
      .eq("event_type", "visit")
      .order("occurred_at", { ascending: false })
      .limit(200),
    supabase
      .from("bills")
      .select("id, bill_number, billed_at, total")
      .eq("customer_id", customerId)
      .is("voided_at", null)
      .order("billed_at", { ascending: false })
      .limit(30),
    supabase.from("services").select("name, default_return_days").eq("business_id", businessId).limit(500),
    loadLearnedCycles(supabase, businessId),
  ]);
  if (eventsResult.error) throw new Error(eventsResult.error.message);
  if (billsResult.error) throw new Error(billsResult.error.message);

  const billIds = (billsResult.data ?? []).map((b) => b.id as string);
  let items: (CardBillItem & { bill_id: string; note: string | null })[] = [];
  if (billIds.length > 0) {
    const { data: itemRows, error: itemsError } = await supabase
      .from("bill_items")
      .select("bill_id, service_name, service_id, unit_price, staff_member_id, staff_name, note, created_at")
      .in("bill_id", billIds)
      .limit(300);
    if (itemsError) throw new Error(itemsError.message);
    items = ((itemRows ?? []) as typeof items).map((i) => ({ ...i, unit_price: Number(i.unit_price) }));
  }

  const [{ data: credits }, packages] = await Promise.all([
    supabase.from("wallet_credits").select("remaining, expires_at").eq("customer_id", customerId).gt("remaining", 0).limit(200),
    listHeldPackages(supabase, businessId, customerId),
  ]);
  const now = new Date();
  const liveCredits = (credits ?? []) as WalletCredit[];

  const history: CardHistoryBill[] = (billsResult.data ?? []).slice(0, 5).map((b) => ({
    id: b.id as string,
    bill_number: b.bill_number as number,
    billed_at: b.billed_at as string,
    total: Number(b.total),
    items: items.filter((i) => i.bill_id === b.id).map((i) => ({ service_name: i.service_name, staff_name: i.staff_name, note: i.note })),
  }));

  const row = customer as CustomerRow;
  const ownerReturnDays: Record<string, number> = {};
  for (const svc of (servicesResult.data ?? []) as { name: string; default_return_days: number | null }[]) {
    if (svc.default_return_days && svc.default_return_days > 0) ownerReturnDays[normalizeServiceName(svc.name)] = svc.default_return_days;
  }
  let rhythm: CounterRhythm | null = null;
  try {
    rhythm = buildCounterRhythm(
      { id: row.id, name: row.name, phone: row.phone, gender: row.gender ?? null, canMessage: canMessageCustomer(row), lastMessagedAt: null },
      ((eventsResult.data ?? []) as { occurred_at: string; service: string | null; amount: number | null }[]).map((e) => ({
        customerId: row.id,
        at: e.occurred_at,
        service: e.service,
        amount: e.amount === null ? null : Number(e.amount),
        billId: null,
        staff: null,
      })),
      { now, timeZone: context.timeZone || DEFAULT_BUSINESS_TIMEZONE, salonType: context.salonType ?? null, ownerReturnDays },
      learned
    );
  } catch {
    rhythm = null; // suggestions are a nice-to-have; never block billing
  }

  return {
    customer: row,
    rhythm,
    ...summariseCustomerCard(eventsResult.data ?? [], items),
    walletBalance: walletBalance(liveCredits, now),
    walletNextExpiry: nextWalletExpiry(liveCredits, now),
    stampCount: Number(row.stamp_count ?? 0),
    history,
    packages,
    family: familyOf(row, await familyPromise).map((p) => ({ id: p.id, name: p.name, isMain: p.isMain })),
  };
}

export interface DayEndReport {
  bill_count: number;
  total_sales: number;
  total_discount: number;
  by_payment_mode: Partial<Record<"cash" | "upi" | "card", { count: number; amount: number }>>;
  by_staff: { staff: string; amount: number; items: number }[];
  top_services: { service: string; count: number; amount: number }[];
  new_customers: number;
  returning_customers: number;
  guest_bills: number;
  /** 0038: bills paid part cash / part UPI / part card (each part is in its own column). */
  split_bills?: number;
  /** 0039: bills fixed (cancelled) at the counter; not in any total. */
  fixed_bills?: number;
  /** Milestone 4 (present once migration 0022 is applied). */
  total_collected?: number;
  wallet_used?: number;
  cashback_given?: number;
  stamp_rewards?: number;
}

export async function getDayEndReport(
  businessId: string,
  fromIso: string,
  toIso: string,
  supabase: SupabaseClient = createClient()
): Promise<DayEndReport | null> {
  const { data, error } = await supabase.rpc("day_end_report", { p_business_id: businessId, p_from: fromIso, p_to: toIso });
  if (error) {
    console.error("[counter] Day-end report failed.", error.message);
    return null;
  }
  return data as DayEndReport;
}

export async function getBillWithItems(
  businessId: string,
  billId: string,
  supabase: SupabaseClient = createClient()
): Promise<{ bill: BillRow; items: BillItemRow[] } | null> {
  const [billResult, itemsResult] = await Promise.all([
    supabase.from("bills").select("*").eq("business_id", businessId).eq("id", billId).maybeSingle(),
    supabase.from("bill_items").select("*").eq("business_id", businessId).eq("bill_id", billId).order("created_at"),
  ]);
  if (billResult.error) throw new Error(billResult.error.message);
  if (itemsResult.error) throw new Error(itemsResult.error.message);
  if (!billResult.data) return null;
  return { bill: billResult.data as BillRow, items: (itemsResult.data ?? []) as BillItemRow[] };
}

/** Milestone 4 — a customer's bills with their lines, newest first, for the
 * service history on the customer profile (limited to the last 20). */
export async function listBillsForCustomer(
  businessId: string,
  customerId: string,
  supabase: SupabaseClient = createClient()
): Promise<(BillRow & { items: BillItemRow[] })[]> {
  const { data: bills, error } = await supabase
    .from("bills")
    .select("*")
    .eq("business_id", businessId)
    .eq("customer_id", customerId)
    .is("voided_at", null)
    .order("billed_at", { ascending: false })
    .limit(20);
  if (error) {
    console.error("[counter] Couldn't load bills.", error.message);
    return [];
  }
  const rows = (bills ?? []) as BillRow[];
  if (rows.length === 0) return [];
  const { data: items } = await supabase.from("bill_items").select("*").in("bill_id", rows.map((b) => b.id)).order("created_at");
  const all = (items ?? []) as BillItemRow[];
  return rows.map((b) => ({ ...b, items: all.filter((i) => i.bill_id === b.id) }));
}
