import { ActionForm, inputClass } from "@/components/admin/action-form";
import { Panel, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { loadSettings } from "@/lib/admin/queries";
import { saveAnnouncement, setWhatsAppPaused } from "@/lib/admin/actions";

export default async function AdminSettings() {
  await requireAdmin("platform.announcement");
  const s = await loadSettings();
  const a = (s.announcement?.value ?? {}) as { active?: boolean; text?: string; tone?: string };
  const w = (s.whatsappPaused?.value ?? {}) as { paused?: boolean; reason?: string };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Platform settings</h1>
        <p className="text-sm text-muted-foreground">Switches that affect every salon. Owners only.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Announcement in every salon's app">
          <p className="mb-3 text-sm text-muted-foreground">
            A strip at the top of the app for all salons: planned downtime, a new feature, a WhatsApp delay. {a.active ? `Showing now (updated ${when(s.announcement?.updated_at)} by ${s.announcement?.updated_by}).` : "Not showing."}
          </p>
          <ActionForm action={saveAnnouncement} submitLabel="Save">
            <textarea name="text" rows={3} maxLength={280} defaultValue={a.text ?? ""} placeholder="e.g. WhatsApp messages may be late today; bills are not affected." className={`${inputClass} py-2`} />
            <div className="flex flex-wrap gap-2">
              <select name="tone" defaultValue={a.tone ?? "info"} className={`${inputClass} w-auto`}>
                <option value="info">Blue (information)</option>
                <option value="warning">Amber (warning)</option>
                <option value="success">Green (good news)</option>
              </select>
              <select name="active" defaultValue={a.active ? "1" : "0"} className={`${inputClass} w-auto`}>
                <option value="1">Show it</option>
                <option value="0">Hide it</option>
              </select>
            </div>
          </ActionForm>
        </Panel>
        <Panel title="Emergency stop: all WhatsApp sending">
          <p className="mb-3 text-sm text-muted-foreground">
            Stops every message from every salon (bills, reminders, offers, owner updates) until switched back on. Use only if something is sending wrongly.{" "}
            {w.paused ? <strong className="text-danger-600">Paused now: {w.reason}</strong> : "Sending is on."}
          </p>
          {w.paused ? (
            <ActionForm action={setWhatsAppPaused} submitLabel="Turn sending back on">
              <input type="hidden" name="paused" value="0" />
            </ActionForm>
          ) : (
            <ActionForm action={setWhatsAppPaused} submitLabel="Pause all WhatsApp" tone="danger" confirm="Pause ALL WhatsApp sending for EVERY salon?">
              <input type="hidden" name="paused" value="1" />
              <input name="reason" required placeholder="Reason" className={inputClass} />
            </ActionForm>
          )}
        </Panel>
      </div>
    </div>
  );
}
