/**
 * Smart offers: loads everything the planner studies for one salon, and the
 * results of the offers it already prepared. Reads only; RLS keeps it to the
 * signed-in member's business.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, type DateKey } from "@/lib/dates";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { loadBusyHours } from "@/lib/intelligence/smart-owner-queries";
import { upcomingMoments } from "@/lib/intelligence/seasons";
import { serviceKeyFor } from "@/lib/intelligence/engine";
import { getServiceKnowledge } from "@/lib/intelligence/knowledge";
import { listServices } from "@/lib/counter/queries";
import { businessTemplateLanguage } from "@/lib/templates/prepare";
import type { BusinessInsight } from "@/lib/intelligence/business";
import type { BusyHours } from "@/lib/intelligence/busy-hours";
import { growthLevers, salesBridge, type GrowthLever, type SalesBridge } from "@/lib/intelligence/levers";
import type { BusinessRow, ServiceRow } from "@/types/database";
import {
  planOffers,
  summarizeOfferResult,
  type OfferLanguage,
  type OfferPlanResult,
  type OfferResultSummary,
  type OfferType,
  type PastOfferResult,
  type PlannerInput,
  type PlannerService,
} from "./planner";

export interface PreparedOffer {
  id: string;
  planKey: string;
  type: OfferType;
  title: string;
  offerText: string;
  discountPercent: number;
  validFrom: DateKey;
  validTo: DateKey;
  createdAt: string;
  campaignId: string | null;
  campaignStatus: string | null;
  expectedNet: number | null;
  result: OfferResultSummary | null;
}

interface SmartOfferRow {
  id: string;
  plan_key: string;
  offer_type: OfferType;
  title: string;
  offer_text: string;
  discount_percent: number | string;
  valid_from: string;
  valid_to: string;
  created_at: string;
  campaign_id: string | null;
  expected: { net?: number; comingAnyway?: number; extraVisits?: number; discountCost?: number } | null;
  status: string;
  campaigns?: { status: string } | { status: string }[] | null;
}

interface ResultRow {
  offer_id: string;
  offered: number;
  offered_returned: number;
  held_back: number;
  held_returned: number;
  offered_sales: number | string;
}

/** The salon's price list in planner terms (knowledge keys, discreet flags). */
export function toPlannerServices(rows: Pick<ServiceRow, "name" | "price" | "active">[], salonType: BusinessRow["salon_type"]): PlannerService[] {
  return rows
    .filter((s) => s.active !== false && Number(s.price) > 0)
    .map((s) => {
      const key = serviceKeyFor(s.name, { salonType: salonType ?? null });
      return { name: s.name, price: Number(s.price), key, discreet: getServiceKnowledge(key)?.discreet ?? false };
    });
}

function offerLanguage(business: BusinessRow): OfferLanguage {
  const lang = businessTemplateLanguage(business);
  return lang === "hi" || lang === "hinglish" || lang === "bn" ? lang : "en";
}

/** Offers this salon prepared (newest first) with their measured results. Empty before migration 0047. */
export async function listPreparedOffers(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<PreparedOffer[]> {
  const today = businessDateKey(now, getBusinessTimeZone(business));
  const { data, error } = await supabase
    .from("smart_offers")
    .select("id, plan_key, offer_type, title, offer_text, discount_percent, valid_from, valid_to, created_at, campaign_id, expected, status, campaigns(status)")
    .eq("business_id", business.id)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) {
    if (!/smart_offers/.test(error.message)) console.error("[offers] Couldn't load prepared offers.", error.message);
    return [];
  }
  const rows = (data ?? []) as SmartOfferRow[];
  const results = new Map<string, ResultRow>();
  if (rows.length) {
    const { data: res, error: resError } = await supabase.rpc("smart_offer_results", { p_business_id: business.id });
    if (resError) console.error("[offers] Couldn't load offer results.", resError.message);
    for (const r of (res ?? []) as ResultRow[]) results.set(r.offer_id, r);
  }
  return rows.map((r) => {
    const res = results.get(r.id);
    const campaign = Array.isArray(r.campaigns) ? r.campaigns[0] : r.campaigns;
    const sent = campaign?.status === "sending" || campaign?.status === "completed";
    return {
      id: r.id,
      planKey: r.plan_key,
      type: r.offer_type,
      title: r.title,
      offerText: r.offer_text,
      discountPercent: Number(r.discount_percent),
      validFrom: r.valid_from as DateKey,
      validTo: r.valid_to as DateKey,
      createdAt: r.created_at,
      campaignId: r.campaign_id,
      campaignStatus: campaign?.status ?? null,
      expectedNet: typeof r.expected?.net === "number" ? r.expected.net : null,
      result:
        res && sent
          ? summarizeOfferResult({
              offered: res.offered,
              offeredReturned: res.offered_returned,
              heldBack: res.held_back,
              heldReturned: res.held_returned,
              offeredSales: Number(res.offered_sales),
              ended: (r.valid_to as DateKey) < addDaysToDateKey(today, -1),
              discountPercent: Number(r.discount_percent) || 0,
              offerType: r.offer_type,
              planned: r.expected,
            })
          : null,
    };
  });
}

/** What the planner learns from: finished, sent offers measured against their hold-back. */
export function pastResultsFrom(prepared: PreparedOffer[]): PastOfferResult[] {
  return prepared
    .filter((p) => p.result && p.result.verdict !== "too_early")
    .map((p) => ({
      type: p.type,
      discountPercent: p.discountPercent,
      offered: p.result!.offered,
      offeredReturned: p.result!.offeredReturned,
      heldBack: p.result!.heldBack,
      heldReturned: p.result!.heldReturned,
    }));
}

export interface OfferWorkspace {
  plan: OfferPlanResult;
  prepared: PreparedOffer[];
  insight: BusinessInsight;
  input: PlannerInput;
  busy: BusyHours | null;
}

/** Studies the salon and plans this week's offers. */
export async function loadOfferWorkspace(business: BusinessRow, options: { supabase?: SupabaseClient; now?: Date } = {}): Promise<OfferWorkspace> {
  const supabase = options.supabase ?? createClient();
  const now = options.now ?? new Date();
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const [insight, services, busy, prepared] = await Promise.all([
    getBusinessInsight(business, { supabase, now }),
    listServices(business.id, supabase),
    loadBusyHours(business, supabase, now).catch(() => null),
    listPreparedOffers(business, supabase, now),
  ]);
  const salonType = business.salon_type ?? null;
  // Customers already holding an offer that's still running aren't offered another.
  const running = new Set<string>();
  const runningIds = prepared.filter((p) => p.validTo >= today).map((p) => p.id);
  if (runningIds.length) {
    const { data } = await supabase.from("smart_offer_members").select("customer_id").in("offer_id", runningIds).limit(5000);
    for (const r of (data ?? []) as { customer_id: string }[]) running.add(r.customer_id);
  }
  const input: PlannerInput = {
    today,
    salonType,
    salonName: business.name,
    customers: insight.customers.filter((c) => !running.has(c.customer.id)),
    services: toPlannerServices(services, salonType),
    pairs: insight.pairs,
    trends: insight.serviceTrends,
    weekdays: insight.weekdays,
    quietSlots: busy?.enough ? busy.quietSlots : [],
    closedDays: busy?.closedDays ?? [],
    moments: upcomingMoments(today, salonType),
    learning: insight.learning ?? null,
    measuredUplift: insight.upliftMeasured ? insight.upliftUsed : null,
    pastResults: pastResultsFrom(prepared),
    holdoutPercent: business.holdout_percent ?? 20,
    discreet: Boolean(business.discreet_reminders),
    language: offerLanguage(business),
  };
  return { plan: planOffers(input), prepared, insight, input, busy };
}

/** Why sales moved this week and where the next ₹ can come from, from a loaded workspace. */
export function workspaceBigPicture(ws: OfferWorkspace): { bridge: SalesBridge | null; levers: GrowthLever[] } {
  const prices = new Map<string, number>();
  for (const s of ws.input.services) {
    const cur = prices.get(s.key);
    if (cur == null || s.price < cur) prices.set(s.key, s.price);
  }
  const { levers } = growthLevers({
    today: ws.input.today,
    customers: ws.insight.customers,
    daily: ws.insight.daily ?? [],
    pairs: ws.insight.pairs,
    trends: ws.insight.serviceTrends,
    prices,
    busy: ws.busy,
    measuredUplift: ws.input.measuredUplift,
    firstReturnRate: ws.insight.salon?.firstReturn?.returnRate ?? null,
  });
  return { bridge: salesBridge(ws.insight.daily ?? []), levers };
}
