/**
 * Milestone 4 — sends the WhatsApp bill (utility template, v2) after a
 * bill is saved: items, total, the loyalty line (stamps / wallet) and the
 * "Get reminders and offers? Yes / No" buttons that record consent.
 *
 * A bill is a transactional message the customer expects, so it doesn't
 * need marketing consent — but it is never sent to someone who replied
 * STOP, and it uses the approved template even inside the 24h window so
 * the consent buttons are always there.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getActiveWhatsAppConnection, markMessageFailed, markMessageSent, reserveWhatsAppMessage } from "@/lib/whatsapp/queries";
import { isWhatsAppEnvConfigured } from "@/lib/whatsapp/config";
import { dispatchWhatsAppMessage, messageRecordFields } from "@/lib/whatsapp/send";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";
import { getWhatsAppReservationContext } from "@/lib/billing/limits";
import { prepareWhatsAppSend, businessTemplateLanguage } from "@/lib/templates/prepare";
import { planText } from "@/lib/templates/plan";
import { getBusinessTimeZone } from "@/lib/dates";
import { getBillWithItems } from "./queries";
import { buildLoyaltyLine, formatBillItems, nextWalletExpiry, rewardLabel, stampStatus, walletBalance, type WalletCredit } from "./loyalty";
import type { BusinessRow, CustomerRow } from "@/types/database";

/** `notConnected` marks the one skip the counter stays quiet about: salons
 * without WhatsApp Business share bills from their own WhatsApp instead. */
export type WhatsAppBillResult = { status: "sent" | "skipped" | "failed"; message: string; notConnected?: boolean };

function formatDay(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone });
}

function amount(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString("en-IN") : n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function sendWhatsAppBill(
  business: BusinessRow,
  billId: string,
  supabase: SupabaseClient = createClient()
): Promise<WhatsAppBillResult> {
  if (business.send_whatsapp_bills === false) return { status: "skipped", message: "WhatsApp bills are turned off in Settings." };

  const found = await getBillWithItems(business.id, billId, supabase);
  if (!found) return { status: "failed", message: "Bill not found." };
  const { bill, items } = found;
  if (!bill.customer_id) return { status: "skipped", message: "Guest bill — no number to send to." };

  const { data: customerData } = await supabase.from("customers").select("*").eq("business_id", business.id).eq("id", bill.customer_id).maybeSingle();
  const customer = customerData as CustomerRow | null;
  if (!customer) return { status: "failed", message: "Customer not found." };
  if (customer.opted_out_at) return { status: "skipped", message: "Customer replied STOP — no WhatsApp messages." };

  const to = normalizePhoneForWhatsApp(customer.phone);
  if (!to) return { status: "skipped", message: "Customer's number isn't a valid WhatsApp number." };

  const connection = await getActiveWhatsAppConnection(business.id, supabase);
  if (!isWhatsAppEnvConfigured || !connection) return { status: "skipped", message: "WhatsApp isn't connected.", notConnected: true };

  const timeZone = getBusinessTimeZone(business);
  const language = businessTemplateLanguage(business);
  const now = new Date();

  const { data: credits } = await supabase.from("wallet_credits").select("remaining, expires_at").eq("customer_id", customer.id).gt("remaining", 0).limit(200);
  const live = (credits ?? []) as WalletCredit[];
  const nextExpiry = nextWalletExpiry(live, now);
  const settings = {
    target: Number(business.stamp_target ?? 0),
    rewardType: (business.stamp_reward_type ?? "percent") as "percent" | "amount",
    rewardValue: Number(business.stamp_reward_value ?? 0),
  };
  const loyaltyLine = buildLoyaltyLine({
    language,
    stamps: { ...stampStatus(Number(customer.stamp_count ?? 0), settings), label: rewardLabel(settings, language), usedNow: bill.stamp_reward_applied === true },
    wallet: {
      balance: walletBalance(live, now),
      earnedNow: Number(bill.cashback_earned ?? 0),
      usedNow: Number(bill.wallet_used ?? 0),
      expiresOn: nextExpiry ? formatDay(nextExpiry, timeZone) : null,
    },
  });

  const plan = await prepareWhatsAppSend({
    business,
    recipient: { customerId: customer.id, name: customer.name },
    purpose: "whatsapp_bill",
    forceTemplate: true,
    supabase,
    now,
    extraValues: {
      bill_items: formatBillItems(items.map((i) => ({ service_name: i.service_name, quantity: i.quantity, line_total: Number(i.line_total) }))),
      bill_total: amount(Number(bill.total)),
      bill_date: formatDay(bill.billed_at, timeZone),
      loyalty_line: loyaltyLine,
    },
  });
  if (!plan.ok) return { status: "skipped", message: plan.error };

  // One WhatsApp bill per bill: a second tap (or a retry minutes later)
  // doesn't send or charge again. A failed send can be retried.
  const { count: alreadySent } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id)
    .eq("opportunity_type", `bill:${bill.id}`)
    .in("status", ["sending", "sent", "delivered", "read"]);
  if ((alreadySent ?? 0) > 0) return { status: "sent", message: "WhatsApp bill already sent." };

  const reservationContext = await getWhatsAppReservationContext(business.id, supabase);
  if (!reservationContext) return { status: "failed", message: "Your business's billing couldn't be verified." };
  const { messageType, templateName } = messageRecordFields(plan);
  const reservation = await reserveWhatsAppMessage(
    {
      businessId: business.id,
      customerId: customer.id,
      opportunityType: `bill:${bill.id}`,
      messageType,
      templateName,
      content: planText(plan),
      periodStart: reservationContext.periodStart,
      limit: reservationContext.limit,
    },
    supabase
  );
  if (!reservation) return { status: "skipped", message: "Your plan's WhatsApp message limit is reached." };
  if (!reservation.isNewReservation) return { status: "sent", message: "WhatsApp bill already sent." };

  const result = await dispatchWhatsAppMessage({ phoneNumberId: connection.phone_number_id, to, plan });
  if (!result.ok) {
    await markMessageFailed(reservation.message.id, result.error, supabase);
    return { status: "failed", message: result.error };
  }
  await markMessageSent(reservation.message.id, result.providerMessageId, supabase);
  return { status: "sent", message: "WhatsApp bill sent." };
}
