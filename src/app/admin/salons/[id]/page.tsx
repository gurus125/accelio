import { notFound } from "next/navigation";
import { ActionForm, inputClass } from "@/components/admin/action-form";
import { MiniBars, Panel, Pill, Stat, Table, ago, rupees, td, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { can, MAX_COMP_DAYS, MAX_CREDIT_MESSAGES, MAX_FREE_MONTH_EXTENSION_DAYS } from "@/lib/admin/roles";
import { loadSalonDetail } from "@/lib/admin/queries";
import {
  addSalonNote,
  extendFreeMonth,
  grantMessageCredit,
  refreshSalonInsights,
  setSalonAutomationsPaused,
  setSalonPlan,
  setSalonSuspended,
} from "@/lib/admin/actions";

const n = (v: unknown) => Number(v ?? 0).toLocaleString("en-IN");

export default async function AdminSalon(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = await requireAdmin();
  const d = await loadSalonDetail(id);
  if (!d) notFound();
  const b = d.business;
  const s = d.stats;
  const sub = d.subscription;
  const canHelp = can(admin.role, "salon.plan");
  const hidden = <input type="hidden" name="businessId" value={b.id} />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{b.name}</h1>
          <p className="text-sm text-muted-foreground">
            {String(b.salon_type ?? "—")} · {String(b.city ?? "no city")} · {String(b.phone ?? "no phone")} · joined {when(b.created_at, false)} · ID {b.id}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={sub?.plan_id && sub.plan_id !== "free" ? "brand" : "muted"}>{sub?.plan_id ?? "no plan row"}</Pill>
            <Pill>{d.effectiveStatus === "trial" ? "free month" : (d.effectiveStatus ?? "—")}</Pill>
            {sub?.provider_subscription_id ? <Pill tone="good">Razorpay</Pill> : sub?.plan_id && sub.plan_id !== "free" ? <Pill tone="warn">given by admin</Pill> : null}
            {b.suspended_at && <Pill tone="bad">Suspended {ago(b.suspended_at)}</Pill>}
            {b.is_demo && <Pill>Demo salon</Pill>}
            {b.automations_paused_at ? <Pill tone="warn">Automations paused</Pill> : null}
          </div>
          {b.suspended_reason && <p className="mt-1 text-sm text-danger-600">Reason: {b.suspended_reason}</p>}
        </div>
        <div className="text-sm">
          <p>
            Owner: <strong className="break-all">{d.ownerEmail ?? "—"}</strong>
          </p>
          <p className="text-muted-foreground">{String(b.owner_name ?? "")}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Customers" value={n(s.customers)} sub={`${n(s.customers_consented)} said yes to WhatsApp · ${n(s.customers_opted_out)} STOP`} />
        <Stat label="Bills (30 days)" value={n(s.bills_30d)} sub={`${n(s.bills_total)} in all · ${n(s.voided_30d)} cancelled in 30 days`} />
        <Stat label="Sales (30 days)" value={rupees(s.sales_30d as number)} sub={`first bill ${when(s.first_bill_at as string, false)} · last ${ago(s.last_bill_at as string)}`} />
        <Stat label="WhatsApp (30 days)" value={n(s.messages_sent_30d)} sub={`${n(s.messages_failed_30d)} failed`} tone={Number(s.messages_failed_30d) > 10 ? "warn" : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Bills per day (30 days)" className="lg:col-span-2">
          <MiniBars points={s.bills_by_day ?? []} value={(p: { n: number }) => p.n} />
          <p className="mt-2 text-xs text-muted-foreground">
            {n(s.services)} services on the price list · {n(s.automations_active)} automations on · {n(s.campaigns_30d)} campaigns in 30 days · analysis last stored {String(s.last_snapshot_day ?? "never")}
          </p>
        </Panel>
        <Panel title="Plan">
          <dl className="space-y-1 text-sm">
            <Row k="Plan" v={sub?.plan_id ?? "—"} />
            <Row k="Status (stored / now)" v={`${sub?.status ?? "—"} / ${d.effectiveStatus ?? "—"}`} />
            <Row k="Period ends" v={when(sub?.current_period_end)} />
            <Row k="Free month ends" v={when(sub?.trial_ends_at)} />
            <Row k="Cancels at period end" v={sub?.cancel_at_period_end ? "yes" : "no"} />
            <Row k="Razorpay subscription" v={sub?.provider_subscription_id ?? "—"} />
          </dl>
        </Panel>
      </div>

      {canHelp && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Change plan">
            <ActionForm action={setSalonPlan} submitLabel="Set plan">
              {hidden}
              <select name="plan" className={inputClass} defaultValue="starter">
                <option value="free">Free</option>
                <option value="starter">Starter (given)</option>
                <option value="growth">Growth (given)</option>
              </select>
              <input name="days" type="number" min={1} max={MAX_COMP_DAYS} defaultValue={30} className={inputClass} aria-label="Days" />
              <input name="reason" required placeholder="Why (pilot, paid by bank transfer, goodwill…)" className={inputClass} />
              <p className="text-xs text-muted-foreground">Days apply to Starter and Growth. When they end the salon shows as expired: set it to Free here, or they subscribe.</p>
            </ActionForm>
          </Panel>
          <Panel title="Free WhatsApp messages">
            <ActionForm action={grantMessageCredit} submitLabel="Add messages">
              {hidden}
              <input name="messages" type="number" min={1} max={MAX_CREDIT_MESSAGES} defaultValue={200} className={inputClass} aria-label="Messages" />
              <input name="reason" required placeholder="Why" className={inputClass} />
              <p className="text-xs text-muted-foreground">Added to this billing month, like a top-up, at no charge.</p>
            </ActionForm>
          </Panel>
          <Panel title="Free month">
            {sub?.status === "trial" ? (
              <ActionForm action={extendFreeMonth} submitLabel="Extend">
                {hidden}
                <input name="days" type="number" min={1} max={MAX_FREE_MONTH_EXTENSION_DAYS} defaultValue={7} className={inputClass} aria-label="Days" />
                <input name="reason" required placeholder="Why" className={inputClass} />
              </ActionForm>
            ) : (
              <p className="text-sm text-muted-foreground">Not on the free month. To give time on a paid plan, use Change plan.</p>
            )}
          </Panel>
        </div>
      )}

      {canHelp && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title={b.suspended_at ? "Suspended" : "Suspend salon"}>
            {b.suspended_at ? (
              <ActionForm action={setSalonSuspended} submitLabel="Make active again" tone="plain">
                {hidden}
                <input type="hidden" name="suspend" value="0" />
              </ActionForm>
            ) : (
              <ActionForm action={setSalonSuspended} submitLabel="Suspend" tone="danger" confirm={`Suspend ${b.name}? Their app shows a notice instead of the counter and no WhatsApp is sent from their number.`}>
                {hidden}
                <input type="hidden" name="suspend" value="1" />
                <input name="reason" required placeholder="Reason (the salon sees it)" className={inputClass} />
              </ActionForm>
            )}
          </Panel>
          <Panel title="Automations">
            <ActionForm action={setSalonAutomationsPaused} submitLabel={b.automations_paused_at ? "Resume automations" : "Pause all automations"} tone="plain">
              {hidden}
              <input type="hidden" name="pause" value={b.automations_paused_at ? "0" : "1"} />
            </ActionForm>
          </Panel>
          <Panel title="Analysis">
            <ActionForm action={refreshSalonInsights} submitLabel="Work out again" tone="plain">
              {hidden}
              <p className="text-xs text-muted-foreground">Clears the stored analysis (kept forecasts stay). Use after fixing data by hand.</p>
            </ActionForm>
          </Panel>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Logins (${d.members.length})`}>
          <Table head={["Email", "Role", "Since"]} empty={!d.members.length}>
            {d.members.map((m) => (
              <tr key={m.user_id}>
                <td className={`${td} break-all`}>{m.email ?? m.user_id}</td>
                <td className={td}>{m.role}</td>
                <td className={td}>{when(m.created_at, false)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="WhatsApp">
          {d.whatsapp ? (
            <dl className="space-y-1 text-sm">
              <Row k="Status" v={d.whatsapp.connection_status} />
              <Row k="Number" v={d.whatsapp.display_phone_number ?? "—"} />
              <Row k="Phone number ID" v={d.whatsapp.phone_number_id ?? "—"} />
              <Row k="Updated" v={when(d.whatsapp.updated_at)} />
              <Row k="Templates" v={summary(d.templates.map((t) => t.status))} />
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Not connected.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Top-ups and free messages">
          <Table head={["When", "Kind", "Messages", "Paid", "Status"]} empty={!d.topups.length}>
            {d.topups.map((t) => (
              <tr key={t.id}>
                <td className={td}>{when(t.created_at)}</td>
                <td className={td}>{t.pack_id === "admin_credit" ? "given by admin" : t.pack_id}</td>
                <td className={td}>{t.messages}</td>
                <td className={td}>{rupees(t.amount_paise / 100)}</td>
                <td className={td}>{t.status}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Razorpay events">
          <Table head={["When", "Event", "Processed"]} empty={!d.billingEvents.length}>
            {d.billingEvents.map((e) => (
              <tr key={e.id}>
                <td className={td}>{when(e.created_at)}</td>
                <td className={td}>{e.event_type}</td>
                <td className={td}>{e.processed_at ? when(e.processed_at) : <Pill tone="warn">not yet</Pill>}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Failed WhatsApp messages (latest 15)">
          <Table head={["When", "Template", "Error"]} empty={!d.failedMessages.length}>
            {d.failedMessages.map((m) => (
              <tr key={m.id}>
                <td className={td}>{when(m.created_at)}</td>
                <td className={td}>{m.template_name ?? "free text"}</td>
                <td className={`${td} text-xs`}>{m.error_message ?? "—"}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Owner's WhatsApp updates (latest)">
          <Table head={["Day", "Kind", "Status", "Detail"]} empty={!d.ownerNotifications.length}>
            {d.ownerNotifications.map((o, i) => (
              <tr key={i}>
                <td className={td}>{o.local_date}</td>
                <td className={td}>{o.kind.replace("_", " ")}</td>
                <td className={td}>
                  <Pill tone={o.status === "sent" ? "good" : o.status === "failed" ? "bad" : "muted"}>{o.status}</Pill>
                </td>
                <td className={`${td} text-xs`}>{o.detail ?? ""}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Notes">
          {can(admin.role, "salon.note") && (
            <ActionForm action={addSalonNote} submitLabel="Add note" className="mb-3">
              {hidden}
              <textarea name="note" rows={3} maxLength={2000} required placeholder="Call notes, promises, issues…" className={`${inputClass} py-2`} />
            </ActionForm>
          )}
          <ul className="space-y-2 text-sm">
            {d.notes.map((note) => (
              <li key={note.id} className="rounded-xl bg-muted/50 p-3">
                <p className="whitespace-pre-wrap">{note.note}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {note.author_email} · {when(note.created_at)}
                </p>
              </li>
            ))}
            {!d.notes.length && <li className="text-muted-foreground">No notes yet.</li>}
          </ul>
        </Panel>
        <Panel title="Admin changes to this salon">
          <ul className="space-y-1.5 text-sm">
            {d.audit.map((a) => (
              <li key={a.id}>
                <span className="font-medium">{a.action}</span> by {a.admin_email} · <span className="text-muted-foreground">{when(a.created_at)}</span>
                {a.details && Object.keys(a.details).length > 0 && <span className="block text-xs text-muted-foreground">{JSON.stringify(a.details).slice(0, 200)}</span>}
              </li>
            ))}
            {!d.audit.length && <li className="text-muted-foreground">None.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-right font-medium break-all">{v}</dd>
    </div>
  );
}

function summary(list: string[]): string {
  if (!list.length) return "none";
  const c: Record<string, number> = {};
  for (const s of list) c[s] = (c[s] ?? 0) + 1;
  return Object.entries(c)
    .map(([k, v]) => `${v} ${k}`)
    .join(", ");
}
