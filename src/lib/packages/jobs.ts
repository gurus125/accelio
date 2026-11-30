/**
 * Packages, on each scheduler tick (service-role client):
 *  - packages past their date are marked expired;
 *  - a week before a package expires with sessions left, the customer gets
 *    the approved "offer" template ("your 5 facials package still has 2
 *    sessions left. Use them before 28 Jan"), once, in business hours, if
 *    they agreed to WhatsApp.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { canMessageCustomer } from "@/lib/consent";
import { isWithinBusinessHours } from "@/lib/automations/eligibility";
import { getBusinessTimeZone } from "@/lib/dates";
import { isWhatsAppEnvConfigured } from "@/lib/whatsapp/config";
import { prepareWhatsAppSend } from "@/lib/templates/prepare";
import { sendPlanned } from "@/lib/whatsapp/send-planned";
import type { BusinessRow, CustomerRow } from "@/types/database";
import { PACKAGE_REMIND_DAYS, expiryOfferText } from "./packages";

export interface PackageRunSummary {
  expired: number;
  reminded: number;
  skipped: number;
}

export async function runPackageJobs(admin: SupabaseClient, now: Date = new Date()): Promise<PackageRunSummary> {
  const summary: PackageRunSummary = { expired: 0, reminded: 0, skipped: 0 };
  const { data: expired, error } = await admin
    .from("customer_packages")
    .update({ status: "expired" })
    .eq("status", "active")
    .lt("expires_at", now.toISOString())
    .select("id");
  if (error) {
    // Tables exist once migration 0042 is applied.
    console.error("[packages] Couldn't update expired packages.", error.message);
    return summary;
  }
  summary.expired = expired?.length ?? 0;
  if (!isWhatsAppEnvConfigured) return summary;

  const until = new Date(now.getTime() + PACKAGE_REMIND_DAYS * 86_400_000).toISOString();
  type Expiring = { id: string; business_id: string; customer_id: string; name: string; expires_at: string; customer_package_items: { remaining: number }[] | null };
  const expiring = await fetchAllPages<Expiring>((a, b) =>
    admin
      .from("customer_packages")
      .select("id, business_id, customer_id, name, expires_at, customer_package_items(remaining)")
      .eq("status", "active")
      .is("reminded_at", null)
      .gt("expires_at", now.toISOString())
      .lte("expires_at", until)
      .order("id")
      .range(a, b)
  ).catch(() => [] as Expiring[]);

  const businesses = new Map<string, BusinessRow | null>();
  for (const p of expiring) {
    const left = (p.customer_package_items ?? []).reduce((a, i) => a + Number(i.remaining), 0);
    const markReminded = () => admin.from("customer_packages").update({ reminded_at: now.toISOString() }).eq("id", p.id);
    if (left <= 0) {
      await markReminded();
      continue;
    }
    if (!businesses.has(p.business_id)) {
      const { data } = await admin.from("businesses").select("*").eq("id", p.business_id).maybeSingle();
      businesses.set(p.business_id, (data as BusinessRow | null) ?? null);
    }
    const business = businesses.get(p.business_id);
    if (!business) continue;
    const timeZone = getBusinessTimeZone(business);
    if (!isWithinBusinessHours(now, timeZone)) continue; // later tick
    const { data: c } = await admin.from("customers").select("*").eq("id", p.customer_id).maybeSingle();
    const customer = c as CustomerRow | null;
    if (!customer || !canMessageCustomer(customer)) {
      await markReminded();
      summary.skipped++;
      continue;
    }
    const expiresOn = new Date(p.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone });
    const plan = await prepareWhatsAppSend({
      business,
      recipient: { customerId: customer.id, name: customer.name },
      purpose: "offer",
      forceTemplate: true,
      supabase: admin,
      now,
      extraValues: { offer_text: expiryOfferText(p.name, left, expiresOn) },
    });
    if (!plan.ok) {
      summary.skipped++; // template not approved yet: try again later
      continue;
    }
    const sent = await sendPlanned(admin, business, customer, plan, "package_expiry");
    if (sent.ok) {
      await markReminded();
      summary.reminded++;
    } else summary.skipped++;
  }
  return summary;
}
