import Link from "next/link";
import { ChevronLeft, ChevronRight, Timer } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser, getCurrentRole } from "@/lib/business/queries";
import { seesStaffSales, type AppRole } from "@/lib/auth/page-access";
import { getDayEndReport } from "@/lib/counter/queries";
import { createClient } from "@/lib/supabase/server";
import { BILL_TARGET_SECONDS, summarizeTimings, weeklyBillSpeed, type BillKind } from "@/lib/counter/easy";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import { PAYMENT_MODE_LABELS, PAYMENT_MODES } from "@/lib/counter/bill";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

export const dynamic = "force-dynamic";

function isDateKey(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));
}

/** Milestone 3 — day-end report for one business-local day. */
export default async function DayReportPage(props: { searchParams: Promise<{ date?: string }> }) {
  const searchParams = await props.searchParams;
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar guide="day-report" title="Day report" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">The day-end report needs your Supabase project connected.</p>
      </>
    );
  }
  const business = await getBusinessForCurrentUser();
  // Counter staff see the day's totals, not each other's sales (0046).
  const showStaffSales = seesStaffSales(((await getCurrentRole()) ?? "owner") as AppRole);
  if (!business) {
    return (
      <>
        <TopBar guide="day-report" title="Day report" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">Finish setting up your business first.</p>
      </>
    );
  }

  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(new Date(), timeZone);
  const day = isDateKey(searchParams.date) && searchParams.date <= today ? searchParams.date : today;
  const from = zonedTimeToUtc(day, "00:00", timeZone).toISOString();
  const to = zonedTimeToUtc(addDaysToDateKey(day, 1), "00:00", timeZone).toISOString();
  const [report, timingRows] = await Promise.all([
    getDayEndReport(business.id, from, to),
    // The day and the 14 days before it (for this week vs last week).
    fetchAllPages<{ kind: BillKind; seconds: number; created_at: string }>((a, b) =>
      createClient()
        .from("counter_timings")
        .select("kind, seconds, created_at")
        .eq("business_id", business.id)
        .gte("created_at", new Date(new Date(to).getTime() - 15 * 86_400_000).toISOString())
        .lt("created_at", to)
        .order("created_at")
        .range(a, b)
    ).catch(() => [] as { kind: BillKind; seconds: number; created_at: string }[]),
  ]);
  const timing = summarizeTimings(timingRows.filter((r) => r.created_at >= from));
  const week = weeklyBillSpeed(timingRows, new Date(to));
  const label = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  return (
    <>
      <TopBar guide="day-report" title="Day report" />
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 p-4 sm:p-8">
        <div className="flex items-center justify-between">
          <Link aria-label="Previous day" href={`/reports/day?date=${addDaysToDateKey(day, -1)}`} className="flex h-11 w-11 items-center justify-center rounded-lg border border-border">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <p className="font-medium">{day === today ? `Today · ${label}` : label}</p>
          {day < today ? (
            <Link aria-label="Next day" href={`/reports/day?date=${addDaysToDateKey(day, 1)}`} className="flex h-11 w-11 items-center justify-center rounded-lg border border-border">
              <ChevronRight className="h-5 w-5" />
            </Link>
          ) : (
            <span className="h-11 w-11" />
          )}
        </div>

        {timing.averageSeconds != null && (
          <Card className="flex items-center gap-3 p-4">
            <Timer className="h-6 w-6 shrink-0 text-brand-600" />
            <div className="text-sm">
              <p className="font-semibold">
                <T>Average bill time</T>: {timing.averageSeconds} s
              </p>
              <p className="text-muted-foreground">
                {timing.byKind.repeat ? `Regulars ${timing.byKind.repeat.median} s (goal ${BILL_TARGET_SECONDS.repeat} s)` : ""}
                {timing.byKind.new ? `${timing.byKind.repeat ? " · " : ""}New customers ${timing.byKind.new.median} s (goal ${BILL_TARGET_SECONDS.new} s)` : ""}
                {timing.onTarget != null ? ` · ${Math.round(timing.onTarget * 100)}% on time` : ""}
              </p>
            </div>
          </Card>
        )}
        {week.thisWeek.bills > 0 && (
          <Card className="p-4 text-sm">
            <p className="font-semibold">Bill speed, last 7 days</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["repeat", "new"] as const).map((k) => {
                const m = week.thisWeek.byKind[k]?.median;
                const ok = m != null && m <= BILL_TARGET_SECONDS[k];
                return (
                  <div key={k} className={`rounded-xl p-3 ${m == null ? "bg-muted/50" : ok ? "bg-success-50" : "bg-amber-50"}`}>
                    <p className="text-xs text-muted-foreground">{k === "repeat" ? "Regular customer" : "New customer"}</p>
                    <p className="text-lg font-semibold">{m != null ? `${m} s` : "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      Goal {BILL_TARGET_SECONDS[k]} s{m != null ? (ok ? " ✓" : ` · ${m - BILL_TARGET_SECONDS[k]} s over`) : ""}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-muted-foreground">
              {week.thisWeek.bills} bills timed
              {week.fasterBy != null && week.fasterBy !== 0 ? ` · ${Math.abs(week.fasterBy)} s ${week.fasterBy > 0 ? "faster" : "slower"} than the week before` : ""}
              {week.thisWeek.onTarget != null ? ` · ${Math.round(week.thisWeek.onTarget * 100)}% on time` : ""}
            </p>
          </Card>
        )}

        {!report ? (
          <p className="text-sm text-muted-foreground">The report isn&apos;t available yet — apply database migration 0021 (see the README).</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <p className="text-xs text-muted-foreground"><T>Total sales</T></p>
                <p className="text-2xl font-semibold">{formatINR(Number(report.total_sales))}</p>
                <p className="text-xs text-muted-foreground">
                  {report.bill_count} bill{report.bill_count === 1 ? "" : "s"}
                  {Number(report.total_discount) > 0 ? ` · ${formatINR(Number(report.total_discount))} discount` : ""}
                </p>
                {Number(report.wallet_used ?? 0) > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Collected {formatINR(Number(report.total_collected ?? report.total_sales))} · {formatINR(Number(report.wallet_used))} from wallets
                  </p>
                )}
                {(Number(report.cashback_given ?? 0) > 0 || Number(report.stamp_rewards ?? 0) > 0) && (
                  <p className="text-xs text-muted-foreground">
                    {formatINR(Number(report.cashback_given ?? 0))} cashback given · {report.stamp_rewards ?? 0} stamp reward
                    {report.stamp_rewards === 1 ? "" : "s"}
                  </p>
                )}
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Customers</p>
                <p className="text-2xl font-semibold">{report.new_customers + report.returning_customers}</p>
                <p className="text-xs text-muted-foreground">
                  {report.new_customers} new · {report.returning_customers} returning
                  {report.guest_bills > 0 ? ` · ${report.guest_bills} guest` : ""}
                </p>
              </Card>
            </div>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Cash vs UPI vs card (money collected)</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 text-sm">
                {PAYMENT_MODES.map((m) => (
                  <div key={m} className="rounded-xl bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">{PAYMENT_MODE_LABELS[m]}</p>
                    <p className="font-semibold">{formatINR(Number(report.by_payment_mode[m]?.amount ?? 0))}</p>
                    <p className="text-xs text-muted-foreground">{report.by_payment_mode[m]?.count ?? 0} bills</p>
                  </div>
                ))}
                {Number(report.fixed_bills ?? 0) > 0 && (
                  <p className="col-span-3 text-xs text-muted-foreground">
                    {report.fixed_bills} bill{report.fixed_bills === 1 ? " was" : "s were"} fixed at the counter today; the cancelled copies aren&apos;t counted.
                  </p>
                )}
                {Number(report.split_bills ?? 0) > 0 && (
                  <p className="col-span-3 text-xs text-muted-foreground">
                    {report.split_bills} split bill{report.split_bills === 1 ? "" : "s"}: each part is counted under Cash, UPI or Card.
                  </p>
                )}
              </CardContent>
            </Card>

            {showStaffSales && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base"><T>Sales per staff</T></CardTitle>
              </CardHeader>
              <CardContent>
                {report.by_staff.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No bills yet.</p>
                ) : (
                  <ul className="divide-y divide-border text-sm">
                    {report.by_staff.map((s) => (
                      <li key={s.staff} className="flex justify-between py-2">
                        <span>{s.staff}</span>
                        <span>
                          {formatINR(Number(s.amount))} <span className="text-muted-foreground">· {s.items} services</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            )}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Top services</CardTitle>
              </CardHeader>
              <CardContent>
                {report.top_services.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No bills yet.</p>
                ) : (
                  <ul className="divide-y divide-border text-sm">
                    {report.top_services.map((s) => (
                      <li key={s.service} className="flex justify-between py-2">
                        <span>
                          {s.service} <span className="text-muted-foreground">× {s.count}</span>
                        </span>
                        <span>{formatINR(Number(s.amount))}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
