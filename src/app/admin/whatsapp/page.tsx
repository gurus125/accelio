import Link from "next/link";
import { Panel, Pill, SalonLink, Table, td, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { loadWhatsAppPage } from "@/lib/admin/queries";

export default async function AdminWhatsApp() {
  await requireAdmin();
  const d = await loadWhatsAppPage();
  const paused = d.paused?.value?.paused === true;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp</h1>
        <p className="text-sm text-muted-foreground">Connected numbers, message templates and failed sends across all salons.</p>
      </div>
      {paused && (
        <p className="rounded-xl border border-danger-600/30 bg-danger-50 px-4 py-3 text-sm text-danger-600">
          All WhatsApp sending is paused ({d.paused?.value?.reason || "no reason given"}) by {d.paused?.updated_by} on {when(d.paused?.updated_at)}. <Link href="/admin/settings" className="font-semibold underline">Platform settings</Link>
        </p>
      )}
      <Panel title="Message templates across all salons">
        <div className="flex flex-wrap gap-4 text-sm">
          {Object.entries(d.templateCounts).map(([k, v]) => (
            <span key={k}>
              <strong>{v}</strong> {k.toLowerCase()}
            </span>
          ))}
          {!Object.keys(d.templateCounts).length && <span className="text-muted-foreground">No templates yet.</span>}
        </div>
      </Panel>
      <Panel title={`Connected numbers (${d.connections.length})`}>
        <Table head={["Salon", "Number", "Phone number ID", "Status", "Updated"]} empty={!d.connections.length}>
          {d.connections.map((c) => (
            <tr key={c.business_id}>
              <td className={td}>
                <SalonLink id={c.business_id} name={c.businesses?.name} /> {c.businesses?.suspended_at && <Pill tone="bad">Suspended</Pill>}
              </td>
              <td className={td}>{c.display_phone_number ?? "—"}</td>
              <td className={`${td} text-xs`}>{c.phone_number_id ?? "—"}</td>
              <td className={td}><Pill tone={c.connection_status === "connected" ? "good" : "bad"}>{c.connection_status}</Pill></td>
              <td className={td}>{when(c.updated_at)}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Failed messages, last 7 days (latest 100)">
        <Table head={["When", "Salon", "Template", "Error"]} empty={!d.failed.length}>
          {d.failed.map((m) => (
            <tr key={m.id}>
              <td className={td}>{when(m.created_at)}</td>
              <td className={td}><SalonLink id={m.business_id} name={m.businesses?.name} /></td>
              <td className={td}>{m.template_name ?? "free text"}</td>
              <td className={`${td} text-xs`}>{m.error_message ?? "—"}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
