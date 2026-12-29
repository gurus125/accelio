import { Panel, Pill, SalonLink, Stat, Table, td, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { loadSystemPage } from "@/lib/admin/queries";

export default async function AdminSystem() {
  await requireAdmin();
  const d = await loadSystemPage();
  const failedNotes = d.notifications.filter((n) => n.status === "failed");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">System health</h1>
        <p className="text-sm text-muted-foreground">Is the scheduler running, is the nightly analysis done, is everything configured.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Automation runs (48 hours)" value={d.runs48h} sub={`${d.failedRuns.length} failed`} tone={d.failedRuns.length ? "warn" : undefined} />
        <Stat label="Salons analysed today" value={`${d.snapshotsToday} of ${d.salons}`} sub="stored analysis for today (refreshed by bills and the nightly run)" />
        <Stat label="Owner updates failed (latest 60)" value={failedNotes.length} tone={failedNotes.length ? "warn" : undefined} />
      </div>
      <Panel title="Configuration (set or not, values never shown)">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {d.config.map((c) => (
            <li key={c.name} className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
              {c.name} <Pill tone={c.ok ? "good" : c.name.includes("optional") ? "muted" : "bad"}>{c.ok ? "set" : "missing"}</Pill>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Failed automation runs (48 hours)">
          <Table head={["When", "Salon", "Reason"]} empty={!d.failedRuns.length}>
            {d.failedRuns.map((r) => (
              <tr key={r.id}>
                <td className={td}>{when(r.created_at)}</td>
                <td className={td}><SalonLink id={r.business_id} name={r.businesses?.name} /></td>
                <td className={`${td} text-xs`}>{r.reason ?? "—"}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Owner's WhatsApp updates (latest 60)">
          <Table head={["Day", "Salon", "Kind", "Status"]} empty={!d.notifications.length}>
            {d.notifications.map((n, i) => (
              <tr key={i}>
                <td className={td}>{n.local_date}</td>
                <td className={td}><SalonLink id={n.business_id} name={n.businesses?.name} /></td>
                <td className={td}>{n.kind.replace("_", " ")}</td>
                <td className={td}><Pill tone={n.status === "sent" ? "good" : n.status === "failed" ? "bad" : "muted"}>{n.status}</Pill></td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
    </div>
  );
}
