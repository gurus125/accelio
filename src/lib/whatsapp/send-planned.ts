/**
 * Sends one prepared WhatsApp message to a customer the standard way:
 * reserve it against the plan's monthly messages, send it, and record the
 * result. Used by feedback, the QR welcome and similar one-off sends.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { getActiveWhatsAppConnection, markMessageFailed, markMessageSent, reserveWhatsAppMessage } from "@/lib/whatsapp/queries";
import { normalizePhoneForWhatsApp } from "@/lib/whatsapp/phone";
import { dispatchWhatsAppMessage, messageRecordFields } from "@/lib/whatsapp/send";
import { getWhatsAppReservationContext } from "@/lib/billing/limits";
import { planText } from "@/lib/templates/plan";
import type { prepareWhatsAppSend } from "@/lib/templates/prepare";
import type { BusinessRow, CustomerRow } from "@/types/database";

/** Reserve (counts toward the plan's messages), send, and record one message. */
export async function sendPlanned(
  admin: SupabaseClient,
  business: BusinessRow,
  customer: CustomerRow,
  plan: Awaited<ReturnType<typeof prepareWhatsAppSend>>,
  kind: string
): Promise<{ ok: true; messageId: string } | { ok: false }> {
  if (!plan.ok) return { ok: false };
  const to = normalizePhoneForWhatsApp(customer.phone);
  const connection = await getActiveWhatsAppConnection(business.id, admin);
  const reservationContext = await getWhatsAppReservationContext(business.id, admin);
  if (!to || !connection || !reservationContext) return { ok: false };
  const { messageType, templateName } = messageRecordFields(plan);
  const reservation = await reserveWhatsAppMessage(
    {
      businessId: business.id,
      customerId: customer.id,
      opportunityType: kind,
      messageType,
      templateName,
      content: planText(plan),
      periodStart: reservationContext.periodStart,
      limit: reservationContext.limit,
    },
    admin
  );
  if (!reservation || !reservation.isNewReservation) return { ok: false };
  const result = await dispatchWhatsAppMessage({ phoneNumberId: connection.phone_number_id, to, plan });
  if (result.ok) {
    await markMessageSent(reservation.message.id, result.providerMessageId, admin);
    return { ok: true, messageId: reservation.message.id };
  }
  await markMessageFailed(reservation.message.id, result.error, admin);
  return { ok: false };
}

