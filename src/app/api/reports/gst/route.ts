import { NextResponse } from "next/server";
import { getCurrentMembership } from "@/lib/business/queries";
import { listCreditNotes, listInvoices, monthBounds } from "@/lib/gst/queries";
import { buildGstReport, gstReportCsv, isMonthKey } from "@/lib/gst/report";
import { getBusinessTimeZone } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** CSV of the month's GST report, for the owner to send their CA. */
export async function GET(request: Request) {
  const month = new URL(request.url).searchParams.get("month");
  if (!isMonthKey(month)) return NextResponse.json({ error: "Pass ?month=YYYY-MM." }, { status: 400 });
  const membership = await getCurrentMembership();
  if (!membership || membership.role !== "owner") return NextResponse.json({ error: "Only the business owner can download this." }, { status: 403 });
  const { from, to } = monthBounds(month, getBusinessTimeZone(membership.business));
  const [invoices, creditNotes] = await Promise.all([listInvoices(membership.business.id, from, to), listCreditNotes(membership.business.id, from, to)]);
  const csv = gstReportCsv(buildGstReport(invoices, creditNotes), month, [...invoices].reverse());
  // BOM so Excel opens the ₹ and Indian names correctly.
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gst-report-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
