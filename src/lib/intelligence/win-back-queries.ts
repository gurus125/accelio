/**
 * The owner's view of the win-back ladder: tries in the last 120 days and
 * who came back. RLS scopes reads to the member's business.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/paginate";
import type { BusinessInsight } from "./business";
import { LADDER_MESSAGE_TYPES, summarizeWinBack, type WinBackSummary } from "./win-back";

export async function loadWinBackSummary(
  businessId: string,
  insight: BusinessInsight,
  supabase: SupabaseClient = createClient(),
  now: Date = new Date()
): Promise<WinBackSummary> {
  const since = new Date(now.getTime() - 120 * 86_400_000).toISOString();
  const rows = await fetchAllPages<{ customer_id: string | null; opportunity_type: string; sent_at: string }>((from, to) =>
    supabase
      .from("messages")
      .select("customer_id, opportunity_type, sent_at")
      .eq("business_id", businessId)
      .in("opportunity_type", [...LADDER_MESSAGE_TYPES])
      .in("status", ["sent", "delivered", "read"])
      .gte("sent_at", since)
      .order("id")
      .range(from, to)
  );
  const lastVisit = new Map(insight.customers.map((c) => [c.customer.id, c.lastVisitAt] as const));
  return summarizeWinBack(
    rows.filter((r) => r.customer_id).map((r) => ({ customerId: r.customer_id as string, type: r.opportunity_type, sentAt: r.sent_at })),
    lastVisit,
    now
  );
}
