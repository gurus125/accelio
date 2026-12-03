/**
 * Marketing mode, server side: the WhatsApp JOIN (QR at the counter) and the
 * stale-data check that pauses reminders when visit data is out of date.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { businessTemplateLanguage, prepareWhatsAppSend } from "@/lib/templates/prepare";
import { sendPlanned } from "@/lib/whatsapp/send-planned";
import type { BusinessRow, CustomerRow } from "@/types/database";
import { optInIsNewer } from "@/lib/consent";
import { billingMode, shouldSendJoinWelcome, visitDataIsStale, welcomeText } from "./visits";

/** When the newest visit (bill, upload, quick visit or check-in) was saved. */
export async function lastVisitDataAt(supabase: SupabaseClient, businessId: string): Promise<string | null> {
  const { data } = await supabase
    .from("customer_events")
    .select("created_at")
    .eq("business_id", businessId)
    .eq("event_type", "visit")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { created_at: string } | null)?.created_at ?? null;
}

/**
 * Reminders pause for a salon on its own billing software when its visit data
 * is old: otherwise someone who came yesterday could be reminded today.
 * (Salons billing in Accelio always have fresh data.)
 */
export async function remindersPausedForStaleData(supabase: SupabaseClient, business: BusinessRow, now: Date = new Date()): Promise<boolean> {
  if (billingMode(business.billing_mode) !== "external") return false;
  return visitDataIsStale(await lastVisitDataAt(supabase, business.id), now);
}

/**
 * A customer sent "JOIN …" (from the QR at the counter). Their own message is
 * their yes to reminders and offers. They're added (or updated), checked in
 * for today when the salon uses its own billing software, and welcomed.
 */
export async function handleJoinMessage(
  admin: SupabaseClient,
  business: BusinessRow,
  phone: string,
  profileName: string | null,
  receivedAt: string
): Promise<string | null> {
  const consent = { whatsapp_consent: true, consent_source: "whatsapp", consent_at: receivedAt, opted_out_at: null };
  const { data: existing } = await admin.from("customers").select("*").eq("business_id", business.id).eq("phone", phone).is("family_of", null).maybeSingle();
  let customer = existing as CustomerRow | null;
  if (customer) {
    // A JOIN is the customer's own yes, unless they sent STOP after it
    // (messages can arrive out of order).
    if (optInIsNewer(customer.opted_out_at, receivedAt)) {
      await admin.from("customers").update(consent).eq("id", customer.id);
    } else {
      return customer.id;
    }
  } else {
    const name = (profileName ?? "").trim().slice(0, 80) || `Customer ${phone.slice(-4)}`;
    const { data, error } = await admin.from("customers").insert({ business_id: business.id, phone, name, ...consent }).select("*").single();
    if (error || !data) {
      console.error("[marketing-mode] Couldn't add a customer from JOIN.", error?.message);
      return null;
    }
    customer = data as CustomerRow;
  }

  if (billingMode(business.billing_mode) === "external") {
    const day = businessDateKey(new Date(receivedAt), getBusinessTimeZone(business));
    await admin
      .from("customer_events")
      .upsert(
        [{ business_id: business.id, customer_id: customer.id, event_type: "visit", occurred_at: receivedAt, notes: "Checked in with the QR", external_ref: `join|${phone}|${day}` }],
        { onConflict: "business_id,external_ref", ignoreDuplicates: true }
      );
  }

  // Welcome once per customer, and at most JOIN_WELCOME_HOURLY_CAP an hour
  // per salon (a QR code posted online can't run up the message bill).
  const hourAgo = new Date(Date.parse(receivedAt) - 60 * 60 * 1000).toISOString();
  const [{ count: welcomedBefore }, { count: welcomesLastHour }] = await Promise.all([
    admin.from("messages").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("customer_id", customer.id).eq("opportunity_type", "join_welcome"),
    admin.from("messages").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("opportunity_type", "join_welcome").gte("created_at", hourAgo),
  ]);
  if (!shouldSendJoinWelcome({ alreadyWelcomed: (welcomedBefore ?? 0) > 0, welcomesLastHour: welcomesLastHour ?? 0 })) return customer.id;

  // They just wrote to us, so a normal welcome message is allowed.
  const plan = await prepareWhatsAppSend({
    business,
    recipient: { customerId: customer.id, name: customer.name },
    purpose: "offer",
    freeformText: welcomeText(businessTemplateLanguage(business), business.name),
    lastInboundAt: receivedAt,
    supabase: admin,
  });
  await sendPlanned(admin, business, customer, plan, "join_welcome");
  return customer.id;
}
