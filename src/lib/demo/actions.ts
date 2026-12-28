"use server";

/**
 * Fills an EMPTY account with a realistic demo salon (for showing Accelio
 * to salon owners). Marks the business as a demo first (migration 0029):
 * a demo business can never connect WhatsApp, so none of the made-up
 * numbers can ever be messaged.
 */

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBusinessTimeZone } from "@/lib/dates";
import { DEMO_STAFF, generateDemoSalon } from "./generate";
import { planDemoBills } from "./plan";
import { invalidateInsightCache } from "@/lib/intelligence/queries";

const DEMO_CUSTOMERS = 120;
const BATCH = 500;

function chunks<T>(rows: T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export async function seedDemoSalon(): Promise<{ error?: string; customers?: number; bills?: number }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  const supabase = createClient();

  const { count } = await supabase.from("customers").select("id", { count: "exact", head: true }).eq("business_id", business.id);
  if ((count ?? 0) > 0) return { error: "Demo data only fills an empty account. Make a separate account for demos." };
  const { data: connection } = await supabase.from("whatsapp_connections").select("id").eq("business_id", business.id).maybeSingle();
  if (connection) return { error: "This account has WhatsApp set up, so it can't be a demo. Make a separate account for demos." };

  const { error: demoError } = await supabase
    .from("businesses")
    .update({ is_demo: true, salon_type: business.salon_type ?? "unisex" })
    .eq("id", business.id);
  if (demoError) return { error: `Couldn't mark this as a demo salon (is migration 0029 applied?): ${demoError.message}` };

  const timeZone = getBusinessTimeZone(business);
  const data = generateDemoSalon(DEMO_CUSTOMERS, new Date());

  try {
    // Price list and staff (keep anything already there).
    const { data: existingServices } = await supabase.from("services").select("name").eq("business_id", business.id).limit(500);
    const have = new Set(((existingServices ?? []) as { name: string }[]).map((s) => s.name.toLowerCase()));
    const newServices = data.services
      .filter((s) => !have.has(s.name.toLowerCase()))
      .map((s, i) => ({ business_id: business.id, name: s.name, price: s.price, default_return_days: s.returnDays, sort_order: i }));
    if (newServices.length) {
      const { error } = await supabase.from("services").insert(newServices);
      if (error) throw new Error(error.message);
    }
    const { data: existingStaff } = await supabase.from("staff_members").select("id, name").eq("business_id", business.id).limit(100);
    const staffIds = new Map(((existingStaff ?? []) as { id: string; name: string }[]).map((s) => [s.name, s.id]));
    const missingStaff = DEMO_STAFF.filter((n) => !staffIds.has(n)).map((name) => ({ business_id: business.id, name }));
    if (missingStaff.length) {
      const { data: inserted, error } = await supabase.from("staff_members").insert(missingStaff).select("id, name");
      if (error) throw new Error(error.message);
      for (const s of (inserted ?? []) as { id: string; name: string }[]) staffIds.set(s.name, s.id);
    }

    // Customers.
    const customerIds = new Map<string, string>();
    for (const batch of chunks(data.customers)) {
      const { data: inserted, error } = await supabase
        .from("customers")
        .insert(
          batch.map((c) => ({
            business_id: business.id,
            name: c.name,
            phone: c.phone,
            gender: c.gender,
            whatsapp_consent: c.whatsappConsent,
            consent_source: c.whatsappConsent ? "demo" : null,
            consent_at: c.whatsappConsent ? new Date().toISOString() : null,
            notes: "Demo customer",
          }))
        )
        .select("id, phone");
      if (error) throw new Error(error.message);
      const byPhone = new Map(((inserted ?? []) as { id: string; phone: string }[]).map((r) => [r.phone, r.id]));
      for (const c of batch) {
        const id = byPhone.get(c.phone);
        if (id) customerIds.set(c.key, id);
      }
    }

    // Bills, bill lines and the visit events the engine reads.
    const bills = planDemoBills(data, timeZone).filter((b) => customerIds.has(b.customerKey));
    const billIds = new Map<number, string>();
    // Bills can't be inserted directly by signed-in users (only through
    // create_bill(), migration 0043), so the demo writes them with the server
    // key. business_id is always the owner's own business from requireOwner().
    const admin = createAdminClient();
    for (const batch of chunks(bills)) {
      const { data: inserted, error } = await admin
        .from("bills")
        .insert(
          batch.map((b) => ({
            business_id: business.id,
            customer_id: customerIds.get(b.customerKey),
            bill_number: b.billNumber,
            subtotal: b.total,
            discount: 0,
            total: b.total,
            amount_due: b.total,
            payment_mode: b.paymentMode,
            billed_at: b.billedAt,
            notes: "Demo bill",
          }))
        )
        .select("id, bill_number");
      if (error) throw new Error(error.message);
      for (const r of (inserted ?? []) as { id: string; bill_number: number }[]) billIds.set(r.bill_number, r.id);
    }

    const items = bills.flatMap((b) =>
      b.items.map((it) => ({
        business_id: business.id,
        bill_id: billIds.get(b.billNumber),
        service_name: it.service,
        unit_price: it.price,
        quantity: 1,
        line_total: it.price,
        net_amount: it.price,
        staff_member_id: staffIds.get(it.staff) ?? null,
        staff_name: it.staff,
      }))
    );
    for (const batch of chunks(items)) {
      const { error } = await admin.from("bill_items").insert(batch);
      if (error) throw new Error(error.message);
    }
    const events = bills.flatMap((b) =>
      b.items.map((it) => ({
        business_id: business.id,
        customer_id: customerIds.get(b.customerKey),
        event_type: "visit",
        service: it.service,
        amount: it.price,
        occurred_at: b.billedAt,
        notes: `Bill #${b.billNumber}`,
        bill_id: billIds.get(b.billNumber),
      }))
    );
    for (const batch of chunks(events)) {
      const { error } = await supabase.from("customer_events").insert(batch);
      if (error) throw new Error(error.message);
    }

    // The salon's data was replaced: forecasts made for the old data must not be checked against the new.
    await invalidateInsightCache(business.id, supabase, { keepForecasts: false });
    revalidatePath("/", "layout");
    return { customers: customerIds.size, bills: bills.length };
  } catch (err) {
    return { error: `Demo data stopped part-way: ${err instanceof Error ? err.message : String(err)}` };
  }
}
