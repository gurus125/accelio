/**
 * Batched contact-history lookup for the whole business in two queries —
 * NOT one query per customer (Phase 12 spec section 18 explicitly warns
 * against N+1 here, and the dashboard needs to stay fast with thousands
 * of customers).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { TimelineEntry } from "@/lib/whatsapp/types";
import type { OutreachContext } from "./filters";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { LADDER_MESSAGE_TYPES } from "@/lib/intelligence/win-back";

const QUALIFYING_STATUSES = new Set(["sent", "delivered", "read"]);

interface OutboundRow {
  customer_id: string;
  sent_at: string;
  opportunity_type: string | null;
}

interface InboundRow {
  customer_id: string;
  received_at: string;
}

/**
 * Returns a map of customerId -> outreach context for an entire business,
 * built from exactly two queries (one for outbound `messages`, one for
 * inbound `customer_messages`) regardless of how many customers or
 * messages exist.
 */
export async function getOutreachContextForBusiness(
  businessId: string,
  supabase: SupabaseClient = createClient()
): Promise<Map<string, OutreachContext>> {

  const [outboundRows, inboundRows] = await Promise.all([
    fetchAllPages<OutboundRow>((from, to) =>
      supabase
        .from("messages")
        .select("customer_id, sent_at, opportunity_type")
        .eq("business_id", businessId)
        .in("status", ["sent", "delivered", "read"])
        .not("sent_at", "is", null)
        .order("id")
        .range(from, to)
    ),
    fetchAllPages<InboundRow>((from, to) =>
      supabase
        .from("customer_messages")
        .select("customer_id, received_at")
        .eq("business_id", businessId)
        .not("customer_id", "is", null)
        .order("id")
        .range(from, to)
    ),
  ]);

  const lastOutboundByCustomer = new Map<string, string>();
  // Win-back ladder: when each customer got a reminder / win-back try (last 400 days).
  const ladderCutoff = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const reminderTimes = new Map<string, string[]>();
  for (const row of outboundRows) {
    const current = lastOutboundByCustomer.get(row.customer_id);
    if (!current || row.sent_at > current) lastOutboundByCustomer.set(row.customer_id, row.sent_at);
    if (row.opportunity_type && (LADDER_MESSAGE_TYPES as readonly string[]).includes(row.opportunity_type) && row.sent_at >= ladderCutoff) {
      const list = reminderTimes.get(row.customer_id) ?? [];
      list.push(row.sent_at);
      reminderTimes.set(row.customer_id, list);
    }
  }

  const lastInboundByCustomer = new Map<string, string>();
  for (const row of inboundRows) {
    const current = lastInboundByCustomer.get(row.customer_id);
    if (!current || row.received_at > current) lastInboundByCustomer.set(row.customer_id, row.received_at);
  }

  const customerIds = new Set<string>([...lastOutboundByCustomer.keys(), ...lastInboundByCustomer.keys()]);
  const context = new Map<string, OutreachContext>();

  for (const customerId of customerIds) {
    const lastOutboundAt = lastOutboundByCustomer.get(customerId) ?? null;
    const lastInboundAt = lastInboundByCustomer.get(customerId) ?? null;
    const hasUnansweredReply = lastInboundAt !== null && (lastOutboundAt === null || lastInboundAt > lastOutboundAt);
    context.set(customerId, { lastQualifyingMessageAt: lastOutboundAt, hasUnansweredReply, reminderSentAt: reminderTimes.get(customerId) ?? [] });
  }

  return context;
}


/**
 * Derives one customer's outreach context from their already-fetched
 * communication timeline (see `getCommunicationTimelineForCustomer`) —
 * used on the customer profile page, where the timeline is already
 * loaded for the "Communication history" card, so checking whether this
 * one customer is currently recommended needs no extra business-wide
 * query. `timeline` is expected sorted newest-first, exactly what that
 * function already returns.
 */
export function deriveOutreachContextFromTimeline(timeline: TimelineEntry[]): OutreachContext {
  const lastOutbound = timeline.find(
    (entry): entry is Extract<TimelineEntry, { direction: "outbound" }> =>
      entry.direction === "outbound" && QUALIFYING_STATUSES.has(entry.message.status)
  );
  const lastInbound = timeline.find((entry) => entry.direction === "inbound");

  const lastQualifyingMessageAt = lastOutbound?.timestamp ?? null;
  const hasUnansweredReply =
    lastInbound !== undefined &&
    (lastOutbound === undefined || new Date(lastInbound.timestamp).getTime() > new Date(lastOutbound.timestamp).getTime());

  return { lastQualifyingMessageAt, hasUnansweredReply };
}
