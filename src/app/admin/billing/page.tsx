import { Panel, Pill, SalonLink, Table, rupees, td, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { loadBillingPage } from "@/lib/admin/queries";
import { computeEffectiveStatus } from "@/lib/billing/subscription";
import type { SubscriptionRow } from "@/types/database";

export default async function AdminBilling() {
  await requireAdmin();
  const d = await loadBillingPage();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Plans &amp; payments</h1>
        <p className="text-sm text-muted-foreground">Salons on Starter or Growth, Razorpay events and WhatsApp top-ups. {d.unprocessed} Razorpay events are waiting to be processed.</p>
      </div>
      <Panel title={`Paid and given plans (${d.subscriptions.length})`}>
        <Table head={["Salon", "Plan", "Status now", "How", "Period ends", "Cancels"]} empty={!d.subscriptions.length}>
          {d.subscriptions.map((s) => {
            const now = computeEffectiveStatus(s as unknown as SubscriptionRow);
            return (
              <tr key={s.business_id}>
                <td className={td}><SalonLink id={s.business_id} name={s.businesses?.name} /></td>
                <td className={td}><Pill tone="brand">{s.plan_id}</Pill></td>
                <td className={td}><Pill tone={now === "active" ? "good" : now === "past_due" ? "warn" : now === "trial" ? "brand" : "bad"}>{now === "trial" ? "free month" : now}</Pill></td>
                <td className={td}>{s.provider_subscription_id ? "Razorpay" : s.status === "trial" ? "free month" : "given by admin"}</td>
                <td className={td}>{when(s.current_period_end ?? s.trial_ends_at, false)}</td>
                <td className={td}>{s.cancel_at_period_end ? "yes" : ""}</td>
              </tr>
            );
          })}
        </Table>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Razorpay events (latest 50)">
          <Table head={["When", "Salon", "Event", "Processed"]} empty={!d.events.length}>
            {d.events.map((e) => (
              <tr key={e.id}>
                <td className={td}>{when(e.created_at)}</td>
                <td className={td}><SalonLink id={e.business_id} name={e.businesses?.name} /></td>
                <td className={td}>{e.event_type}</td>
                <td className={td}>{e.processed_at ? "yes" : <Pill tone="warn">no</Pill>}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Top-ups and free messages (latest 50)">
          <Table head={["When", "Salon", "Messages", "Amount", "Status"]} empty={!d.topups.length}>
            {d.topups.map((t) => (
              <tr key={t.id}>
                <td className={td}>{when(t.created_at)}</td>
                <td className={td}><SalonLink id={t.business_id} name={t.businesses?.name} /></td>
                <td className={td}>{t.messages}{t.pack_id === "admin_credit" ? " (given)" : ""}</td>
                <td className={td}>{rupees(t.amount_paise / 100)}</td>
                <td className={td}><Pill tone={t.status === "paid" ? "good" : t.status === "failed" ? "bad" : "muted"}>{t.status}</Pill></td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
    </div>
  );
}
