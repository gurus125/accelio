import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PrintButton } from "@/components/gst/print-button";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { loadMonthlyReport } from "@/lib/intelligence/smart-owner-queries";
import { addMonths, isMonthKey, monthOf, type Change } from "@/lib/intelligence/monthly";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

function Delta({ c, money = false }: { c: Change; money?: boolean }) {
  if (c.pct == null) return <span className="text-xs text-muted-foreground">no earlier month to compare</span>;
  const up = c.pct > 0;
  const color = c.pct === 0 ? "text-muted-foreground" : up ? "text-success-600" : "text-danger-600";
  return (
    <span className={`text-xs ${color}`}>
      {c.pct === 0 ? "same as" : `${up ? "▲" : "▼"} ${Math.abs(c.pct)}% vs`} last month ({money ? formatINR(c.previous ?? 0) : c.previous})
    </span>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      {children}
    </div>
  );
}

/** The monthly proof report (owner only): printable, any month. */
export default async function MonthlyReportPage(props: { searchParams: Promise<{ m?: string }> }) {
  const searchParams = await props.searchParams;
  await guardPage("/reports/month");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar title="Monthly report" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">This report needs your Supabase project connected.</p>
      </>
    );
  }
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner") redirect("/dashboard");
  const business = membership.business;
  const today = businessDateKey(new Date(), getBusinessTimeZone(business));
  const thisMonth = monthOf(today);
  const month = isMonthKey(searchParams.m) && searchParams.m <= thisMonth ? searchParams.m : thisMonth;

  const insight = await getBusinessInsight(business).catch(() => null);
  const report = await loadMonthlyReport(business, month, month === thisMonth || month === addMonths(thisMonth, -1) ? insight : null).catch(() => null);

  return (
    <>
      <TopBar title="Monthly report" subtitle={business.name} />
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 p-4 sm:p-8 print:max-w-none print:p-0">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <Link href={`/reports/month?m=${addMonths(month, -1)}`} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium">
            <ChevronLeft className="h-4 w-4" /> Earlier
          </Link>
          <p className="text-center font-semibold">{report?.label ?? month}</p>
          {month < thisMonth ? (
            <Link href={`/reports/month?m=${addMonths(month, 1)}`} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium">
              Later <ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <span className="w-20" />
          )}
        </div>

        {!report ? (
          <Card>
            <CardContent className="p-5 text-sm text-danger-600">Couldn&apos;t load this month. Please try again.</CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  {business.name}: {report.label}
                  {!report.finished && <span className="ml-2 text-xs font-normal text-muted-foreground">(so far)</span>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <ul className="list-disc space-y-1 pl-5">
                  {report.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="Sales" value={formatINR(report.sales.value)}>
                <Delta c={report.sales} money />
              </Stat>
              <Stat label="Bills" value={String(report.bills.value)}>
                <Delta c={report.bills} />
              </Stat>
              <Stat label="Customers" value={String(report.customers.value)}>
                <Delta c={report.customers} />
              </Stat>
              <Stat label={report.newIncludesOld ? "First bills on Accelio" : "New customers"} value={String(report.newCustomers.value)}>
                {report.newIncludesOld ? <span className="text-xs text-muted-foreground">mostly your old customers</span> : <Delta c={report.newCustomers} />}
              </Stat>
              <Stat label="Average bill" value={formatINR(report.averageBill.value)}>
                <Delta c={report.averageBill} money />
              </Stat>
              <Stat label="Brought back by reminders" value={report.recovered.amount != null ? formatINR(report.recovered.amount) : "—"}>
                <span className="text-xs text-muted-foreground">
                  {report.recovered.amount == null
                    ? "Not measured yet"
                    : report.recovered.confidence === "low"
                      ? "Estimated, few customers so far"
                      : "Estimated, vs customers not reminded"}
                </span>
              </Stat>
            </div>

            {report.target && (
              <Card>
                <CardContent className="p-4 text-sm">
                  Target {formatINR(report.target.amount)}: reached <strong>{report.target.reachedPct}%</strong>.
                </CardContent>
              </Card>
            )}

            {report.staff.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Staff</CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-left text-sm">
                    <tbody>
                      {report.staff.map((s) => (
                        <tr key={s.staff} className="border-t border-border first:border-0">
                          <td className="py-1.5">{s.staff}</td>
                          <td className="py-1.5 text-right tabular-nums text-muted-foreground">{s.bills} bills</td>
                          <td className="py-1.5 text-right tabular-nums">{formatINR(s.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {report.topServices.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Top services</CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-left text-sm">
                    <tbody>
                      {report.topServices.map((s) => (
                        <tr key={s.service} className="border-t border-border first:border-0">
                          <td className="py-1.5">{s.service}</td>
                          <td className="py-1.5 text-right tabular-nums text-muted-foreground">{s.count}×</td>
                          <td className="py-1.5 text-right tabular-nums">{formatINR(s.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            <p className="text-xs text-muted-foreground">
              Discounts {formatINR(report.discount)} · Fixed (cancelled) bills {report.fixedBills}. &quot;Brought back by reminders&quot; compares customers who were reminded with customers held back on purpose, so it&apos;s an estimate, not a receipt.
            </p>
            <div className="print:hidden">
              <PrintButton label="Print / save as PDF" />
            </div>
          </>
        )}
      </div>
    </>
  );
}
