"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { savePackage, setPackageActive } from "@/lib/packages/actions";
import { packageContents, packageProblem, packageSaving, type PackageInput, type PackageItemDef } from "@/lib/packages/packages";
import { formatINR } from "@/lib/utils";
import type { PackageRow } from "@/types/database";

const VALIDITY = [
  { days: 30, label: "1 month" },
  { days: 90, label: "3 months" },
  { days: 180, label: "6 months" },
  { days: 365, label: "1 year" },
];

const empty = (): PackageInput => ({ name: "", price: 0, validityDays: 180, items: [{ service_name: "", sessions: 5 }] });

/** Settings → Packages: what the salon sells as prepaid packages. */
export function PackagesCard({ packages, services }: { packages: PackageRow[]; services: { id: string; name: string; price: number }[] }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<PackageInput | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const priceOf = (name: string) => services.find((s) => s.name.toLowerCase() === name.toLowerCase())?.price ?? null;

  async function save() {
    if (!editing) return;
    const problem = packageProblem(editing);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await savePackage(editing);
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setEditing(null);
      router.refresh();
    }
  }

  async function toggle(p: PackageRow) {
    const r = await setPackageActive(p.id, !p.active);
    if (r.error) setError(r.error);
    else router.refresh();
  }

  const setItem = (i: number, patch: Partial<PackageItemDef>) =>
    setEditing((e) => (e ? { ...e, items: e.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) } : e));

  return (
    <div className="space-y-4">
      <InlineError message={error} />
      {packages.length === 0 && !editing && <p className="text-sm text-muted-foreground">No packages yet. Example: &ldquo;5 facials for ₹2,500, valid 6 months&rdquo;. Customers pay once and come back five times.</p>}
      <ul className="space-y-2">
        {packages.map((p) => {
          const saving = packageSaving(Number(p.price), p.items, priceOf);
          return (
            <li key={p.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${p.active ? "border-border" : "border-dashed border-border opacity-60"}`}>
              <div className="min-w-0">
                <p className="font-medium">
                  {p.name} · {formatINR(Number(p.price))}
                </p>
                <p className="text-xs text-muted-foreground">
                  {packageContents(p.items)} · valid {VALIDITY.find((v) => v.days === p.validity_days)?.label ?? `${p.validity_days} days`}
                  {saving ? ` · customer saves ${formatINR(saving)}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing({ id: p.id, name: p.name, price: Number(p.price), validityDays: p.validity_days, items: p.items })}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void toggle(p)}>
                  {p.active ? "Stop selling" : "Sell again"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {editing ? (
        <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
          <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Package name, e.g. 5 facials" className="h-12 text-base" />
          {editing.items.map((it, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                aria-label="Service"
                value={it.service_name}
                onChange={(e) => {
                  const svc = services.find((s) => s.name === e.target.value);
                  setItem(i, { service_name: e.target.value, service_id: svc?.id ?? null });
                }}
                className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-white px-2 text-sm"
              >
                <option value="">Choose a service…</option>
                {services.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Input aria-label="Sessions" inputMode="numeric" value={String(it.sessions)} onChange={(e) => setItem(i, { sessions: Number(e.target.value.replace(/\D/g, "")) || 0 })} className="h-11 w-16 text-center" />
              <span className="text-xs text-muted-foreground">times</span>
              {editing.items.length > 1 && (
                <button type="button" aria-label="Remove service" className="flex h-11 w-11 items-center justify-center text-danger-600" onClick={() => setEditing({ ...editing, items: editing.items.filter((_, j) => j !== i) })}>
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          <button type="button" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-violet-700" onClick={() => setEditing({ ...editing, items: [...editing.items, { service_name: "", sessions: 1 }] })}>
            <Plus className="h-4 w-4" /> Add another service
          </button>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Price ₹</span>
              <Input inputMode="decimal" value={editing.price ? String(editing.price) : ""} onChange={(e) => setEditing({ ...editing, price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} className="h-12 text-base" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Valid for</span>
              <select value={editing.validityDays} onChange={(e) => setEditing({ ...editing, validityDays: Number(e.target.value) })} className="h-12 rounded-lg border border-border bg-white px-2 text-base">
                {VALIDITY.map((v) => (
                  <option key={v.days} value={v.days}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {(() => {
            const saving = packageSaving(editing.price, editing.items.filter((i) => i.service_name), priceOf);
            return saving ? <p className="text-sm text-success-600">Customer saves {formatINR(saving)} compared with your price list.</p> : null;
          })()}
          <div className="flex gap-2">
            <Button size="lg" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save package"}
            </Button>
            <Button size="lg" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setEditing(empty())}>
          <Plus className="h-4 w-4" /> New package
        </Button>
      )}
      <p className="text-xs text-muted-foreground">Sell at the counter from the customer&apos;s card (&ldquo;Sell a package&rdquo;). Sessions left show on their card; they get a WhatsApp a week before it expires.</p>
    </div>
  );
}
