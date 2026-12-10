import Link from "next/link";
import { ChevronLeft, ChevronRight, FileSpreadsheet } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { getBillingSnapshotForBusiness } from "@/lib/billing/subscription";
import { gstSetupProblem, listInvoices, monthBounds, planAllowsGst } from "@/lib/gst/queries";
import { addMonths, isMonthKey, monthLabel } from "@/lib/gst/report";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

/** GST invoices issued in a month, newest first. */
export default async function InvoicesPage(props: { searchParams: Promise<{ month?: string }> }) {
  const searchParams = await props.searchParams;
  await guardPage("/invoices");
  const membership = isSupabaseConfigured ? await getCurrentMembership() : null;
  if (!membership) {
    return (
      <>
        <TopBar title="Invoices" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">Finish setting up your business first.</p>
      </>
    );
  }
  const { business, role } = membership;
  const isOwner = role === "owner";
  const timeZone = getBusinessTimeZone(business);
  const thisMonth = businessDateKey(new Date(), timeZone).slice(0, 7);
  const month = isMonthKey(searchParams.month) && searchParams.month <= thisMonth ? searchParams.month : thisMonth;
  const { from, to } = monthBounds(month, timeZone);
  const [snapshot, invoices] = await Promise.all([getBillingSnapshotForBusiness(business.id).catch(() => null), listInvoices(business.id, from, to)]);
  const allowed = planAllowsGst(snapshot);
  const problem = gstSetupProblem(business);
  const issued = invoices.filter((i) => i.status === "issued");
  const total = issued.reduce((a, i) => a + Number(i.grand_total), 0);
  const tax = issued.reduce((a, i) => a + Number(i.cgst_total) + Number(i.sgst_total) + Number(i.igst_total), 0);

  return (
    <>
      <TopBar title="Invoices" />
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 p-4 sm:p-8">
        {!allowed ? (
          <Card className="space-y-2 p-4">
            <p className="font-semibold">GST invoices are on the paid plans</p>
            <p className="text-sm text-muted-foreground">Starter and Growth (and the free month) print a proper GST invoice for every bill, number them in order, and give your CA a monthly report.</p>
            {isOwner && (
              <Link href="/billing" className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white">
                See plans
              </Link>
            )}
          </Card>
        ) : problem ? (
          <Card className="space-y-2 p-4">
            <p className="font-semibold">Set up GST to start</p>
            <p className="text-sm text-muted-foreground">{problem}</p>
            {isOwner ? (
              <Link href="/settings#gst" className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white">
                Open GST settings
              </Link>
            ) : (
              <p className="text-sm">Ask the owner to fill in GST details in Settings.</p>
            )}
          </Card>
        ) : null}

        <div className="flex items-center justify-between">
          <Link aria-label="Previous month" href={`/invoices?month=${addMonths(month, -1)}`} className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-white">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <p className="font-medium">{monthLabel(month)}</p>
          {month < thisMonth ? (
            <Link aria-label="Next month" href={`/invoices?month=${addMonths(month, 1)}`} className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-white">
              <ChevronRight className="h-5 w-5" />
            </Link>
          ) : (
            <span className="h-11 w-11" />
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <Card className="p-3">
            <p className="text-xs text-muted-foreground">Invoices</p>
            <p className="text-lg font-semibold">{issued.length}</p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-muted-foreground">Sales</p>
            <p className="text-lg font-semibold">{formatINR(Math.round(total))}</p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-muted-foreground">GST</p>
            <p className="text-lg font-semibold">{formatINR(Math.round(tax))}</p>
          </Card>
        </div>

        {isOwner && invoices.length > 0 && (
          <Link href={`/reports/gst?month=${month}`} className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 text-sm font-semibold">
            <FileSpreadsheet className="h-5 w-5 text-brand-600" /> GST report for your CA
          </Link>
        )}

        {invoices.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No invoices this month. Each bill saved at the counter gets one automatically once GST is set up.</p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
            {invoices.map((i) => (
              <li key={i.id}>
                <Link href={`/invoices/${i.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {i.number}
                      {i.status === "cancelled" && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700">Cancelled</span>}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {new Date(i.issued_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone })} · {i.customer_name || "Walk-in"}
                      {i.customer_gstin ? " · B2B" : ""}
                    </p>
                  </div>
                  <p className={`shrink-0 font-semibold ${i.status === "cancelled" ? "text-muted-foreground line-through" : ""}`}>{formatINR(Number(i.grand_total))}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
