"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { saveStaffMember } from "@/lib/counter/actions";
import type { StaffMemberRow } from "@/types/database";
import { T, useT } from "@/components/i18n/screen-language";

/** Settings → Staff for bills (Milestone 3): just names, so each bill line
 * can say who did the work. Staff don't need an Accelio login. */
export function StaffCard({ staff }: { staff: StaffMemberRow[] }) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const run = async (fn: () => Promise<{ error?: string }>) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (r.error) setError(r.error);
    else router.refresh();
  };

  return (
    <div className="space-y-3">
      <InlineError message={error} />
      <ul className="space-y-1">
        {staff.map((s) => (
          <li key={s.id} className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-1">
            <span className={s.active ? "" : "text-muted-foreground line-through"}>{s.name}</span>
            <Button size="sm" variant="ghost" className="min-h-11" disabled={busy} onClick={() => run(() => saveStaffMember({ id: s.id, name: s.name, active: !s.active }))}>
              {s.active ? "Remove" : "Bring back"}
            </Button>
          </li>
        ))}
        {staff.length === 0 && <p className="text-sm text-muted-foreground">No staff added yet.</p>}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void run(async () => {
            const r = await saveStaffMember({ name });
            if (!r.error) setName("");
            return r;
          });
        }}
      >
        <Input className="h-11" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Staff name")} aria-label="New staff name" />
        <Button type="submit" className="min-h-11" disabled={busy || !name.trim()}>
          Add
        </Button>
      </form>
    </div>
  );
}
