import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { listCustomers, listEventsForBusiness } from "@/lib/customers/queries";
import { computeCustomerStats } from "@/lib/customers/mappers";
import { groupEventsByCustomer } from "@/lib/opportunities/calculate";
import { toCsv } from "@/lib/import/csv-export";

export const dynamic = "force-dynamic";

/**
 * Owner-only CSV export of the salon's customers ("your data belongs to
 * you"). RLS scopes every read to the owner's own business; formula
 * characters are neutralized by toCsv.
 */
export async function GET() {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "Not configured." }, { status: 503 });
  const membership = await getCurrentMembership();
  if (!membership) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (membership.role !== "owner") return NextResponse.json({ error: "Only the owner can export customers." }, { status: 403 });

  const [customers, events] = await Promise.all([listCustomers(membership.business.id), listEventsForBusiness(membership.business.id)]);
  const byCustomer = groupEventsByCustomer(events);
  const rows = customers.map((c) => {
    const stats = computeCustomerStats(byCustomer.get(c.id) ?? []);
    return [
      c.name,
      c.phone,
      c.gender ?? "",
      c.whatsapp_consent ? "yes" : "no",
      c.opted_out_at ? c.opted_out_at.slice(0, 10) : "",
      stats.visitCount,
      Math.round(stats.totalSpent),
      stats.lastVisitAt ? stats.lastVisitAt.slice(0, 10) : "",
      c.notes ?? "",
    ];
  });
  const csv = toCsv(
    ["Name", "Phone", "Gender", "WhatsApp consent", "Opted out on", "Visits", "Total spent", "Last visit", "Notes"],
    rows
  );
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="accelio-customers-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
