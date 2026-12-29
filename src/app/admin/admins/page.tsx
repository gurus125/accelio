import { ActionForm, inputClass } from "@/components/admin/action-form";
import { Panel, Pill, Table, td, when } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { bootstrapEmails } from "@/lib/admin/roles";
import { loadAdmins } from "@/lib/admin/queries";
import { addAdmin, removeAdmin } from "@/lib/admin/actions";

export default async function AdminAdmins() {
  const me = await requireAdmin("admins.manage");
  const admins = await loadAdmins();
  const fixed = bootstrapEmails(process.env.PLATFORM_ADMIN_EMAILS);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admins</h1>
        <p className="text-sm text-muted-foreground">People at Accelio who can open this panel. Owners only.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel title="Current admins">
          <Table head={["Email", "Role", "Added", ""]} empty={!admins.length && !fixed.length}>
            {fixed.map((e) => (
              <tr key={e}>
                <td className={`${td} break-all`}>{e}</td>
                <td className={td}><Pill tone="brand">owner</Pill></td>
                <td className={`${td} text-xs text-muted-foreground`}>from PLATFORM_ADMIN_EMAILS (change it in Vercel)</td>
                <td className={td} />
              </tr>
            ))}
            {admins.map((a) => (
              <tr key={a.user_id}>
                <td className={`${td} break-all`}>{a.email}</td>
                <td className={td}><Pill tone={a.role === "owner" ? "brand" : "muted"}>{a.role}</Pill></td>
                <td className={td}>{when(a.created_at, false)}</td>
                <td className={td}>
                  {a.user_id !== me.userId && (
                    <ActionForm action={removeAdmin} submitLabel="Remove" tone="plain" confirm={`Remove ${a.email} as an admin?`}>
                      <input type="hidden" name="userId" value={a.user_id} />
                    </ActionForm>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Add an admin">
          <ActionForm action={addAdmin} submitLabel="Add">
            <input name="email" type="email" required placeholder="Their Accelio login email" className={inputClass} />
            <select name="role" defaultValue="support" className={inputClass}>
              <option value="viewer">Viewer: look only</option>
              <option value="support">Support: help salons (plans, messages, suspend, notes)</option>
              <option value="owner">Owner: everything, including admins and platform switches</option>
            </select>
            <p className="text-xs text-muted-foreground">They need an Accelio login first (sign up at /signup).</p>
          </ActionForm>
        </Panel>
      </div>
    </div>
  );
}
