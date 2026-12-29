import Link from "next/link";
import { Panel, SalonLink, Table, td, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { AUDIT_PAGE_SIZE, loadAudit } from "@/lib/admin/queries";

const FILTERS = [
  ["", "All"],
  ["salon", "Salons"],
  ["user", "Users"],
  ["platform", "Platform"],
  ["admins", "Admins"],
];

export default async function AdminAudit(props: { searchParams: Promise<{ page?: string; action?: string }> }) {
  const sp = await props.searchParams;
  await requireAdmin();
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = await loadAudit(page, sp.action);
  const q = (over: Record<string, string | number>) => `/admin/audit?${new URLSearchParams(Object.entries({ ...sp, ...over }).filter(([, v]) => v !== "" && v !== undefined) as [string, string][]).toString()}`;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="text-sm text-muted-foreground">Every change made from this panel: who, what, when. It can&apos;t be edited.</p>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        {FILTERS.map(([v, l]) => (
          <Link key={v} prefetch={false} href={q({ action: v, page: 1 })} className={`rounded-full border px-3 py-1 ${String(sp.action ?? "") === v ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white"}`}>
            {l}
          </Link>
        ))}
      </div>
      <Panel title={`Page ${page}`}>
        <Table head={["When", "Admin", "Action", "Salon", "Details"]} empty={!rows.length}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={td}>{when(r.created_at)}</td>
              <td className={`${td} break-all`}>{r.admin_email}</td>
              <td className={td}>{r.action}</td>
              <td className={td}>{r.business_id ? <SalonLink id={r.business_id} name={null} /> : (r.target ?? "—")}</td>
              <td className={`${td} max-w-md text-xs text-muted-foreground`}>{Object.keys(r.details ?? {}).length ? JSON.stringify(r.details).slice(0, 300) : ""}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <div className="flex justify-center gap-4 text-sm">
        {page > 1 && <Link prefetch={false} href={q({ page: page - 1 })} className="font-semibold text-brand-700">← Newer</Link>}
        {rows.length === AUDIT_PAGE_SIZE && <Link prefetch={false} href={q({ page: page + 1 })} className="font-semibold text-brand-700">Older →</Link>}
      </div>
    </div>
  );
}
