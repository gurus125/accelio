"use server";

import { revalidatePath } from "next/cache";
import { requireOwner, requireStaffOrOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { chunk } from "@/lib/supabase/paginate";
import { getBusinessTimeZone, businessDateKey } from "@/lib/dates";
import { importedVisitInstant } from "@/lib/import/events";
import { normalizeIndianMobile, INVALID_PHONE_MESSAGE } from "@/lib/phone";
import { refreshCustomerInsight, refreshInsightCache } from "@/lib/intelligence/queries";
import { visitRef, type UploadedVisit } from "./visits";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

/** Settings: bills made in Accelio, or in the salon's own billing software. */
export async function setBillingMode(mode: "accelio" | "external"): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  if (mode !== "accelio" && mode !== "external") return { error: "Choose one." };
  const { error } = await createClient().from("businesses").update({ billing_mode: mode }).eq("id", business.id);
  if (error) return { error: "Couldn't save (is migration 0041 applied?)." };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return {};
}

const MAX_BATCH = 300;
const placeholderName = (phone: string) => `Customer ${phone.slice(-4)}`;

/**
 * One batch of uploaded visits. New numbers become customers (not yet agreed
 * to WhatsApp: they join with the QR or say Yes to a bill); every row becomes
 * a visit, except rows already uploaded before (same phone, date, service,
 * amount), which are skipped.
 */
export async function importVisitBatch(rows: UploadedVisit[]): Promise<Result<{ added: number; duplicates: number; newCustomers: number; skipped: number }>> {
  let membership;
  try {
    membership = await requireStaffOrOwner();
  } catch {
    return { error: "You need to be part of a business to do that." };
  }
  const { business } = membership;
  if (!Array.isArray(rows) || rows.length === 0) return { added: 0, duplicates: 0, newCustomers: 0, skipped: 0 };
  if (rows.length > MAX_BATCH) return { error: `At most ${MAX_BATCH} rows per batch.` };
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(new Date(), timeZone);

  // Never trust the browser's reading of the file: check every row again.
  let skipped = 0;
  const clean: UploadedVisit[] = [];
  for (const r of rows) {
    const phone = normalizeIndianMobile(r.phone);
    const dateOk = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date <= today;
    if (!phone || !dateOk) {
      skipped++;
      continue;
    }
    const amount = typeof r.amount === "number" && Number.isFinite(r.amount) && r.amount >= 0 && r.amount < 10_000_000 ? Math.round(r.amount * 100) / 100 : null;
    const service = typeof r.service === "string" ? r.service.trim().slice(0, 80) || null : null;
    const name = typeof r.name === "string" ? r.name.trim().slice(0, 80) || null : null;
    clean.push({ ...r, phone, amount, service, name, ref: visitRef(phone, r.date, service, amount) });
  }

  const supabase = createClient();
  const phones = Array.from(new Set(clean.map((r) => r.phone)));
  const idByPhone = new Map<string, string>();
  for (const part of chunk(phones, 100)) {
    const { data, error } = await supabase.from("customers").select("id, phone").eq("business_id", business.id).is("family_of", null).in("phone", part);
    if (error) return { error: "Couldn't read your customers. Please try again." };
    for (const c of (data ?? []) as { id: string; phone: string }[]) idByPhone.set(c.phone, c.id);
  }
  const newOnes = phones.filter((p) => !idByPhone.has(p));
  let newCustomers = 0;
  for (const part of chunk(newOnes, 100)) {
    const insert = part.map((phone) => ({ business_id: business.id, phone, name: clean.find((r) => r.phone === phone && r.name)?.name ?? placeholderName(phone) }));
    const { data, error } = await supabase.from("customers").insert(insert).select("id, phone");
    if (error) {
      // A number added by someone else at the same moment: read it back.
      const { data: again } = await supabase.from("customers").select("id, phone").eq("business_id", business.id).is("family_of", null).in("phone", part);
      for (const c of (again ?? []) as { id: string; phone: string }[]) idByPhone.set(c.phone, c.id);
      continue;
    }
    for (const c of (data ?? []) as { id: string; phone: string }[]) idByPhone.set(c.phone, c.id);
    newCustomers += data?.length ?? 0;
  }

  const events = clean
    .filter((r) => idByPhone.has(r.phone))
    .map((r) => ({
      business_id: business.id,
      customer_id: idByPhone.get(r.phone)!,
      event_type: "visit",
      service: r.service,
      amount: r.amount,
      occurred_at: importedVisitInstant(r.date, timeZone),
      notes: "From your billing software",
      external_ref: r.ref,
    }));
  // Same visit twice in one file: keep one.
  const unique = Array.from(new Map(events.map((e) => [e.external_ref, e])).values());
  let added = 0;
  for (const part of chunk(unique, 150)) {
    const { data, error } = await supabase.from("customer_events").upsert(part, { onConflict: "business_id,external_ref", ignoreDuplicates: true }).select("id");
    if (error) {
      console.error("[marketing-mode] Visit upload failed.", error.message);
      return { error: "Couldn't save the visits (is migration 0041 applied?)." };
    }
    added += data?.length ?? 0;
  }
  return { added, duplicates: events.length - added, newCustomers, skipped };
}

/** After the last batch: recalculate who is due, so reminders and the morning list use the new visits. */
export async function finishVisitUpload(): Promise<void> {
  try {
    const { business } = await requireStaffOrOwner();
    await refreshInsightCache(business);
  } catch {
    // The nightly run catches up.
  }
  revalidatePath("/dashboard");
}

export interface QuickVisitInput {
  phone: string;
  name?: string | null;
  service: string | null;
  amount: number | null;
}

/** A visit typed in a few seconds (the bill itself was made in the salon's own software). */
export async function logQuickVisit(input: QuickVisitInput): Promise<Result<{ customerId: string; isNew: boolean }>> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch {
    return { error: "You need to be part of a business to do that." };
  }
  const phone = normalizeIndianMobile(input.phone);
  if (!phone) return { error: INVALID_PHONE_MESSAGE };
  const supabase = createClient();
  const { data: existing } = await supabase.from("customers").select("id").eq("business_id", business.id).eq("phone", phone).is("family_of", null).maybeSingle();
  let customerId = (existing as { id: string } | null)?.id ?? null;
  const isNew = !customerId;
  if (!customerId) {
    const name = (input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
    if (!name) return { error: "New customer: enter their name." };
    const { data, error } = await supabase.from("customers").insert({ business_id: business.id, phone, name }).select("id").single();
    if (error || !data) return { error: "Couldn't add the customer." };
    customerId = (data as { id: string }).id;
  }
  const amount = typeof input.amount === "number" && Number.isFinite(input.amount) && input.amount >= 0 ? Math.round(input.amount * 100) / 100 : null;
  const { error } = await supabase.from("customer_events").insert({
    business_id: business.id,
    customer_id: customerId,
    event_type: "visit",
    service: input.service?.trim().slice(0, 80) || null,
    amount,
    occurred_at: new Date().toISOString(),
    notes: "Quick visit",
  });
  if (error) return { error: "Couldn't save the visit." };
  await refreshCustomerInsight(business, customerId, supabase).catch(() => null);
  return { customerId, isNew };
}
