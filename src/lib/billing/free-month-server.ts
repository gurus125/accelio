/**
 * Free month, server side: start the 30 days at the first reminder (one free
 * month per WhatsApp number), load "who came back", send the day-7/14/21/25
 * owner updates, and move unpaid salons back to Free when it ends.
 * Subscriptions are written with the service role only (like all billing).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import type { BusinessRow, SubscriptionRow } from "@/types/database";
import {
  FREE_MONTH_OUTREACH_CAP,
  dueUpdateDay,
  endFreeMonth,
  freeMonthDay,
  freeMonthPhase,
  freeMonthResults,
  freeMonthUpdateText,
  startFreeMonthClock,
  type FreeMonthResults,
  type ReminderSent,
  type VisitDay,
} from "./free-month";
import { formatPlanPrice, getPlan } from "./plans";

/** Template names / opportunity types that are reminders or offers. */
const OUTREACH_FILTER =
  "template_name.ilike.%return_reminder%,template_name.ilike.%offer%,opportunity_type.in.(due_to_return,service_reminder,inactive,high_value_inactive,follow_up,campaign)";

/**
 * Called whenever a reminder goes out. If the salon's free month is armed
 * and waiting, the 30 days start now, unless this WhatsApp number already had
 * a free month with another salon (then it quietly ends and they're on Free).
 * Best effort: never blocks sending.
 */
export async function maybeStartFreeMonthClock(businessId: string, now: Date = new Date()): Promise<void> {
  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch {
    return; // no service role (local dev): nothing to do
  }
  try {
    const { data: sub } = await admin.from("subscriptions").select("*").eq("business_id", businessId).maybeSingle();
    if (!sub || freeMonthPhase(sub as SubscriptionRow, now) !== "ready") return;

    const { data: conn } = await admin
      .from("whatsapp_connections")
      .select("phone_number_id")
      .eq("business_id", businessId)
      .eq("connection_status", "connected")
      .maybeSingle();
    const phoneNumberId = (conn as { phone_number_id: string | null } | null)?.phone_number_id ?? null;
    if (phoneNumberId) {
      const { data: claim } = await admin.from("free_month_claims").select("business_id").eq("phone_number_id", phoneNumberId).maybeSingle();
      const owner = (claim as { business_id: string } | null)?.business_id;
      if (owner && owner !== businessId) {
        // This number already had its free month: back to Free.
        await admin.from("subscriptions").update(endFreeMonth()).eq("business_id", businessId);
        return;
      }
      if (!owner) await admin.from("free_month_claims").insert({ phone_number_id: phoneNumberId, business_id: businessId });
    }
    await admin.from("subscriptions").update(startFreeMonthClock(now)).eq("business_id", businessId).eq("status", "trial").is("trial_started_at", null);
  } catch (err) {
    console.warn("[free-month] Couldn't start the clock:", err instanceof Error ? err.message : err);
  }
}

/** True when this WhatsApp number already used a free month with another salon. */
export async function numberAlreadyClaimed(businessId: string, supabase: SupabaseClient): Promise<boolean> {
  const { data: conn } = await supabase.from("whatsapp_connections").select("phone_number_id").eq("business_id", businessId).maybeSingle();
  const id = (conn as { phone_number_id: string | null } | null)?.phone_number_id;
  if (!id) return false;
  const { data } = await supabase.from("free_month_claims").select("business_id").eq("phone_number_id", id).maybeSingle();
  const owner = (data as { business_id: string } | null)?.business_id;
  return Boolean(owner && owner !== businessId);
}

/** Who came back after a reminder: this week and the whole free month so far. */
export async function loadFreeMonthResults(
  business: BusinessRow,
  sub: Pick<SubscriptionRow, "trial_started_at">,
  supabase: SupabaseClient,
  now: Date = new Date()
): Promise<{ week: FreeMonthResults; total: FreeMonthResults } | null> {
  if (!sub.trial_started_at) return null;
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const start = businessDateKey(new Date(sub.trial_started_at), timeZone);
  const sinceIso = zonedTimeToUtc(start, "00:00", timeZone).toISOString();

  const [messages, events] = await Promise.all([
    fetchAllPages<{ customer_id: string | null; sent_at: string | null; created_at: string; customers: { name: string } | { name: string }[] | null }>((from, to) =>
      supabase
        .from("messages")
        .select("customer_id, sent_at, created_at, customers(name)")
        .eq("business_id", business.id)
        .eq("status", "sent")
        .not("customer_id", "is", null)
        .gte("created_at", sinceIso)
        .or(OUTREACH_FILTER)
        .order("id")
        .range(from, to)
    ),
    fetchAllPages<{ customer_id: string; occurred_at: string; amount: number | null }>((from, to) =>
      supabase
        .from("customer_events")
        .select("customer_id, occurred_at, amount")
        .eq("business_id", business.id)
        .eq("event_type", "visit")
        .gte("occurred_at", sinceIso)
        .order("id")
        .range(from, to)
    ),
  ]);

  const reminders: ReminderSent[] = messages
    .filter((m) => m.customer_id)
    .map((m) => ({
      customerId: m.customer_id as string,
      name: (Array.isArray(m.customers) ? m.customers[0]?.name : m.customers?.name) ?? "Customer",
      date: businessDateKey(new Date(m.sent_at ?? m.created_at), timeZone),
    }));
  const byDay = new Map<string, VisitDay>();
  for (const e of events) {
    const date = businessDateKey(new Date(e.occurred_at), timeZone);
    const key = `${e.customer_id}|${date}`;
    const v = byDay.get(key) ?? { customerId: e.customer_id, date, amount: 0 };
    v.amount += Number(e.amount ?? 0);
    byDay.set(key, v);
  }
  const visits = Array.from(byDay.values());
  const total = freeMonthResults(reminders, visits, start, today);
  // "This week": customers whose return visit was in the last 7 days.
  const weekFrom = addDaysToDateKey(today, -6);
  const week = freeMonthResults(reminders, visits.filter((v) => v.date >= weekFrom), start, today);
  return { week, total };
}

export interface FreeMonthRunSummary {
  ended: number;
  updatesSent: number;
}

/**
 * Daily, from the scheduler tick: end free months that are over (back to
 * Free), and send the day-7/14/21/25 owner updates (in the evening, with the
 * evening summary's window). Sending is free text, so it reaches the owner
 * inside their 24-hour WhatsApp window; the same results always show in the
 * app (dashboard and Billing).
 */
export async function runFreeMonthJobs(
  admin: SupabaseClient,
  /** Sends free text to the owner: true = delivered, false = failed, null = not a good hour (try next tick). */
  send: (business: BusinessRow, text: string) => Promise<boolean | null>,
  now: Date = new Date(),
  appUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
): Promise<FreeMonthRunSummary> {
  const summary: FreeMonthRunSummary = { ended: 0, updatesSent: 0 };
  const { data: subs, error } = await admin.from("subscriptions").select("*").eq("status", "trial").limit(2000);
  if (error || !subs) return summary;
  for (const sub of subs as SubscriptionRow[]) {
    try {
      const phase = freeMonthPhase(sub, now);
      if (phase === "used") {
        await admin.from("subscriptions").update(endFreeMonth()).eq("business_id", sub.business_id).eq("status", "trial");
        summary.ended++;
        continue;
      }
      const day = freeMonthDay(sub, now);
      if (day == null) continue;
      const { data: sent } = await admin.from("free_month_updates").select("day").eq("business_id", sub.business_id);
      const due = dueUpdateDay(day, ((sent ?? []) as { day: number }[]).map((r) => r.day));
      if (due == null) continue;
      const { data: business } = await admin.from("businesses").select("*").eq("id", sub.business_id).maybeSingle();
      if (!business) continue;
      const results = await loadFreeMonthResults(business as BusinessRow, sub, admin, now);
      if (!results) continue;
      const language = ((business as BusinessRow).whatsapp_language ?? "en") as "en" | "hi" | "hinglish" | "bn";
      const text = freeMonthUpdateText({
        day: due,
        week: results.week,
        total: results.total,
        price: formatPlanPrice(getPlan("starter")),
        language,
        payLink: appUrl ? `${appUrl.replace(/\/$/, "")}/billing` : "Accelio → Billing",
      });
      const delivered = await send(business as BusinessRow, text).catch(() => false);
      if (delivered === null) continue;
      await admin.from("free_month_updates").upsert({ business_id: sub.business_id, day: due, delivered, sent_at: now.toISOString() }, { onConflict: "business_id,day" });
      summary.updatesSent++;
    } catch (err) {
      console.warn("[free-month] Daily job failed for a business:", err instanceof Error ? err.message : err);
    }
  }
  return summary;
}

/** Everything the free-month card needs, for the signed-in owner (RLS-scoped reads). */
export async function loadFreeMonthView(business: BusinessRow, supabase: SupabaseClient, now: Date = new Date()) {
  const { data } = await supabase.from("subscriptions").select("*").eq("business_id", business.id).maybeSingle();
  const sub = data as SubscriptionRow | null;
  const phase = freeMonthPhase(sub, now);
  const day = freeMonthDay(sub, now);
  const daysLeft = sub && (phase === "ready" || phase === "active") && sub.trial_ends_at ? Math.max(0, Math.ceil((new Date(sub.trial_ends_at).getTime() - now.getTime()) / 86_400_000)) : null;
  let results: FreeMonthResults | null = null;
  let outreachLeft: number | null = null;
  if (phase === "active" && sub) {
    results = (await loadFreeMonthResults(business, sub, supabase, now).catch(() => null))?.total ?? null;
    const { count } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .in("status", ["sending", "sent"])
      .gte("created_at", sub.trial_started_at as string)
      .or(OUTREACH_FILTER);
    outreachLeft = Math.max(0, FREE_MONTH_OUTREACH_CAP - (count ?? 0));
  }
  const endedOnFree = phase === "used" && Boolean(sub?.trial_used_at) && sub?.plan_id === "free" && !sub?.provider_subscription_id;
  return { phase, day, daysLeft, results, outreachLeft, endedOnFree, starterPrice: formatPlanPrice(getPlan("starter")) };
}
