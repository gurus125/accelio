import Link from "next/link";
import { MigrationNotice, MiniBars, Panel, Stat, rupees } from "@/components/admin/bits";
import { loadOverview } from "@/lib/admin/queries";
import { requireAdmin } from "@/lib/admin/auth";

export default async function AdminOverview() {
  // Next.js renders a page alongside its layout: the page checks for itself before reading anything.
  await requireAdmin();
  const o = await loadOverview();
  if ("error" in o) return <MigrationNotice error={o.error} />;
  const paise = (p: number) => rupees(p / 100);
  const failRate = o.messages_sent_30d + o.messages_failed_30d > 0 ? Math.round((o.messages_failed_30d / (o.messages_sent_30d + o.messages_failed_30d)) * 100) : 0;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-sm text-muted-foreground">All salons on Accelio. Demo salons are left out of the counts.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Salons" value={o.salons} sub={`${o.new_salons_7d} new this week · ${o.new_salons_30d} in 30 days`} />
        <Stat label="Billing this week" value={o.active_salons_7d} sub={`${o.active_salons_30d} billed in 30 days`} tone="good" />
        <Stat label="Bills today" value={o.bills_today} sub={`${o.bills_30d.toLocaleString("en-IN")} in 30 days`} />
        <Stat label="Billed through Accelio (30 days)" value={rupees(o.sales_30d)} sub="salons' sales, not our revenue" />
        <Stat label="Monthly revenue (MRR)" value={paise(o.mrr_paise)} sub={`${o.paid_active} paying through Razorpay`} tone="good" />
        <Stat label="Top-ups (30 days)" value={paise(o.topups_paise_30d)} />
        <Stat label="Free month running" value={o.free_month_active} sub={`${o.comp_active} on a plan given by an admin`} />
        <Stat label="Payment overdue" value={o.past_due} tone={o.past_due ? "warn" : undefined} />
        <Stat label="WhatsApp sent (30 days)" value={o.messages_sent_30d.toLocaleString("en-IN")} sub={`${o.messages_failed_30d} failed (${failRate}%)`} tone={failRate > 5 ? "bad" : undefined} />
        <Stat label="WhatsApp connected" value={o.whatsapp_connected} sub={`${o.whatsapp_error} with an error`} tone={o.whatsapp_error ? "warn" : undefined} />
        <Stat label="Customers on Accelio" value={o.customers.toLocaleString("en-IN")} sub={`${o.opted_out.toLocaleString("en-IN")} replied STOP`} />
        <Stat label="Logins" value={o.users} sub={`${o.suspended} salons suspended · ${o.demo_salons} demo`} />
      </div>

      {o.billing_events_unprocessed > 0 && (
        <p className="rounded-xl border border-warning-600/30 bg-warning-50 px-4 py-3 text-sm text-warning-600">
          {o.billing_events_unprocessed} Razorpay events are not processed after 15 minutes. <Link href="/admin/billing" className="font-semibold underline">See payments</Link>
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="New salons per day (30 days)">
          <MiniBars points={o.signups_by_day} value={(p: { n: number }) => p.n} />
        </Panel>
        <Panel title="Bills per day across all salons (30 days)">
          <MiniBars points={o.bills_by_day} value={(p: { n: number }) => p.n} />
        </Panel>
      </div>

      <Panel title="Salons by plan (active, free month and overdue)">
        <div className="flex flex-wrap gap-6 text-sm">
          {["free", "starter", "growth"].map((p) => (
            <div key={p}>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{p}</p>
              <p className="text-xl font-semibold">{o.plans[p] ?? 0}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
