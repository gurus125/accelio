/**
 * Feedback requests and replies (server side, service-role client).
 *
 *  runFeedbackRequests: on each scheduler tick, for salons with feedback on,
 *  bills from `feedback_delay_hours` ago (a one-day window) get the
 *  review_request template, if the customer agreed to WhatsApp, isn't opted
 *  out, wasn't asked in the last 30 days, and it's business hours.
 *
 *  handleFeedbackReply: called by the WhatsApp webhook for each customer
 *  message. A 1-5 reply to an open request is stored; then a review link
 *  (happy), the owner is alerted (unhappy), or a thank you.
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
import { businessTemplateLanguage, prepareWhatsAppSend } from "@/lib/templates/prepare";
import { planText } from "@/lib/templates/plan";
import { sendOwnerFreeText } from "@/lib/owner/notifications";
import type { BusinessRow, CustomerRow } from "@/types/database";
import {
  FEEDBACK_COOLDOWN_DAYS,
  FEEDBACK_REPLY_DAYS,
  afterRating,
  askedRecently,
  feedbackBillWindow,
  isValidReviewUrl,
  lowRatingAlertText,
  parseFeedbackReply,
  reviewLinkText,
  thanksText,
} from "./feedback";

export interface FeedbackRunSummary {
  asked: number;
  skipped: number;
  failed: number;
}

/** Reserve (counts toward the plan's messages), send, and record one message. */
async function sendPlanned(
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

export async function runFeedbackRequests(admin: SupabaseClient, now: Date = new Date()): Promise<FeedbackRunSummary> {
  const summary: FeedbackRunSummary = { asked: 0, skipped: 0, failed: 0 };
  if (!isWhatsAppEnvConfigured) return summary;
  let businesses: BusinessRow[];
  try {
    const { data, error } = await admin.from("businesses").select("*").eq("feedback_enabled", true).limit(1000);
    if (error) throw error;
    businesses = (data ?? []) as BusinessRow[];
  } catch (err) {
    // Columns exist once migration 0040 is applied.
    console.error("[feedback] Couldn't load businesses.", err instanceof Error ? err.message : err);
    return summary;
  }

  for (const business of businesses) {
    if (!isWithinBusinessHours(now, getBusinessTimeZone(business))) continue;
    const { from, to } = feedbackBillWindow(now, Number(business.feedback_delay_hours ?? 3));
    const bills = await fetchAllPages<{ id: string; customer_id: string }>((a, b) =>
      admin
        .from("bills")
        .select("id, customer_id")
        .eq("business_id", business.id)
        .not("customer_id", "is", null)
        .is("voided_at", null)
        .gte("billed_at", from.toISOString())
        .lt("billed_at", to.toISOString())
        .order("billed_at")
        .order("id")
        .range(a, b)
    ).catch(() => []);
    if (bills.length === 0) continue;

    const since = new Date(now.getTime() - FEEDBACK_COOLDOWN_DAYS * 86_400_000).toISOString();
    const customerIds = Array.from(new Set(bills.map((b) => b.customer_id)));
    const { data: recent } = await admin
      .from("customer_feedback")
      .select("customer_id, bill_id, requested_at")
      .eq("business_id", business.id)
      .in("customer_id", customerIds.slice(0, 500))
      .gte("requested_at", since);
    const lastAsked = new Map<string, string>();
    const billsAsked = new Set<string>();
    for (const r of (recent ?? []) as { customer_id: string; bill_id: string | null; requested_at: string }[]) {
      if (r.bill_id) billsAsked.add(r.bill_id);
      if (!lastAsked.has(r.customer_id) || lastAsked.get(r.customer_id)! < r.requested_at) lastAsked.set(r.customer_id, r.requested_at);
    }

    for (const bill of bills) {
      if (billsAsked.has(bill.id) || askedRecently(lastAsked.get(bill.customer_id), now)) {
        summary.skipped++;
        continue;
      }
      const { data: c } = await admin.from("customers").select("*").eq("id", bill.customer_id).maybeSingle();
      const customer = c as CustomerRow | null;
      if (!customer || !canMessageCustomer(customer)) {
        summary.skipped++;
        continue;
      }
      // Claim the bill first (unique per bill), so two ticks never both ask.
      const { data: row, error: claimError } = await admin
        .from("customer_feedback")
        .insert({ business_id: business.id, customer_id: customer.id, bill_id: bill.id, requested_at: now.toISOString() })
        .select("id")
        .maybeSingle();
      if (claimError || !row) {
        summary.skipped++;
        continue;
      }
      lastAsked.set(customer.id, now.toISOString());
      const plan = await prepareWhatsAppSend({
        business,
        recipient: { customerId: customer.id, name: customer.name },
        purpose: "review_request",
        forceTemplate: true,
        supabase: admin,
        now,
      });
      const sent = await sendPlanned(admin, business, customer, plan, "feedback_request");
      if (sent.ok) {
        await admin.from("customer_feedback").update({ message_id: sent.messageId }).eq("id", (row as { id: string }).id);
        summary.asked++;
      } else {
        // Not sent (template not approved yet, no messages left…): forget the claim so it can go later.
        await admin.from("customer_feedback").delete().eq("id", (row as { id: string }).id);
        summary.failed++;
      }
    }
  }
  return summary;
}

/** A customer's WhatsApp message: if it's a 1-5 reply to an open request, act on it. */
export async function handleFeedbackReply(
  admin: SupabaseClient,
  business: BusinessRow,
  customerId: string,
  text: string | null,
  receivedAt: string
): Promise<"stored" | "ignored"> {
  const parsed = parseFeedbackReply(text);
  if (!parsed) return "ignored";
  const since = new Date(new Date(receivedAt).getTime() - FEEDBACK_REPLY_DAYS * 86_400_000).toISOString();
  const { data: open } = await admin
    .from("customer_feedback")
    .select("id")
    .eq("business_id", business.id)
    .eq("customer_id", customerId)
    .is("rating", null)
    .gte("requested_at", since)
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!open) return "ignored";
  const feedbackId = (open as { id: string }).id;
  await admin.from("customer_feedback").update({ rating: parsed.rating, comment: parsed.comment, rated_at: receivedAt }).eq("id", feedbackId);

  const { data: c } = await admin.from("customers").select("*").eq("id", customerId).maybeSingle();
  const customer = c as CustomerRow | null;
  if (!customer) return "stored";
  const reviewUrl = isValidReviewUrl(business.google_review_url) ? (business.google_review_url as string) : null;
  const next = afterRating(parsed.rating, Number(business.review_min_rating ?? 4), Boolean(reviewUrl));
  const lang = businessTemplateLanguage(business);

  if (next === "alert_owner") {
    const ok = await sendOwnerFreeText(business, lowRatingAlertText(customer.name, customer.phone, parsed.rating, parsed.comment), admin).catch(() => false);
    if (ok) await admin.from("customer_feedback").update({ owner_alerted_at: new Date().toISOString() }).eq("id", feedbackId);
    return "stored";
  }
  // They just wrote to us, so a normal (free) message is allowed for 24 hours.
  const freeformText = next === "review_link" && reviewUrl ? reviewLinkText(lang, business.name, reviewUrl) : thanksText(lang);
  const plan = await prepareWhatsAppSend({
    business,
    recipient: { customerId: customer.id, name: customer.name },
    purpose: "review_request",
    freeformText,
    lastInboundAt: receivedAt,
    supabase: admin,
  });
  const sent = await sendPlanned(admin, business, customer, plan, next === "review_link" ? "review_link" : "feedback_thanks");
  if (sent.ok && next === "review_link") await admin.from("customer_feedback").update({ review_link_sent_at: new Date().toISOString() }).eq("id", feedbackId);
  return "stored";
}
