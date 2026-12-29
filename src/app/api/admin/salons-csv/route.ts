import { NextResponse, type NextRequest } from "next/server";
import { getPlatformAdmin } from "@/lib/admin/auth";
import { loadSalonList } from "@/lib/admin/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminAction } from "@/lib/admin/audit";

/** The salon list as a spreadsheet, same filters as the page, up to 5,000 rows. Admins only. */
export async function GET(req: NextRequest) {
  const admin = await getPlatformAdmin();
  if (!admin) return new NextResponse("Not found", { status: 404 });
  const p = req.nextUrl.searchParams;
  const rows = [];
  for (let page = 1; page <= 100; page++) {
    const res = await loadSalonList({ search: p.get("q") ?? undefined, plan: p.get("plan") ?? undefined, state: p.get("state") ?? undefined, sort: p.get("sort") ?? undefined, page });
    if ("error" in res) return new NextResponse(res.error, { status: 500 });
    rows.push(...res.rows);
    if (rows.length >= res.total || res.rows.length === 0) break;
  }
  // A cell that starts with = + - @ is turned into text, so a spreadsheet never runs it as a formula.
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["salon_id", "name", "type", "city", "phone", "owner_email", "plan", "status", "paid_through_razorpay", "customers", "bills_30d", "sales_30d", "last_bill_at", "whatsapp", "messages_30d", "logins", "suspended", "demo", "joined"];
  const lines = [head.join(",")].concat(
    rows.map((r) =>
      [r.business_id, r.name, r.salon_type, r.city, r.phone, r.owner_email, r.plan_id, r.sub_status, r.has_razorpay, r.customers, r.bills_30d, r.sales_30d, r.last_bill_at, r.whatsapp_status, r.messages_30d, r.members, r.suspended_at ? "yes" : "", r.is_demo ? "yes" : "", r.created_at]
        .map(cell)
        .join(",")
    )
  );
  await logAdminAction(createAdminClient(), admin, "salons.export", { details: { rows: rows.length } });
  return new NextResponse(lines.join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="accelio-salons-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
