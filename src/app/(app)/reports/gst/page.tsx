import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { listCreditNotes, listInvoices, monthBounds } from "@/lib/gst/queries";
import { addMonths, buildGstReport, isMonthKey, monthLabel } from "@/lib/gst/report";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Monthly GST summary for the CA (owner only). */
export default async function GstReportPage(props: { searchParams: Promise<{ month?: string }> }) {
  const searchParams = await props.searchParams;
  await guardPage("/reports/gst");
  const membership = isSupabaseConfigured ? await getCurrentMembership() : null;
  if (!membership || membership.role !== "owner") {
    return (
      <>
        <TopBar title="GST report" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">Only the business owner can see the GST report.</p>
      </>
    );
  }
  const { business } = membership;
  const timeZone = getBusinessTimeZone(business);
  const thisMonth = businessDateKey(new Date(), timeZone).slice(0, 7);
  const month = isMonthKey(searchParams.month) && searchParams.month <= thisMonth ? searchParams.month : thisMonth;
  const { from, to } = monthBounds(month, timeZone);
  const [invoices, creditNotes] = await Promise.all([listInvoices(business.id, from, to), listCreditNotes(business.id, from, to)]);
  const report = buildGstReport(invoices, creditNotes);
  const hasIgst = report.totals.igst > 0;

  return (
    <>
      <TopBar title="GST report" subtitle="For your CA. Check with them before filing." />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-8">
        <div className="flex items-center justify-between">
          <Link aria-label="Previous month" href={`/reports/gst?month=${addMonths(month, -1)}`} className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-white">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <p className="font-medium">{monthLabel(month)}</p>
          {month < thisMonth ? (
            <Link aria-label="Next month" href={`/reports/gst?month=${addMonths(month, 1)}`} className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-white">
              <ChevronRight className="h-5 w-5" />
            </Link>
          ) : (
            <span className="h-11 w-11" />
          )}
        </div>

        <a href={`/api/reports/gst?month=${month}`} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white">
          <Download className="h-5 w-5" /> Download for your CA (Excel / CSV)
        </a>

        <div className="grid grid-cols-3 gap-2 text-center">
          <Card className="p-3">
            <p className="text-xs text-muted-foreground">Tax invoices</p>
            <p className="text-lg font-semibold">{report.invoices}</p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-muted-foreground">Bills of supply</p>
            <p className="text-lg font-semibold">{report.billsOfSupply}</p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-muted-foreground">Cancelled</p>
            <p className="text-lg font-semibold">{report.cancelled}</p>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Totals</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[22rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1" />
                  <th className="py-1 text-right">Taxable</th>
                  <th className="py-1 text-right">CGST</th>
                  <th className="py-1 text-right">SGST</th>
                  {hasIgst && <th className="py-1 text-right">IGST</th>}
                  <th className="py-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Invoices issued", report.totals],
                  ["After credit notes", report.net],
                ].map(([label, t]) => {
                  const v = t as typeof report.totals;
                  return (
                    <tr key={label as string} className="border-t border-border">
                      <td className="py-1.5">{label as string}</td>
                      <td className="py-1.5 text-right">{inr(v.taxable)}</td>
                      <td className="py-1.5 text-right">{inr(v.cgst)}</td>
                      <td className="py-1.5 text-right">{inr(v.sgst)}</td>
                      {hasIgst && <td className="py-1.5 text-right">{inr(v.igst)}</td>}
                      <td className="py-1.5 text-right font-medium">{inr(v.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">By GST rate</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {report.byRate.length === 0 ? (
              <p className="text-sm text-muted-foreground">No invoices this month.</p>
            ) : (
              <table className="w-full min-w-[22rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1">Rate</th>
                    <th className="py-1 text-right">Taxable</th>
                    <th className="py-1 text-right">Tax</th>
                    <th className="py-1 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {report.byRate.map((r) => (
                    <tr key={r.rate} className="border-t border-border">
                      <td className="py-1.5">{r.rate}%</td>
                      <td className="py-1.5 text-right">{inr(r.taxable)}</td>
                      <td className="py-1.5 text-right">{inr(Math.round((r.cgst + r.sgst + r.igst) * 100) / 100)}</td>
                      <td className="py-1.5 text-right">{inr(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">By service code (SAC)</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {report.bySac.length === 0 ? (
              <p className="text-sm text-muted-foreground">No invoices this month.</p>
            ) : (
              <table className="w-full min-w-[22rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1">SAC</th>
                    <th className="py-1 text-right">Qty</th>
                    <th className="py-1 text-right">Taxable</th>
                    <th className="py-1 text-right">Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {report.bySac.map((s) => (
                    <tr key={s.sac} className="border-t border-border">
                      <td className="py-1.5">{s.sac}</td>
                      <td className="py-1.5 text-right">{s.quantity}</td>
                      <td className="py-1.5 text-right">{inr(s.taxable)}</td>
                      <td className="py-1.5 text-right">{inr(s.tax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {report.b2b.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Business customers (B2B)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {report.b2b.map((i) => (
                <p key={i.number} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {i.number} · {i.customer_name || "—"} · {i.customer_gstin}
                  </span>
                  <span className="shrink-0">{inr(Number(i.grand_total))}</span>
                </p>
              ))}
            </CardContent>
          </Card>
        )}

        {report.creditNotes.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Credit notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {report.creditNotes.map((c) => (
                <p key={c.number} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {c.number} against {c.invoice_number} · {c.reason}
                  </span>
                  <span className="shrink-0">−{inr(Number(c.grand_total))}</span>
                </p>
              ))}
            </CardContent>
          </Card>
        )}
        <p className="text-xs text-muted-foreground">Amounts are as issued by Accelio. Your CA files GSTR-1/GSTR-3B (or CMP-08 for composition); this report is a helper, not a filing.</p>
      </div>
    </>
  );
}
