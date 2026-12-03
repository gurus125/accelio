/**
 * Phase 9 — handles inbound WhatsApp messages (customer -> owner) from
 * Meta's webhook. Uses the service-role admin client (no user session
 * here). Business attribution comes ONLY from the webhook payload's own
 * `phone_number_id` (looked up against `whatsapp_connections`) — never
 * from anything the sender controls, so one business can never end up
 * with another business's inbound messages.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeIndianMobile } from "@/lib/phone";
import { optInIsNewer, parseOptKeyword } from "@/lib/consent";
import { handleFeedbackReply } from "@/lib/feedback/jobs";
import { handleJoinMessage } from "@/lib/marketing-mode/server";
import { isJoinMessage } from "@/lib/marketing-mode/visits";
import { parseConsentButton } from "@/lib/counter/loyalty";
import { parseOwnerReply } from "@/lib/owner/digest";
import { recordDigestAnswer } from "@/lib/owner/notifications";
import type { BusinessRow } from "@/types/database";

interface MetaInboundMessage {
  id?: unknown;
  from?: unknown;
  timestamp?: unknown;
  type?: unknown;
  text?: { body?: unknown };
  /** Quick-reply button taps, e.g. WhatsApp's own "Stop promotions". */
  button?: { text?: unknown; payload?: unknown };
}

function toIsoTimestamp(raw: unknown): string {
  const seconds = typeof raw === "string" ? Number(raw) : null;
  if (seconds && Number.isFinite(seconds)) {
    return new Date(seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

export async function handleInboundMessages(
  admin: SupabaseClient,
  phoneNumberId: string | null,
  messages: unknown,
  contacts?: unknown
): Promise<void> {
  if (!phoneNumberId || !Array.isArray(messages) || messages.length === 0) return;

  // 1. Resolve the business this WhatsApp number belongs to — the only
  // trusted source of business attribution for inbound messages.
  const { data: connection, error: connectionError } = await admin
    .from("whatsapp_connections")
    .select("business_id")
    .eq("phone_number_id", phoneNumberId)
    // Only the business currently CONNECTED to this number (unique since
    // migration 0019) — never a stale or failed attempt by someone else.
    .eq("connection_status", "connected")
    .maybeSingle();

  if (connectionError) {
    console.error("[whatsapp/webhooks] Failed to resolve business for inbound message.", connectionError.message);
    return;
  }
  if (!connection) {
    // Unrecognized phone_number_id — can't safely attribute this to any
    // business. Log without customer/business data and stop.
    console.warn("[whatsapp/webhooks] Inbound message for unknown phone_number_id; dropped.");
    return;
  }

  const businessId = connection.business_id as string;

  // Milestone 5 — the owner answers the morning digest from their own
  // number (businesses.phone). Those replies are commands, not customer
  // conversations.
  const { data: businessRow } = await admin.from("businesses").select("*").eq("id", businessId).maybeSingle();
  const business = businessRow as BusinessRow | null;
  const ownerPhone = business?.phone ? normalizeIndianMobile(business.phone) : null;

  // 2. Match each sender against this business's customers and leads by
  // exact normalised phone. Phones are stored as "+91XXXXXXXXXX" everywhere
  // (lib/phone.ts), so these are indexed point lookups — no loading every
  // customer into memory (which also silently stopped at 1,000 rows).
  async function findCustomerId(phone: string): Promise<string | null> {
    const { data, error } = await admin
      .from("customers")
      .select("id")
      .eq("business_id", businessId)
      .eq("phone", phone)
      .is("family_of", null) // the number's main customer (family members share it)
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error("[whatsapp/webhooks] Failed to match inbound sender to a customer.", error.message);
      return null;
    }
    return (data?.id as string | undefined) ?? null;
  }

  // Phase 13 — also match against this business's leads, so a reply from
  // someone who hasn't (yet) become a customer still shows up on their
  // lead record. A phone that matches BOTH is treated as the customer.
  async function findLead(phone: string): Promise<{ id: string; status: string } | null> {
    const { data, error } = await admin
      .from("leads")
      .select("id, status")
      .eq("business_id", businessId)
      .eq("phone_normalized", phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error("[whatsapp/webhooks] Failed to match inbound sender to a lead.", error.message);
      return null;
    }
    return data ? { id: data.id as string, status: data.status as string } : null;
  }

  // WhatsApp profile names (for customers who join with the QR).
  const profileNames = new Map<string, string>();
  if (Array.isArray(contacts)) {
    for (const c of contacts as { wa_id?: unknown; profile?: { name?: unknown } }[]) {
      if (typeof c?.wa_id === "string" && typeof c.profile?.name === "string") profileNames.set(c.wa_id.replace(/\D/g, ""), c.profile.name);
    }
  }

  for (const raw of messages as MetaInboundMessage[]) {
    const providerMessageId = typeof raw.id === "string" ? raw.id : null;
    const fromRaw = typeof raw.from === "string" ? raw.from : null;
    if (!providerMessageId || !fromRaw) continue;

    // Meta sends `from` as "919876543210"; store and match it in the one
    // canonical "+91XXXXXXXXXX" shape used everywhere (lib/phone.ts).
    const normalizedFrom = normalizeIndianMobile(fromRaw) ?? fromRaw;
    if (business && ownerPhone && normalizedFrom === ownerPhone) {
      const ownerText = typeof raw.text?.body === "string" ? raw.text.body : typeof raw.button?.text === "string" ? raw.button.text : null;
      const ownerPayload = typeof raw.button?.payload === "string" ? raw.button.payload : null;
      const answer = parseOwnerReply(ownerPayload, ownerText);
      if (answer) {
        await recordDigestAnswer(admin, business, answer, new Date(toIsoTimestamp(raw.timestamp)));
        continue;
      }
    }

    const customerId = await findCustomerId(normalizedFrom);
    const matchedLead = customerId ? null : await findLead(normalizedFrom);
    const leadId = matchedLead?.id ?? null;

    const receivedAt = toIsoTimestamp(raw.timestamp);
    const messageType = typeof raw.type === "string" ? raw.type : "text";
    const content = messageType === "text" && typeof raw.text?.body === "string" ? raw.text.body.slice(0, 4096) : null;

    const { data: inserted, error: insertError } = await admin
      .from("customer_messages")
      .insert({
        business_id: businessId,
        customer_id: customerId,
        lead_id: leadId,
        from_phone: normalizedFrom,
        provider_message_id: providerMessageId,
        message_type: messageType,
        content,
        received_at: receivedAt,
      })
      .select("id")
      .maybeSingle();

    // 23505 = unique_violation on provider_message_id — Meta retried a
    // webhook delivery for a message we've already stored. Not an error.
    if (insertError && insertError.code !== "23505") {
      console.error("[whatsapp/webhooks] Failed to store inbound message.", insertError.message);
      continue;
    }

    // QR at the counter: "JOIN …" adds the customer with their yes to WhatsApp (new messages only).
    if (!insertError && inserted && business && isJoinMessage(content)) {
      const profileName = profileNames.get(fromRaw.replace(/\D/g, "")) ?? null;
      const joinedId = await handleJoinMessage(admin, business, normalizedFrom, profileName, receivedAt).catch((err) => {
        console.error("[whatsapp/webhooks] JOIN failed.", err instanceof Error ? err.message : err);
        return null;
      });
      if (joinedId && !customerId) await admin.from("customer_messages").update({ customer_id: joinedId }).eq("id", (inserted as { id: string }).id);
    }

    // Feedback: a 1-5 reply to "How was your visit?" (new messages only, not Meta's retries).
    if (!insertError && inserted && customerId && business) {
      await handleFeedbackReply(admin, business, customerId, content, receivedAt).catch((err) =>
        console.error("[whatsapp/webhooks] Feedback reply failed.", err instanceof Error ? err.message : err)
      );
    }

    const { error: eventError } = await admin.from("message_events").insert({
      business_id: businessId,
      message_id: null,
      provider_message_id: providerMessageId,
      event_type: "received",
      event_payload: raw,
      event_timestamp: receivedAt,
    });
    if (eventError && eventError.code !== "23505") {
      console.error("[whatsapp/webhooks] Failed to log inbound message event.", eventError.message);
    }

    // Milestone 1 — STOP / UNSUBSCRIBE opts the sender out of every future
    // message from this business; START opts them back in.
    // A STOP is applied even when Meta re-delivers a message we already
    // stored (it's the safe direction and idempotent). A yes (START or the
    // "Yes" button) only counts the first time we see the message, and only
    // if it was sent after their last STOP (deliveries can arrive out of order).
    const isNewMessage = !insertError && Boolean(inserted);
    const buttonText = messageType === "button" && typeof raw.button?.text === "string" ? raw.button.text : null;

    // Milestone 4 — "Get reminders and offers? Yes / No" on the WhatsApp
    // bill. Yes is an explicit opt-in (also undoes an earlier STOP); No
    // withdraws marketing consent (bills still arrive).
    const consentChoice = messageType === "button" ? parseConsentButton(typeof raw.button?.payload === "string" ? raw.button.payload : null) : null;
    if (consentChoice === "no" && customerId) {
      const { error: consentError } = await admin.from("customers").update({ whatsapp_consent: false }).eq("business_id", businessId).eq("id", customerId);
      if (consentError) console.error("[whatsapp/webhooks] Failed to record bill consent button.", consentError.message);
    }
    if (consentChoice === "yes" && customerId && isNewMessage) {
      await optInCustomer(admin, businessId, customerId, receivedAt, "billing");
    }
    const keyword = parseOptKeyword(content) ?? parseOptKeyword(buttonText);
    if (keyword && (keyword === "opt_out" || isNewMessage)) {
      // A number can be both a customer and an old lead — opt out both.
      const optLeadId = leadId ?? (await findLead(normalizedFrom))?.id ?? null;
      await applyOptKeyword(admin, businessId, keyword, { customerId, leadId: optLeadId }, receivedAt);
    }

    // Phase 13 — a reply from a lead who hasn't been contacted yet, or
    // is otherwise mid-conversation, moves them to "replied". Never
    // downgrades a lead the owner already marked qualified/converted/lost
    // — those are settled decisions, not something an inbound message
    // should silently reopen.
    if (!insertError && inserted && leadId && matchedLead && ["new", "contacted"].includes(matchedLead.status)) {
      const { error: leadError } = await admin.from("leads").update({ status: "replied" }).eq("id", leadId);
      if (leadError) {
        console.error("[whatsapp/webhooks] Failed to mark lead as replied.", leadError.message);
      }
    }

    if (!insertError && inserted && customerId) {
      // Phase 10 — a reply from a known customer marks their most recent
      // campaign message as "replied". Only a status marker: the reply's
      // actual content still lives solely in `customer_messages` above —
      // this does not create a second reply-storage system.
      const { error: recipientError } = await admin
        .from("campaign_recipients")
        .update({ status: "replied" })
        .eq("business_id", businessId)
        .eq("customer_id", customerId)
        .in("status", ["sent", "delivered", "read"]);
      if (recipientError) {
        console.error("[whatsapp/webhooks] Failed to mark campaign recipient as replied.", recipientError.message);
      }
    }
  }
}

/** A yes from the customer, unless they sent STOP after it. */
async function optInCustomer(admin: SupabaseClient, businessId: string, customerId: string, receivedAt: string, source: "billing" | "whatsapp"): Promise<void> {
  const { data: current } = await admin.from("customers").select("opted_out_at").eq("business_id", businessId).eq("id", customerId).maybeSingle();
  if (!current || !optInIsNewer((current as { opted_out_at: string | null }).opted_out_at, receivedAt)) return;
  const { error } = await admin
    .from("customers")
    .update({ whatsapp_consent: true, consent_source: source, consent_at: receivedAt, opted_out_at: null })
    .eq("business_id", businessId)
    .eq("id", customerId);
  if (error) console.error("[whatsapp/webhooks] Failed to record customer opt-in.", error.message);
}

/** Records an opt-out (STOP) or opt-in (START) from an inbound message. */
async function applyOptKeyword(
  admin: SupabaseClient,
  businessId: string,
  keyword: "opt_out" | "opt_in",
  sender: { customerId: string | null; leadId: string | null },
  receivedAt: string
): Promise<void> {
  if (sender.customerId) {
    if (keyword === "opt_in") {
      await optInCustomer(admin, businessId, sender.customerId, receivedAt, "whatsapp");
    } else {
      // Keep the first STOP's time (a re-delivered STOP changes nothing).
      const { error } = await admin
        .from("customers")
        .update({ opted_out_at: receivedAt })
        .eq("business_id", businessId)
        .eq("id", sender.customerId)
        .is("opted_out_at", null);
      if (error) console.error("[whatsapp/webhooks] Failed to record customer opt-out.", error.message);
    }
  }
  if (sender.leadId) {
    if (keyword === "opt_out") {
      const { error } = await admin.from("leads").update({ opted_out_at: receivedAt }).eq("business_id", businessId).eq("id", sender.leadId).is("opted_out_at", null);
      if (error) console.error("[whatsapp/webhooks] Failed to record lead opt-out.", error.message);
    } else {
      const { data: lead } = await admin.from("leads").select("opted_out_at").eq("business_id", businessId).eq("id", sender.leadId).maybeSingle();
      if (lead && optInIsNewer((lead as { opted_out_at: string | null }).opted_out_at, receivedAt)) {
        const { error } = await admin.from("leads").update({ opted_out_at: null }).eq("business_id", businessId).eq("id", sender.leadId);
        if (error) console.error("[whatsapp/webhooks] Failed to record lead opt-in.", error.message);
      }
    }
  }
}
