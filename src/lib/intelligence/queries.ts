import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages, fetchAllPagesParallel } from "@/lib/supabase/paginate";
import { listCustomers } from "@/lib/customers/queries";
import { canMessageCustomer } from "@/lib/consent";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import { estimateMoneyBack, type MoneyBackCounts } from "@/lib/proof/money-back";
import { REACTIVATION_ATTRIBUTION_DAYS } from "@/lib/analytics/reactivation";
import type { BusinessRow } from "@/types/database";
import { normalizeServiceName } from "./knowledge";
import { analyzeBusiness, type BusinessInsight } from "./business";
import type { IntelContext, IntelCustomer, IntelVisit } from "./engine";
import { saveLearnedCycles } from "./cycle-store";

interface VisitEventRow {
  customer_id: string;
  occurred_at: string;
  service: string | null;
  amount: number | null;
  bill_id: string | null;
}

interface BillItemStaffRow {
  bill_id: string;
  service_name: string;
  staff_name: string | null;
}

interface SentMessageRow {
  customer_id: string;
  sent_at: string;
}

/** How far back visits are read. Two years is plenty for every cycle we model. */
const HISTORY_DAYS = 730;

/**
 * Loads everything Accelio Intelligence needs for one business (paged past
 * Supabase's 1,000-row cap) and runs the analysis. RLS scopes every query
 * to the signed-in member's business.
 */
export async function loadBusinessInsight(
  business: BusinessRow,
  options: {
    now?: Date;
    remindLimit?: number;
    supabase?: SupabaseClient;
    /** Store the salon's learned cycles for the counter (default true). */
    saveCycles?: boolean;
    /** Override "last messaged" per customer (e.g. business-wide outreach context). */
    lastMessagedAt?: Map<string, string | null>;
  } = {}
): Promise<BusinessInsight> {
  const supabase = options.supabase ?? createClient();
  const now = options.now ?? new Date();
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const since = zonedTimeToUtc(addDaysToDateKey(today, -HISTORY_DAYS), "00:00", timeZone).toISOString();
  const messagesSince = zonedTimeToUtc(addDaysToDateKey(today, -30), "00:00", timeZone).toISOString();

  // The visits are the big read (100k+ rows for a large salon): count
  // first, then fetch pages 6 at a time.
  const { count: visitCount } = await supabase
    .from("customer_events")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id)
    .eq("event_type", "visit")
    .gte("occurred_at", since);
  const visitPage = (from: number, to: number) =>
    supabase
      .from("customer_events")
      .select("customer_id, occurred_at, service, amount, bill_id")
      .eq("business_id", business.id)
      .eq("event_type", "visit")
      .gte("occurred_at", since)
      .order("id")
      .range(from, to);

  const [customerRows, events, items, messages, services, measuredUplift] = await Promise.all([
    listCustomers(business.id, supabase),
    // Rows added between the count and the read are picked up next time.
    visitCount != null ? fetchAllPagesParallel<VisitEventRow>(visitPage, visitCount) : fetchAllPages<VisitEventRow>(visitPage),
    fetchAllPages<BillItemStaffRow>((from, to) =>
      supabase
        .from("bill_items")
        .select("bill_id, service_name, staff_name")
        .eq("business_id", business.id)
        .gte("created_at", since)
        .not("staff_name", "is", null)
        .order("id")
        .range(from, to)
    ),
    fetchAllPages<SentMessageRow>((from, to) =>
      supabase
        .from("messages")
        .select("customer_id, sent_at")
        .eq("business_id", business.id)
        .not("customer_id", "is", null)
        .not("sent_at", "is", null)
        .gte("sent_at", messagesSince)
        .order("id")
        .range(from, to)
    ),
    supabase.from("services").select("name, default_return_days").eq("business_id", business.id).limit(500),
    loadMeasuredUplift(supabase, business, now),
  ]);

  const staffByLine = new Map<string, string>();
  for (const item of items) {
    if (item.staff_name) staffByLine.set(`${item.bill_id}|${item.service_name.trim().toLowerCase()}`, item.staff_name);
  }

  const lastMessaged = new Map<string, string>();
  for (const m of messages) {
    const prev = lastMessaged.get(m.customer_id);
    if (!prev || m.sent_at > prev) lastMessaged.set(m.customer_id, m.sent_at);
  }

  const ownerReturnDays: Record<string, number> = {};
  for (const s of (services.data ?? []) as { name: string; default_return_days: number | null }[]) {
    if (s.default_return_days && s.default_return_days > 0) ownerReturnDays[normalizeServiceName(s.name)] = s.default_return_days;
  }

  const customers: IntelCustomer[] = customerRows.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    gender: c.gender ?? null,
    canMessage: canMessageCustomer(c),
    lastMessagedAt: options.lastMessagedAt?.has(c.id) ? (options.lastMessagedAt.get(c.id) ?? null) : (lastMessaged.get(c.id) ?? null),
  }));

  const visits: IntelVisit[] = events.map((e) => ({
    customerId: e.customer_id,
    at: e.occurred_at,
    service: e.service,
    amount: e.amount === null ? null : Number(e.amount),
    billId: e.bill_id,
    staff: e.bill_id && e.service ? (staffByLine.get(`${e.bill_id}|${e.service.trim().toLowerCase()}`) ?? null) : null,
  }));

  const ctx: IntelContext = {
    now,
    timeZone,
    salonType: business.salon_type ?? null,
    measuredUplift,
    ownerReturnDays,
  };
  const insight = analyzeBusiness({ customers, visits, ctx, remindLimit: options.remindLimit ?? 20 });
  if (options.saveCycles !== false) await saveLearnedCycles(supabase, business.id, insight.learnedCycles);
  return insight;
}

/**
 * The reminder uplift measured by the hold-back group over the last 180
 * days, once both groups are big enough to trust; otherwise null (the
 * engine then uses its default).
 */
async function loadMeasuredUplift(supabase: SupabaseClient, business: BusinessRow, now: Date): Promise<number | null> {
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const { data, error } = await supabase.rpc("money_back_report", {
    p_business_id: business.id,
    p_from: zonedTimeToUtc(addDaysToDateKey(today, -180), "00:00", timeZone).toISOString(),
    p_to: zonedTimeToUtc(addDaysToDateKey(today, 1), "00:00", timeZone).toISOString(),
    p_attribution_days: REACTIVATION_ATTRIBUTION_DAYS,
  });
  if (error || !data) return null;
  const estimate = estimateMoneyBack(data as MoneyBackCounts);
  if (estimate.confidence !== "ok" || estimate.upliftPoints === null) return null;
  return estimate.upliftPoints / 100;
}
