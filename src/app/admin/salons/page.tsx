import Link from "next/link";
import { MigrationNotice, Pill, Table, ago, rupees, td } from "@/components/admin/bits";
import { inputClass } from "@/components/admin/action-form";
import { SALON_PAGE_SIZE, loadSalonList } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/admin/auth";

const STATES = [
  ["", "All"],
  ["active", "Billed this week"],
  ["idle", "No bill in 14 days"],
  ["free_month", "On free month"],
  ["past_due", "Payment overdue"],
  ["whatsapp_error", "WhatsApp error"],
  ["suspended", "Suspended"],
  ["demo", "Demo"],
];

export default async function AdminSalons(props: { searchParams: Promise<{ q?: string; plan?: string; state?: string; sort?: string; page?: string }> }) {
  const sp = await props.searchParams;
  await requireAdmin();
  const page = Math.max(1, Number(sp.page) || 1);
  const res = await loadSalonList({ search: sp.q, plan: sp.plan, state: sp.state, sort: sp.sort, page });
  if ("error" in res) return <MigrationNotice error={res.error} />;
  const pages = Math.max(1, Math.ceil(res.total / SALON_PAGE_SIZE));
  const link = (over: Record<string, string | number>) => {
    const q = new URLSearchParams(Object.entries({ ...sp, ...over }).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
    return `/admin/salons?${q.toString()}`;
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Salons</h1>
          <p className="text-sm text-muted-foreground">{res.total.toLocaleString("en-IN")} found</p>
        </div>
        <a href={`/api/admin/salons-csv?${new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString()}`} className="text-sm font-semibold text-brand-700 hover:underline">
          Download as spreadsheet (CSV)
        </a>
      </div>
      <form className="grid gap-2 rounded-2xl border border-border bg-white p-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Salon, owner email, phone, city or ID" className={inputClass} />
        <select name="plan" defaultValue={sp.plan ?? ""} className={inputClass}>
          <option value="">Any plan</option>
          <option value="free">Free</option>
          <option value="starter">Starter</option>
          <option value="growth">Growth</option>
        </select>
        <select name="state" defaultValue={sp.state ?? ""} className={inputClass}>
          {STATES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={sp.sort ?? "newest"} className={inputClass}>
          <option value="newest">Newest first</option>
          <option value="sales">Most sales (30 days)</option>
          <option value="bills">Most bills (30 days)</option>
          <option value="last_bill">Last billed</option>
          <option value="name">Name</option>
        </select>
        <button className="min-h-10 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white">Search</button>
      </form>
      <div className="rounded-2xl border border-border bg-white p-2 shadow-soft">
        <Table head={["Salon", "Owner", "Plan", "Customers", "Bills 30d", "Sales 30d", "Last bill", "WhatsApp", "Joined"]} empty={res.rows.length === 0}>
          {res.rows.map((r) => (
            <tr key={r.business_id} className="hover:bg-muted/40">
              <td className={td}>
                <Link prefetch={false} href={`/admin/salons/${r.business_id}`} className="font-semibold text-brand-700 hover:underline">
                  {r.name}
                </Link>
                <div className="mt-0.5 flex flex-wrap gap-1 text-xs text-muted-foreground">
                  {r.salon_type ?? "—"}
                  {r.city ? ` · ${r.city}` : ""}
                  {r.suspended_at && <Pill tone="bad">Suspended</Pill>}
                  {r.is_demo && <Pill>Demo</Pill>}
                </div>
              </td>
              <td className={td}>
                <span className="break-all">{r.owner_email ?? "—"}</span>
                <div className="text-xs text-muted-foreground">{r.members} login{r.members === 1 ? "" : "s"}</div>
              </td>
              <td className={td}>
                <Pill tone={r.plan_id === "free" ? "muted" : "brand"}>{r.plan_id}</Pill>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {r.sub_status === "trial" ? "free month" : r.sub_status}
                  {r.plan_id !== "free" && !r.has_razorpay && r.sub_status === "active" ? " · given" : ""}
                </div>
              </td>
              <td className={`${td} tabular-nums`}>{Number(r.customers).toLocaleString("en-IN")}</td>
              <td className={`${td} tabular-nums`}>{Number(r.bills_30d).toLocaleString("en-IN")}</td>
              <td className={`${td} tabular-nums`}>{rupees(r.sales_30d)}</td>
              <td className={td}>{ago(r.last_bill_at)}</td>
              <td className={td}>
                <Pill tone={r.whatsapp_status === "connected" ? "good" : r.whatsapp_status === "error" ? "bad" : "muted"}>{r.whatsapp_status.replace("_", " ")}</Pill>
                <div className="text-xs text-muted-foreground">{Number(r.messages_30d)} sent 30d</div>
              </td>
              <td className={td}>{ago(r.created_at)}</td>
            </tr>
          ))}
        </Table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link({ page: page - 1 })} className="font-semibold text-brand-700">
              ← Previous
            </Link>
          )}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link({ page: page + 1 })} className="font-semibold text-brand-700">
              Next →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
