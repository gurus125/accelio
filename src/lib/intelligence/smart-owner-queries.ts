/**
 * Loads the smart-owner numbers: busy hours, money leaks, the monthly report
 * and the monthly target. Everything is aggregated in SQL (migration 0044),
 * so a busy salon never hits the 1,000-row limit. RLS and the functions'
 * own checks scope reads to the owner's business; the scheduler passes the
 * service-role client.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateKey, businessDateKey, daysBetweenDateKeys, getBusinessTimeZone, zonedTimeToUtc, type DateKey } from "@/lib/dates";
import { REACTIVATION_ATTRIBUTION_DAYS } from "@/lib/analytics/reactivation";
import { estimateMoneyBack, type MoneyBackCounts } from "@/lib/proof/money-back";
import type { BusinessRow } from "@/types/database";
import { busyHours, type BusyHours, type HourCell } from "./busy-hours";
import { moneyLeaks, type MoneyLeaks, type StaffDayRow } from "./money-leaks";
import { addMonths, monthDateKeys, monthlyReport, monthOf, targetPace, type MonthlyReport, type PeriodSummary, type TargetPace } from "./monthly";
import { forecast } from "./owner";
import type { BusinessInsight } from "./business";
import { visitsKnown } from "./engine";
import { loadSalonHistory } from "./queries";
import { warmupWindows } from "./history";

const BUSY_WEEKS = 8;

function startOf(day: DateKey, timeZone: string): string {
  return zonedTimeToUtc(day, "00:00", timeZone).toISOString();
}

/** Bills per weekday and hour over the last 8 weeks (or since the first bill). */
export async function loadBusyHours(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<BusyHours> {
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const from = addDaysToDateKey(today, -BUSY_WEEKS * 7);
  const [{ data: cells }, { data: first }] = await Promise.all([
    supabase.rpc("bill_hour_counts", { p_business_id: business.id, p_from: startOf(from, timeZone), p_to: startOf(today, timeZone) }),
    supabase.from("bills").select("billed_at").eq("business_id", business.id).is("voided_at", null).order("billed_at").limit(1).maybeSingle(),
  ]);
  const firstDay = first ? businessDateKey(new Date((first as { billed_at: string }).billed_at), timeZone) : today;
  const start = firstDay > from ? firstDay : from;
  const weeks = Math.min(BUSY_WEEKS, Math.floor(daysBetweenDateKeys(start, today) / 7));
  return busyHours((cells ?? []) as HourCell[], weeks);
}

/** Discounts and fixed bills per staff member: this week against the 8 before. */
export async function loadMoneyLeaks(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<MoneyLeaks> {
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const { data, error } = await supabase.rpc("staff_day_money", {
    p_business_id: business.id,
    p_from: startOf(addDaysToDateKey(today, -63), timeZone),
    p_to: startOf(addDaysToDateKey(today, 1), timeZone),
  });
  if (error) throw new Error(error.message);
  const rows: StaffDayRow[] = ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    staff: String(r.staff),
    date: String(r.day).slice(0, 10),
    gross: Number(r.gross) || 0,
    net: Number(r.net) || 0,
    bills: Number(r.bills) || 0,
    bigDiscountBills: Number(r.big_discount_bills) || 0,
    fixedBills: Number(r.fixed_bills) || 0,
    fixedAmount: Number(r.fixed_amount) || 0,
  }));
  return moneyLeaks(rows, today);
}

async function periodSummary(supabase: SupabaseClient, businessId: string, from: string, to: string): Promise<PeriodSummary | null> {
  const { data, error } = await supabase.rpc("period_summary", { p_business_id: businessId, p_from: from, p_to: to });
  if (error || !data) return null;
  return data as PeriodSummary;
}

export function monthlyTarget(business: BusinessRow): number | null {
  const t = Number(business.monthly_target);
  return Number.isFinite(t) && t > 0 ? t : null;
}

/** How far this month is towards the owner's target (null when no target is set). */
export async function loadTargetPace(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<TargetPace | null> {
  const target = monthlyTarget(business);
  if (!target) return null;
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const month = monthOf(today);
  const { start } = monthDateKeys(month);
  const [before, todays] = await Promise.all([
    today > start ? periodSummary(supabase, business.id, startOf(start, timeZone), startOf(today, timeZone)) : Promise.resolve(null),
    periodSummary(supabase, business.id, startOf(today, timeZone), startOf(addDaysToDateKey(today, 1), timeZone)),
  ]);
  return targetPace({ target, month, today, salesBeforeToday: Number(before?.sales ?? 0), salesToday: Number(todays?.sales ?? 0) });
}

/** The monthly proof report for `month` ("YYYY-MM"). */
export async function loadMonthlyReport(
  business: BusinessRow,
  month: string,
  insight: BusinessInsight | null,
  supabase: SupabaseClient = createClient(),
  now: Date = new Date()
): Promise<MonthlyReport | null> {
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(now, timeZone);
  const { start, end } = monthDateKeys(month);
  const prev = monthDateKeys(addMonths(month, -1));
  const [current, previous, money] = await Promise.all([
    periodSummary(supabase, business.id, startOf(start, timeZone), startOf(end, timeZone)),
    periodSummary(supabase, business.id, startOf(prev.start, timeZone), startOf(prev.end, timeZone)),
    supabase.rpc("money_back_report", {
      p_business_id: business.id,
      p_from: startOf(start, timeZone),
      p_to: startOf(end, timeZone),
      p_attribution_days: REACTIVATION_ATTRIBUTION_DAYS,
    }),
  ]);
  if (!current) return null;
  const estimate = money.data ? estimateMoneyBack(money.data as MoneyBackCounts) : null;
  const slipping = (insight?.customers ?? []).filter((c) => visitsKnown(c) >= 3 && (c.status === "slipping" || c.status === "overdue"));
  // Needed for any month and without the full analysis (the WhatsApp report, older months): where the salon's bills started.
  const history = insight?.salon?.history ?? (await loadSalonHistory(supabase, business, now).catch(() => null));
  const next = insight ? forecast({ customers: insight.customers, daily: insight.daily, today, perStaff: insight.perStaff }) : null;
  return monthlyReport({
    month,
    today,
    current,
    previous: previous && (Number(previous.bills) > 0 || Number(previous.sales) > 0) ? previous : null,
    recovered: {
      amount: estimate?.recoveredAmount ?? null,
      customers: estimate?.recoveredCustomers ?? null,
      confidence: estimate?.confidence ?? "none",
    },
    atRisk: { regulars: slipping.length, monthlyAmount: Math.round(slipping.reduce((s, c) => s + (c.monthlyAtRisk || 0), 0)) },
    nextMonthSales: next ? Math.round(next.next30.sales) : null,
    target: monthlyTarget(business),
    warmupUntil: history?.warmupUntil ?? null,
    warmups: warmupWindows(history),
  });
}

/** Last full month's sales (for the suggested target). */
export async function loadLastMonthSales(business: BusinessRow, supabase: SupabaseClient = createClient(), now: Date = new Date()): Promise<number | null> {
  const timeZone = getBusinessTimeZone(business);
  const { start, end } = monthDateKeys(addMonths(monthOf(businessDateKey(now, timeZone)), -1));
  const s = await periodSummary(supabase, business.id, startOf(start, timeZone), startOf(end, timeZone));
  return s ? Number(s.sales) || 0 : null;
}
