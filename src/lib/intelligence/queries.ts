import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages, fetchAllPagesParallel } from "@/lib/supabase/paginate";
import { listCustomers } from "@/lib/customers/queries";
import { canMessageCustomer } from "@/lib/consent";
import { addDaysToDateKey, businessDateKey, daysBetweenDateKeys, getBusinessTimeZone, getZonedParts, zonedTimeToUtc } from "@/lib/dates";
import { estimateMoneyBack, type MoneyBackCounts } from "@/lib/proof/money-back";
import { REACTIVATION_ATTRIBUTION_DAYS } from "@/lib/analytics/reactivation";
import type { BusinessRow } from "@/types/database";
import { chunk } from "@/lib/supabase/paginate";
import type { CustomerRow } from "@/types/database";
import { normalizeServiceName } from "./knowledge";
import { analyzeBusiness, insightForecast, summarizeCustomers, type BusinessInsight } from "./business";
import { bestSendTime, learnFromHistory, type AssignmentRow, type SentMessage, type StoredLearning } from "./learning";
import { analyzeCustomer, applyLearning, ticketOf, type CustomerInsight, type CustomerOverride, type IntelContext, type IntelCustomer, type IntelVisit } from "./engine";
import { loadLearnedCycles, saveLearnedCycles } from "./cycle-store";
import { applyServiceAliases, checkDataQuality } from "./data-quality";
import { RATING_REPLIES, parseRating, type SalonSignals } from "./signals";
import { IMPORTED_VISIT_NOTE, IMPORT_SUMMARY_PREFIX, isImportedVisit, parseImportSummary } from "@/lib/import/events";
import { warmupDaysFor, type SalonHistory } from "./history";
import { forecastToKeep, forecastTrack, type StoredForecast } from "./owner";
import { runBacktest, shouldAdjustRanges, type BacktestReport } from "./backtest";
import {
  emptyInsight,
  fromInsightRow,
  rebuildBusinessInsight,
  toInsightRow,
  toSnapshotRow,
  type CustomerInsightRow,
  type InsightSnapshotRow,
} from "./cache";

interface VisitEventRow {
  customer_id: string;
  occurred_at: string;
  service: string | null;
  amount: number | null;
  bill_id: string | null;
  /** Read only to recognise a register import ("Last visit (imported)"). */
  notes?: string | null;
}

/** What the imported register says about a customer. */
export type RegisterFacts = Map<string, { visits: number | null; spend: number | null }>;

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

export interface IntelInputs {
  customers: IntelCustomer[];
  customerRows: CustomerRow[];
  visits: IntelVisit[];
  ctx: IntelContext;
  /** Past sends, hold-back assignments and reply times, for learning. */
  history: {
    messages: SentMessage[];
    assignments: AssignmentRow[];
    replyHours: Map<string, number[]>;
  };
}

interface LoadOptions {
  now?: Date;
  supabase?: SupabaseClient;
  /** Override "last messaged" per customer (e.g. business-wide outreach context). */
  lastMessagedAt?: Map<string, string | null>;
}

/**
 * Loads everything Accelio Intelligence needs for one business (paged past
 * Supabase's 1,000-row cap). RLS scopes every query to the signed-in
 * member's business; the scheduler passes the service-role client.
 */
export async function loadIntelInputs(business: BusinessRow, options: LoadOptions = {}): Promise<IntelInputs> {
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
      .select("customer_id, occurred_at, service, amount, bill_id, notes")
      .eq("business_id", business.id)
      .eq("event_type", "visit")
      .gte("occurred_at", since)
      .order("id")
      .range(from, to);

  const learnSince = zonedTimeToUtc(addDaysToDateKey(today, -LEARNING_DAYS), "00:00", timeZone).toISOString();
  const [customerRows, events, items, messages, ownerServices, aliases, measuredUplift, discountedBills, ratingRows, inactiveStaff, lastBacktest, history, overrides, register] = await Promise.all([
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
    loadOwnerServices(supabase, business.id),
    loadServiceAliases(supabase, business.id),
    loadMeasuredUplift(supabase, business, now),
    fetchAllPages<{ id: string }>((from, to) =>
      supabase.from("bills").select("id").eq("business_id", business.id).is("voided_at", null).gt("discount", 0).gte("billed_at", since).order("id").range(from, to)
    ).catch(() => [] as { id: string }[]),
    loadRatings(supabase, business.id, timeZone, now),
    loadInactiveStaff(supabase, business.id),
    loadLatestBacktest(supabase, business.id),
    loadLearningHistory(supabase, business.id, learnSince, timeZone),
    loadOverrides(supabase, business.id),
    loadRegisterFacts(supabase, business.id),
  ]);
  const discounted = new Set(discountedBills.map((b) => b.id));

  const staffByLine = new Map<string, string>();
  for (const item of items) {
    if (item.staff_name) staffByLine.set(`${item.bill_id}|${item.service_name.trim().toLowerCase()}`, item.staff_name);
  }

  const lastMessaged = new Map<string, string>();
  for (const m of messages) {
    const prev = lastMessaged.get(m.customer_id);
    if (!prev || m.sent_at > prev) lastMessaged.set(m.customer_id, m.sent_at);
  }

  const customers: IntelCustomer[] = customerRows.map((c) =>
    toIntelCustomer(c, options.lastMessagedAt?.has(c.id) ? (options.lastMessagedAt.get(c.id) ?? null) : (lastMessaged.get(c.id) ?? null), register.get(c.id) ?? null)
  );

  const visits: IntelVisit[] = applyServiceAliases(
    events.map((e) => ({
      customerId: e.customer_id,
      at: e.occurred_at,
      service: e.service,
      amount: e.amount === null ? null : Number(e.amount),
      billId: e.bill_id,
      staff: e.bill_id && e.service ? (staffByLine.get(`${e.bill_id}|${e.service.trim().toLowerCase()}`) ?? null) : null,
      discounted: e.bill_id ? discounted.has(e.bill_id) : false,
      ...(isImportedVisit(e) ? { imported: true } : {}),
    })),
    aliases
  );

  const ctx: IntelContext = {
    now,
    timeZone,
    salonType: business.salon_type ?? null,
    measuredUplift,
    ownerReturnDays: ownerServices.returnDays,
    prices: ownerServices.prices,
    ratings: ratingRows,
    inactiveStaff,
    adjustRanges: shouldAdjustRanges(lastBacktest),
    overrides,
  };
  return { customers, customerRows, visits, ctx, history };
}

export function toIntelCustomer(c: CustomerRow, lastMessagedAt: string | null, register: { visits: number | null; spend: number | null } | null = null): IntelCustomer {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    gender: c.gender ?? null,
    canMessage: canMessageCustomer(c),
    lastMessagedAt,
    ...(register ? { register } : {}),
  };
}

/**
 * What the imported register says about each customer: visits on record and
 * lifetime spend, from the summary record every import keeps. A customer
 * with 14 visits in the register is a regular even though Accelio has seen
 * one date. Empty if nothing was imported.
 */
export async function loadRegisterFacts(supabase: SupabaseClient, businessId: string, customerId?: string): Promise<RegisterFacts> {
  const facts: RegisterFacts = new Map();
  try {
    const rows = await fetchAllPages<{ customer_id: string; amount: number | null; notes: string | null }>((from, to) => {
      let q = supabase
        .from("customer_events")
        .select("customer_id, amount, notes")
        .eq("business_id", businessId)
        .eq("event_type", "other")
        .like("notes", `${IMPORT_SUMMARY_PREFIX}%`);
      if (customerId) q = q.eq("customer_id", customerId);
      return q.order("id").range(from, to);
    });
    for (const row of rows) {
      const visits = parseImportSummary(row.notes).visitCount;
      const spend = row.amount == null ? null : Number(row.amount);
      if (visits == null && !(spend != null && spend > 0)) continue;
      // Imported twice: registers only grow, so the larger figures are the later ones.
      const cur = facts.get(row.customer_id);
      facts.set(row.customer_id, {
        visits: Math.max(cur?.visits ?? 0, visits ?? 0) || null,
        spend: Math.max(cur?.spend ?? 0, spend != null && spend > 0 ? spend : 0) || null,
      });
    }
  } catch {
    /* the register is a bonus: without it Accelio uses the last-visit dates alone */
  }
  return facts;
}

/**
 * Runs the full analysis now (no cache). Use for sends (reminders, digest),
 * where "last messaged" must be exact; screens use getBusinessInsight.
 */
export async function loadBusinessInsight(
  business: BusinessRow,
  options: LoadOptions & {
    remindLimit?: number;
    /** Store the salon's learned cycles for the counter (default true). */
    saveCycles?: boolean;
  } = {}
): Promise<BusinessInsight> {
  const supabase = options.supabase ?? createClient();
  const inputs = await loadIntelInputs(business, { ...options, supabase });
  const insight = analyzeWithLearning(inputs, options.remindLimit ?? 20);
  if (options.saveCycles !== false) await saveLearnedCycles(supabase, business.id, insight.learnedCycles);
  return insight;
}

/** Latest 1-5 rating reply per customer in the last year (replies to the feedback request). */
async function loadRatings(supabase: SupabaseClient, businessId: string, timeZone: string, now: Date): Promise<Map<string, { rating: number; date: string }>> {
  const since = new Date(now.getTime() - 365 * 86400000).toISOString();
  const map = new Map<string, { rating: number; date: string }>();
  try {
    const rows = await fetchAllPages<{ customer_id: string | null; content: string | null; received_at: string }>((from, to) =>
      supabase
        .from("customer_messages")
        .select("customer_id, content, received_at")
        .eq("business_id", businessId)
        .not("customer_id", "is", null)
        .in("content", RATING_REPLIES)
        .gte("received_at", since)
        .order("received_at")
        .range(from, to)
    );
    for (const r of rows) {
      const rating = parseRating(r.content);
      if (rating && r.customer_id) map.set(r.customer_id, { rating, date: businessDateKey(new Date(r.received_at), timeZone) });
    }
  } catch {
    /* ratings are a bonus signal */
  }
  return map;
}

/** The owner's corrections (migration 0034); empty if none or not migrated. */
export async function loadOverrides(supabase: SupabaseClient, businessId: string, customerId?: string): Promise<Map<string, CustomerOverride>> {
  let q = supabase.from("customer_overrides").select("customer_id, kind, until").eq("business_id", businessId);
  if (customerId) q = q.eq("customer_id", customerId);
  const { data, error } = await q.limit(5000);
  const map = new Map<string, CustomerOverride>();
  if (error || !data) return map;
  for (const r of data as { customer_id: string; kind: CustomerOverride["kind"]; until: string | null }[]) map.set(r.customer_id, { kind: r.kind, until: r.until });
  return map;
}

/** The most recent nightly accuracy test, if any. */
async function loadLatestBacktest(supabase: SupabaseClient, businessId: string): Promise<BacktestReport | null> {
  const { data, error } = await supabase
    .from("insight_snapshots")
    .select("backtest")
    .eq("business_id", businessId)
    .not("backtest", "is", null)
    .order("day", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return ((data as { backtest: BacktestReport | null }).backtest ?? null) as BacktestReport | null;
}

async function loadInactiveStaff(supabase: SupabaseClient, businessId: string): Promise<string[]> {
  const { data, error } = await supabase.from("staff_members").select("name").eq("business_id", businessId).eq("active", false).limit(200);
  if (error || !data) return [];
  return (data as { name: string }[]).map((r) => r.name);
}

/** How far back sends and hold-back results are read for learning. */
const LEARNING_DAYS = 180;

/**
 * Full analysis plus what Accelio learned from past sends: each customer's
 * best send hour, and the reminder effect measured for their group.
 */
export function analyzeWithLearning(inputs: IntelInputs, remindLimit = 20): BusinessInsight {
  const insight = analyzeBusiness({ customers: inputs.customers, visits: inputs.visits, ctx: inputs.ctx, remindLimit });
  const visitsByCustomer = new Map<string, { date: string; amount: number }[]>();
  for (const v of inputs.visits) {
    const d = businessDateKey(new Date(v.at), inputs.ctx.timeZone);
    const list = visitsByCustomer.get(v.customerId) ?? [];
    const last = list[list.length - 1];
    if (last && last.date === d) last.amount += v.amount ?? 0;
    else list.push({ date: d, amount: v.amount ?? 0 });
    visitsByCustomer.set(v.customerId, list);
  }
  for (const list of visitsByCustomer.values()) list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const { learning, sendTimes } = learnFromHistory({
    messages: inputs.history.messages,
    assignments: inputs.history.assignments,
    replyHours: inputs.history.replyHours,
    customers: insight.customers.map((c) => ({ id: c.customer.id, segment: c.segment ?? null, usualTime: c.usualTime, averageTicket: ticketOf(c) || null })),
    visitsByCustomer,
    timeZone: inputs.ctx.timeZone,
    today: businessDateKey(inputs.ctx.now, inputs.ctx.timeZone),
  });
  const customers = insight.customers.map((c) => applyLearning(c, learning, sendTimes.get(c.customer.id), inputs.ctx));
  return { ...insight, ...summarizeCustomers(customers, remindLimit), learning };
}

/** Outreach sent, hold-back assignments and customers' reply hours (best effort: empty if a table is missing). */
async function loadLearningHistory(
  supabase: SupabaseClient,
  businessId: string,
  since: string,
  timeZone: string
): Promise<IntelInputs["history"]> {
  const empty: IntelInputs["history"] = { messages: [], assignments: [], replyHours: new Map() };
  try {
    const [msgs, assigns, replies] = await Promise.all([
      fetchAllPages<{ customer_id: string; sent_at: string; template_name: string | null; content: string | null; opportunity_type: string | null }>((from, to) =>
        supabase
          .from("messages")
          .select("customer_id, sent_at, template_name, content, opportunity_type")
          .eq("business_id", businessId)
          .eq("status", "sent")
          .not("customer_id", "is", null)
          .gte("sent_at", since)
          .order("id")
          .range(from, to)
      ),
      fetchAllPages<{ customer_id: string; group_name: "messaged" | "held_back"; assigned_at: string; messaged_at: string | null; segment?: string | null }>((from, to) =>
        supabase
          .from("reminder_assignments")
          .select("*")
          .eq("business_id", businessId)
          .gte("assigned_at", since)
          .order("id")
          .range(from, to)
      ).catch(() => []),
      fetchAllPages<{ customer_id: string | null; received_at: string }>((from, to) =>
        supabase
          .from("customer_messages")
          .select("customer_id, received_at")
          .eq("business_id", businessId)
          .not("customer_id", "is", null)
          .gte("received_at", since)
          .order("id")
          .range(from, to)
      ).catch(() => []),
    ]);
    const replyHours = new Map<string, number[]>();
    for (const r of replies) {
      if (!r.customer_id) continue;
      const list = replyHours.get(r.customer_id) ?? [];
      list.push(getZonedParts(new Date(r.received_at), timeZone).hour);
      replyHours.set(r.customer_id, list);
    }
    return {
      messages: msgs.map((m) => ({ customerId: m.customer_id, sentAt: m.sent_at, templateName: m.template_name, content: m.content, opportunityType: m.opportunity_type })),
      assignments: assigns.map((a) => ({ customerId: a.customer_id, group: a.group_name, assignedAt: a.assigned_at, messagedAt: a.messaged_at, segment: a.segment ?? null })),
      replyHours,
    };
  } catch (err) {
    console.warn("[intelligence] Couldn't load send history for learning:", err instanceof Error ? err.message : err);
    return empty;
  }
}

/**
 * The owner's settings by normalized service name: return days (the price
 * list first, then the older per-service settings) and prices.
 */
async function loadOwnerServices(supabase: SupabaseClient, businessId: string): Promise<{ returnDays: Record<string, number>; prices: Record<string, number> }> {
  const [services, baselines] = await Promise.all([
    supabase.from("services").select("name, price, default_return_days").eq("business_id", businessId).limit(500),
    supabase.from("service_baselines").select("service, expected_return_days").eq("business_id", businessId).limit(500),
  ]);
  const days: Record<string, number> = {};
  const prices: Record<string, number> = {};
  for (const b of (baselines.data ?? []) as { service: string; expected_return_days: number | null }[]) {
    if (b.expected_return_days && b.expected_return_days > 0) days[normalizeServiceName(b.service)] = b.expected_return_days;
  }
  for (const s of (services.data ?? []) as { name: string; price: number | null; default_return_days: number | null }[]) {
    if (s.default_return_days && s.default_return_days > 0) days[normalizeServiceName(s.name)] = s.default_return_days;
    const price = Number(s.price);
    if (Number.isFinite(price) && price > 0) prices[normalizeServiceName(s.name)] = price;
  }
  return { returnDays: days, prices };
}

/** The owner's "this name means that service" choices (migration 0032), normalized alias -> service name. */
export async function loadServiceAliases(supabase: SupabaseClient, businessId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.from("service_aliases").select("alias, service_name").eq("business_id", businessId).limit(1000);
  const map: Record<string, string> = {};
  if (error || !data) return map;
  for (const r of data as { alias: string; service_name: string }[]) map[normalizeServiceName(r.alias)] = r.service_name;
  return map;
}

/* ------------------------------ The cache ------------------------------ */

const UPSERT_CHUNK = 500;

/**
 * Full analysis, then stores every customer's answer and today's snapshot
 * (migration 0032). Best effort on the writes: if the tables aren't there
 * yet, the fresh insight is still returned.
 */
export async function refreshInsightCache(
  business: BusinessRow,
  options: { supabase?: SupabaseClient; now?: Date; remindLimit?: number; withBacktest?: boolean } = {}
): Promise<BusinessInsight> {
  const supabase = options.supabase ?? createClient();
  const now = options.now ?? new Date();
  const inputs = await loadIntelInputs(business, { supabase, now });
  const insight = analyzeWithLearning(inputs, options.remindLimit ?? 20);
  const quality = checkDataQuality({ visits: inputs.visits, timeZone: inputs.ctx.timeZone });
  const backtest = options.withBacktest ? runBacktest({ customers: inputs.customers, visits: inputs.visits, ctx: inputs.ctx }) : null;

  const computedAt = now.toISOString();
  const rows = insight.customers
    .filter((c) => c.occasions > 0)
    .map((c) => toInsightRow(business.id, c, computedAt, quality.customerFlags.get(c.customer.id) ?? []));
  try {
    for (const part of chunk(rows, UPSERT_CHUNK)) {
      const { error } = await supabase.from("customer_insights").upsert(part, { onConflict: "business_id,customer_id" });
      if (error) throw new Error(error.message);
    }
    // Rows for customers whose visits are gone (e.g. bills deleted).
    await supabase.from("customer_insights").delete().eq("business_id", business.id).lt("computed_at", computedAt);
    const day = businessDateKey(now, inputs.ctx.timeZone);
    let keepBacktest: BacktestReport | null = backtest;
    // Today's first forecast is the one to check later: a run in the evening already knows who came today.
    const { data: todays, error: todaysError } = await supabase.from("insight_snapshots").select("backtest, forecast7:summary->forecast7").eq("business_id", business.id).eq("day", day).maybeSingle();
    // If today's stored answers could not be read, leave them as they are: writing now could replace the morning's forecast and the accuracy test.
    if (todaysError) throw new Error(`reading today's stored answers: ${todaysError.message}`);
    const stored = todays as { backtest: BacktestReport | null; forecast7: { customers: number; sales: number; factor?: number } | null } | null;
    if (!keepBacktest) keepBacktest = stored?.backtest ?? null;
    // Accelio checks itself: past forecasts against what happened, and a gentle correction if they leaned one way.
    insight.forecastTrack = forecastTrack(await loadStoredForecasts(supabase, business.id, day), insight.daily, day);
    // Kept as the owner sees it (with the correction just worked out), and the correction with it.
    const correction = insight.forecastTrack.correction;
    const forecast7 = stored?.forecast7 ?? forecastToKeep(insightForecast(insight, day), correction);
    const snapshot = toSnapshotRow(business.id, day, insight, computedAt, { dataQualityScore: quality.score, backtest: keepBacktest, forecast7 });
    const { error } = await supabase.from("insight_snapshots").upsert(snapshot, { onConflict: "business_id,day" });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.warn("[intelligence] Couldn't store insights:", err instanceof Error ? err.message : err);
  }
  await saveLearnedCycles(supabase, business.id, insight.learnedCycles);
  return insight;
}

/** The 7-day forecasts kept on past mornings (as the owner saw them, each with the correction that was in it), oldest first. Empty if none. */
export async function loadStoredForecasts(supabase: SupabaseClient, businessId: string, today: string, days = 70): Promise<StoredForecast[]> {
  try {
    const { data, error } = await supabase
      .from("insight_snapshots")
      .select("day, forecast7:summary->forecast7")
      .eq("business_id", businessId)
      .gte("day", addDaysToDateKey(today, -days))
      .lt("day", today)
      .not("summary->forecast7", "is", null)
      .order("day", { ascending: true })
      .limit(days + 5);
    if (error || !data) return [];
    const out: StoredForecast[] = [];
    for (const row of data as { day: string; forecast7: { customers?: number; sales?: number; factor?: number } | null }[]) {
      const customers = Number(row.forecast7?.customers);
      const sales = Number(row.forecast7?.sales);
      const factor = Number(row.forecast7?.factor);
      if (Number.isFinite(customers) && Number.isFinite(sales)) out.push({ day: row.day, customers, sales, factor: Number.isFinite(factor) && factor > 0 ? factor : 1 });
    }
    return out;
  } catch {
    return [];
  }
}

/** Today's stored snapshot (null if none yet or not migrated). */
export async function loadTodaySnapshot(supabase: SupabaseClient, business: BusinessRow, now: Date = new Date()): Promise<InsightSnapshotRow | null> {
  const day = businessDateKey(now, getBusinessTimeZone(business));
  const { data, error } = await supabase.from("insight_snapshots").select("*").eq("business_id", business.id).eq("day", day).maybeSingle();
  if (error || !data) return null;
  return data as InsightSnapshotRow;
}

/** Recent snapshots, newest first (for "last week vs this week"). */
export async function loadRecentSnapshots(supabase: SupabaseClient, businessId: string, days = 35): Promise<InsightSnapshotRow[]> {
  const { data, error } = await supabase
    .from("insight_snapshots")
    .select("business_id, day, status_counts, customers_with_visits, monthly_at_risk, retention_score, data_quality_score, computed_at")
    .eq("business_id", businessId)
    .order("day", { ascending: false })
    .limit(days);
  if (error || !data) return [];
  return data as InsightSnapshotRow[];
}

/**
 * The business insight for screens: today's stored answers when there are
 * some (fast: no bill history is read), otherwise a full run that also
 * fills the cache. Consent and "messaged recently" are re-checked live.
 */
export async function getBusinessInsight(
  business: BusinessRow,
  options: { supabase?: SupabaseClient; now?: Date; remindLimit?: number } = {}
): Promise<BusinessInsight> {
  const supabase = options.supabase ?? createClient();
  const now = options.now ?? new Date();
  const remindLimit = options.remindLimit ?? 20;
  const snapshot = await loadTodaySnapshot(supabase, business, now);
  // No answers stored today, or answers from before Accelio tracked where a salon's data starts: run afresh (once).
  if (!snapshot || !snapshot.summary || !("pulse" in snapshot.summary) || !snapshot.summary.salon?.history) {
    return refreshInsightCache(business, { supabase, now, remindLimit });
  }

  const timeZone = getBusinessTimeZone(business);
  const cooldownSince = zonedTimeToUtc(addDaysToDateKey(businessDateKey(now, timeZone), -8), "00:00", timeZone).toISOString();
  const [customerRows, rows, messages] = await Promise.all([
    listCustomers(business.id, supabase),
    loadInsightRows(supabase, business.id),
    fetchAllPages<SentMessageRow>((from, to) =>
      supabase
        .from("messages")
        .select("customer_id, sent_at")
        .eq("business_id", business.id)
        .not("customer_id", "is", null)
        .not("sent_at", "is", null)
        .gte("sent_at", cooldownSince)
        .order("id")
        .range(from, to)
    ),
  ]);
  const lastMessaged = new Map<string, string>();
  for (const m of messages) {
    const prev = lastMessaged.get(m.customer_id);
    if (!prev || m.sent_at > prev) lastMessaged.set(m.customer_id, m.sent_at);
  }
  const rowByCustomer = new Map(rows.map((r) => [r.customer_id, r]));
  const ctx = { now, timeZone };
  const customers = customerRows.map((c) => {
    const intel = toIntelCustomer(c, lastMessaged.get(c.id) ?? null);
    const row = rowByCustomer.get(c.id);
    return row ? fromInsightRow(row, intel, ctx) : emptyInsight(intel);
  });
  return rebuildBusinessInsight(customers, snapshot.summary, remindLimit);
}

async function loadInsightRows(supabase: SupabaseClient, businessId: string): Promise<Pick<CustomerInsightRow, "customer_id" | "detail" | "data_flags" | "confidence">[]> {
  const page = (from: number, to: number) =>
    supabase
      .from("customer_insights")
      .select("customer_id, detail, data_flags, confidence")
      .eq("business_id", businessId)
      .order("customer_id")
      .range(from, to);
  const { count } = await supabase.from("customer_insights").select("customer_id", { count: "exact", head: true }).eq("business_id", businessId);
  return count != null ? fetchAllPagesParallel(page, count) : fetchAllPages(page);
}

/**
 * Re-analyses one customer (after a bill) and stores the answer, using the
 * salon's saved learned cycles so it matches the nightly run.
 */
export async function refreshCustomerInsight(business: BusinessRow, customerId: string, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<CustomerInsight | null> {
  try {
    const timeZone = getBusinessTimeZone(business);
    const since = zonedTimeToUtc(addDaysToDateKey(businessDateKey(now, timeZone), -HISTORY_DAYS), "00:00", timeZone).toISOString();
    const [{ data: customer }, { data: events }, learned, ownerServices, aliases, { data: lastMsg }, snapshot, ratings, inactiveStaff, overrides, register] = await Promise.all([
      supabase.from("customers").select("*").eq("business_id", business.id).eq("id", customerId).maybeSingle(),
      supabase
        .from("customer_events")
        .select("customer_id, occurred_at, service, amount, bill_id, notes")
        .eq("business_id", business.id)
        .eq("customer_id", customerId)
        .eq("event_type", "visit")
        .gte("occurred_at", since)
        .order("occurred_at")
        .limit(1000),
      loadLearnedCycles(supabase, business.id),
      loadOwnerServices(supabase, business.id),
      loadServiceAliases(supabase, business.id),
      supabase
        .from("messages")
        .select("sent_at")
        .eq("business_id", business.id)
        .eq("customer_id", customerId)
        .not("sent_at", "is", null)
        .order("sent_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      loadTodaySnapshot(supabase, business, now),
      loadRatings(supabase, business.id, timeZone, now),
      loadInactiveStaff(supabase, business.id),
      loadOverrides(supabase, business.id, customerId),
      loadRegisterFacts(supabase, business.id, customerId),
    ]);
    if (!customer) return null;
    const rows = (events ?? []) as VisitEventRow[];
    const billIds = Array.from(new Set(rows.map((r) => r.bill_id).filter((b): b is string => Boolean(b))));
    const staffByLine = new Map<string, string>();
    const discounted = new Set<string>();
    if (billIds.length) {
      const [{ data: items }, { data: bills }] = await Promise.all([
        supabase.from("bill_items").select("bill_id, service_name, staff_name").in("bill_id", billIds.slice(0, 300)),
        supabase.from("bills").select("id").in("id", billIds.slice(0, 300)).is("voided_at", null).gt("discount", 0),
      ]);
      for (const item of (items ?? []) as BillItemStaffRow[]) {
        if (item.staff_name) staffByLine.set(`${item.bill_id}|${item.service_name.trim().toLowerCase()}`, item.staff_name);
      }
      for (const b of (bills ?? []) as { id: string }[]) discounted.add(b.id);
    }
    const visits = applyServiceAliases(
      rows.map((e) => ({
        customerId,
        at: e.occurred_at,
        service: e.service,
        amount: e.amount === null ? null : Number(e.amount),
        billId: e.bill_id,
        staff: e.bill_id && e.service ? (staffByLine.get(`${e.bill_id}|${e.service.trim().toLowerCase()}`) ?? null) : null,
        discounted: e.bill_id ? discounted.has(e.bill_id) : false,
        ...(isImportedVisit(e) ? { imported: true } : {}),
      })),
      aliases
    );
    const storedSalon = (snapshot?.summary as { salon?: SalonSignals } | undefined)?.salon;
    // Where the salon's real data starts: from today's stored answers, else the latest stored ones, else looked up.
    const history = storedSalon?.history ?? (await loadSalonHistory(supabase, business, now));
    const insight = analyzeCustomer({
      customer: toIntelCustomer(customer as CustomerRow, (lastMsg as { sent_at: string } | null)?.sent_at ?? null, register.get(customerId) ?? null),
      visits,
      ctx: {
        now,
        timeZone,
        salonType: business.salon_type ?? null,
        ownerReturnDays: ownerServices.returnDays,
        prices: ownerServices.prices,
        ratings,
        inactiveStaff,
        salon: storedSalon ? { ...storedSalon, inactiveStaff } : undefined,
        history,
        tickets: storedSalon?.tickets,
        adjustRanges: shouldAdjustRanges(snapshot?.backtest ?? null),
        overrides,
      },
      learned,
    });
    const storedLearning = (snapshot?.summary as { learning?: StoredLearning | null } | undefined)?.learning ?? null;
    const learnedInsight = applyLearning(
      insight,
      storedLearning,
      bestSendTime({ replyHours: [], usualVisitTime: insight.usualTime, salonBestBand: storedLearning?.salonBestBand ?? null }),
      {}
    );
    const flags = checkDataQuality({ visits, timeZone }).customerFlags.get(customerId) ?? [];
    if (learnedInsight.occasions > 0) {
      await supabase.from("customer_insights").upsert(toInsightRow(business.id, learnedInsight, now.toISOString(), flags), { onConflict: "business_id,customer_id" });
    } else {
      await supabase.from("customer_insights").delete().eq("business_id", business.id).eq("customer_id", customerId);
    }
    return learnedInsight;
  } catch (err) {
    console.warn("[intelligence] Couldn't refresh customer insight:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Where a salon's real data starts, without running the full analysis: from
 * the latest stored answers that say (today's, else the most recent day's),
 * else from the day of its first visit that isn't a register import (a
 * salon's very first bills). For the per-bill refresh and the monthly report.
 */
export async function loadSalonHistory(supabase: SupabaseClient, business: BusinessRow, now: Date = new Date()): Promise<SalonHistory> {
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  try {
    const { data } = await supabase
      .from("insight_snapshots")
      .select("day, history:summary->salon->history")
      .eq("business_id", business.id)
      .not("summary->salon->history", "is", null)
      .order("day", { ascending: false })
      .limit(1)
      .maybeSingle();
    const stored = (data as { day: string; history: SalonHistory | null } | null)?.history ?? null;
    if (stored && typeof stored === "object" && "observedFrom" in stored) {
      // Stored on an earlier day: the dates stand, the day count moves on.
      return { ...stored, observedDays: stored.observedFrom ? Math.max(0, daysBetweenDateKeys(stored.observedFrom, today)) : 0 };
    }
  } catch {
    /* fall through to the first visit */
  }
  return loadHistoryStart(supabase, business, timeZone, today);
}

/** The day of the salon's first visit that isn't a register import, as a one-stretch history. */
async function loadHistoryStart(supabase: SupabaseClient, business: BusinessRow, timeZone: string, today: string): Promise<SalonHistory> {
  // Two plain filters (notes empty, or notes that aren't the import marker): no OR syntax to get wrong.
  const base = () => supabase.from("customer_events").select("occurred_at").eq("business_id", business.id).eq("event_type", "visit");
  const [noNote, otherNote] = await Promise.all([
    base().is("notes", null).order("occurred_at", { ascending: true }).limit(1).maybeSingle(),
    base().neq("notes", IMPORTED_VISIT_NOTE).order("occurred_at", { ascending: true }).limit(1).maybeSingle(),
  ]);
  const times = [noNote.data, otherNote.data].map((d) => (d as { occurred_at: string } | null)?.occurred_at).filter((t): t is string => Boolean(t));
  const first = times.length ? times.sort()[0] : null;
  const observedFrom = first ? businessDateKey(new Date(first), timeZone) : today;
  const warmupDays = warmupDaysFor(business.salon_type ?? null);
  return {
    observedFrom,
    observedDays: Math.max(0, daysBetweenDateKeys(observedFrom, today)),
    warmupUntil: addDaysToDateKey(observedFrom, warmupDays),
    importedCustomers: 0,
    stretches: [observedFrom],
    warmupDays,
  };
}

/**
 * Forces the next screen to re-run the full analysis (after an import or
 * bulk change). The forecasts kept on past mornings are put back: they are
 * a record of what Accelio said then, and the weekly check would otherwise
 * start again from nothing every time a service name is fixed. Pass
 * `keepForecasts: false` when the salon's data itself was replaced (the
 * demo salon), so old forecasts are not checked against different bills.
 */
export async function invalidateInsightCache(businessId: string, supabase: SupabaseClient = createClient(), options: { keepForecasts?: boolean; now?: Date } = {}): Promise<void> {
  const keep = options.keepForecasts ?? true;
  let kept: { day: string; forecast7: unknown }[] = [];
  if (keep) {
    const since = new Date((options.now ?? new Date()).getTime() - 80 * 86_400_000).toISOString().slice(0, 10);
    const { data, error: readError } = await supabase
      .from("insight_snapshots")
      .select("day, forecast7:summary->forecast7")
      .eq("business_id", businessId)
      .gte("day", since)
      .not("summary->forecast7", "is", null)
      .limit(120);
    if (readError) console.warn("[intelligence] Couldn't read kept forecasts before resetting:", readError.message);
    kept = ((data ?? []) as { day: string; forecast7: unknown }[]).filter((r) => r.forecast7 != null);
  }
  const { error } = await supabase.from("insight_snapshots").update({ summary: {} }).eq("business_id", businessId);
  if (error) {
    console.warn("[intelligence] Couldn't reset stored insights:", error.message);
    return;
  }
  if (kept.length) {
    const { error: writeError } = await supabase
      .from("insight_snapshots")
      .upsert(kept.map((r) => ({ business_id: businessId, day: r.day, summary: { forecast7: r.forecast7 } })), { onConflict: "business_id,day" });
    if (writeError) console.warn("[intelligence] Couldn't put the kept forecasts back:", writeError.message);
  }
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
