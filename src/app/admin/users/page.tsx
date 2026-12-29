import Link from "next/link";
import { ActionForm, inputClass } from "@/components/admin/action-form";
import { MigrationNotice, Pill, Table, ago, td } from "@/components/admin/bits";
import { requireAdmin } from "@/lib/admin/auth";
import { can } from "@/lib/admin/roles";
import { loadUsers } from "@/lib/admin/queries";
import { setUserBlocked } from "@/lib/admin/actions";

export default async function AdminUsers(props: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await props.searchParams;
  const admin = await requireAdmin();
  const page = Math.max(1, Number(sp.page) || 1);
  const res = await loadUsers(page, sp.q ?? "");
  if ("error" in res) return <MigrationNotice error={res.error} />;
  const canBlock = can(admin.role, "user.ban");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">Every Accelio login and the salons it belongs to. Newest first.</p>
      </div>
      <form className="flex gap-2 rounded-2xl border border-border bg-white p-3">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search by email" className={inputClass} />
        <button className="min-h-10 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white">Search</button>
      </form>
      <div className="rounded-2xl border border-border bg-white p-2 shadow-soft">
        <Table head={["Email", "Salons", "Signed up", "Last sign-in", "State", canBlock ? "Action" : ""]} empty={!res.rows.length}>
          {res.rows.map((u) => {
            const blocked = u.banned_until && new Date(u.banned_until) > new Date();
            return (
              <tr key={u.id}>
                <td className={`${td} break-all`}>
                  {u.email ?? "—"}
                  <div className="text-xs text-muted-foreground">{u.id}</div>
                </td>
                <td className={td}>
                  {u.salons.length ? (
                    u.salons.map((s) => (
                      <div key={s.business_id}>
                        <Link prefetch={false} href={`/admin/salons/${s.business_id}`} className="text-brand-700 hover:underline">
                          {s.name}
                        </Link>{" "}
                        <span className="text-xs text-muted-foreground">({s.role})</span>
                      </div>
                    ))
                  ) : (
                    <span className="text-muted-foreground">none (stuck before setup?)</span>
                  )}
                </td>
                <td className={td}>{ago(u.created_at)}</td>
                <td className={td}>{ago(u.last_sign_in_at)}</td>
                <td className={td}>
                  {blocked ? <Pill tone="bad">Blocked</Pill> : u.confirmed ? <Pill tone="good">Active</Pill> : <Pill tone="warn">Email not confirmed</Pill>}
                </td>
                <td className={td}>
                  {canBlock && u.id !== admin.userId && (
                    blocked ? (
                      <ActionForm action={setUserBlocked} submitLabel="Unblock" tone="plain">
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="block" value="0" />
                      </ActionForm>
                    ) : (
                      <ActionForm action={setUserBlocked} submitLabel="Block login" tone="danger" confirm={`Block ${u.email}? They won't be able to sign in.`}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="block" value="1" />
                        <input name="reason" required placeholder="Reason" className={inputClass} />
                      </ActionForm>
                    )
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      </div>
      {!sp.q && (
        <div className="flex justify-center gap-4 text-sm">
          {page > 1 && <Link prefetch={false} href={`/admin/users?page=${page - 1}`} className="font-semibold text-brand-700">← Newer</Link>}
          {res.hasMore && <Link prefetch={false} href={`/admin/users?page=${page + 1}`} className="font-semibold text-brand-700">Older →</Link>}
        </div>
      )}
    </div>
  );
}
