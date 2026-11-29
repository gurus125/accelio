/**
 * Milestone 4 — cashback expiry reminders. Runs on every scheduler tick
 * (POST /api/automations/run) with the service-role client: customers whose
 * wallet cashback expires within WALLET_REMINDER_DAYS_BEFORE days get one
 * reminder (wallet_expiry template), during business hours, only if they
 * agreed to WhatsApp messages and haven't opted out.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { canMessageCustomer } from "@/lib/consent";
import { isWithinBusinessHours } from "@/lib/automations/eligibility";
import { getBusinessTimeZone } from "@/lib/dates";
import { getActiveWhatsAppConnection, markMessageFailed, markMessageSent, reserveWhatsAppMessage } from "@/lib/whatsapp/queries";
import { isWhatsAppEnvConfigured } from "@/lib/whatsapp/config";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";
import { dispatchWhatsAppMessage, messageRecordFields } from "@/lib/whatsapp/send";
import { getWhatsAppReservationContext } from "@/lib/billing/limits";
import { prepareWhatsAppSend } from "@/lib/templates/prepare";
import { planText } from "@/lib/templates/plan";
import { groupExpiringCredits, WALLET_REMINDER_DAYS_BEFORE, type ExpiringCredit } from "./loyalty";
import type { BusinessRow, CustomerRow } from "@/types/database";

export interface WalletReminderSummary {
  sent: number;
  skipped: number;
  failed: number;
}

export async function runWalletExpiryReminders(admin: SupabaseClient, now: Date = new Date()): Promise<WalletReminderSummary> {
  const summary: WalletReminderSummary = { sent: 0, skipped: 0, failed: 0 };
  if (!isWhatsAppEnvConfigured) return summary;

  const until = new Date(now.getTime() + WALLET_REMINDER_DAYS_BEFORE * 86_400_000).toISOString();
  let credits: ExpiringCredit[];
  try {
    credits = await fetchAllPages<ExpiringCredit>((from, to) =>
      admin
        .from("wallet_credits")
        .select("id, business_id, customer_id, remaining, expires_at")
        .gt("remaining", 0)
        .is("reminded_at", null)
        .gt("expires_at", now.toISOString())
        .lte("expires_at", until)
        .order("id")
        .range(from, to)
    );
  } catch (err) {
    // Table only exists once migration 0022 is applied.
    console.error("[wallet-reminders] Couldn't load expiring credits.", err instanceof Error ? err.message : err);
    return summary;
  }

  const groups = groupExpiringCredits(credits);
  const businesses = new Map<string, BusinessRow | null>();
  const markReminded = (ids: string[]) => admin.from("wallet_credits").update({ reminded_at: now.toISOString() }).in("id", ids);

  for (const group of groups) {
    if (!businesses.has(group.businessId)) {
      const { data } = await admin.from("businesses").select("*").eq("id", group.businessId).maybeSingle();
      businesses.set(group.businessId, (data as BusinessRow | null) ?? null);
    }
    const business = businesses.get(group.businessId);
    if (!business) continue;
    const timeZone = getBusinessTimeZone(business);
    if (!isWithinBusinessHours(now, timeZone)) continue; // try again on a later tick

    const { data: customerData } = await admin.from("customers").select("*").eq("id", group.customerId).maybeSingle();
    const customer = customerData as CustomerRow | null;
    const to = customer ? normalizePhoneForWhatsApp(customer.phone) : null;
    if (!customer || !to || !canMessageCustomer(customer)) {
      await markReminded(group.creditIds); // never reminded — but don't re-check every tick
      summary.skipped++;
      continue;
    }

    const connection = await getActiveWhatsAppConnection(business.id, admin);
    if (!connection) continue;

    const plan = await prepareWhatsAppSend({
      business,
      recipient: { customerId: customer.id, name: customer.name },
      purpose: "wallet_expiry",
      forceTemplate: true,
      supabase: admin,
      now,
      extraValues: {
        wallet_amount: Number.isInteger(group.amount) ? String(group.amount) : group.amount.toFixed(2),
        expiry_date: new Date(group.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone }),
      },
    });
    if (!plan.ok) {
      // Usually "template not approved yet" — leave unmarked so it goes out once approved.
      summary.skipped++;
      continue;
    }

    const reservationContext = await getWhatsAppReservationContext(business.id, admin);
    if (!reservationContext) {
      summary.skipped++;
      continue;
    }
    const { messageType, templateName } = messageRecordFields(plan);
    const reservation = await reserveWhatsAppMessage(
      {
        businessId: business.id,
        customerId: customer.id,
        opportunityType: "wallet_expiry",
        messageType,
        templateName,
        content: planText(plan),
        periodStart: reservationContext.periodStart,
        limit: reservationContext.limit,
      },
      admin
    );
    if (!reservation) {
      summary.skipped++;
      continue;
    }
    await markReminded(group.creditIds);
    if (!reservation.isNewReservation) continue;

    const result = await dispatchWhatsAppMessage({ phoneNumberId: connection.phone_number_id, to, plan });
    if (result.ok) {
      await markMessageSent(reservation.message.id, result.providerMessageId, admin);
      summary.sent++;
    } else {
      await markMessageFailed(reservation.message.id, result.error, admin);
      summary.failed++;
    }
  }
  return summary;
}
