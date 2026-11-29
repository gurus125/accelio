"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { loadPresetServices, saveService, setSalonType, setServiceActive } from "@/lib/counter/actions";
import { SALON_TYPE_LABELS, SALON_TYPES, type SalonType } from "@/lib/counter/presets";
import type { ServiceRow } from "@/types/database";
import { T } from "@/components/i18n/screen-language";

interface ServicesCardProps {
  salonType: SalonType | null;
  services: ServiceRow[];
}

/** Settings → Services & prices (Milestone 3): business type, preset price
 * lists and editable prices / return days. Return days feed the reminder
 * engine. */
export function ServicesCard({ salonType, services }: ServicesCardProps) {
  const router = useRouter();
  const [type, setType] = React.useState<SalonType | "">(salonType ?? "");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);

  const run = async (key: string, fn: () => Promise<{ error?: string; added?: number }>, ok?: (r: { added?: number }) => string | null) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    const r = await fn();
    setBusy(null);
    if (r.error) setError(r.error);
    else {
      setNotice(ok?.(r) ?? null);
      router.refresh();
    }
  };

  const active = services.filter((s) => s.active);
  const inactive = services.filter((s) => !s.active);

  return (
    <div className="space-y-5">
      <InlineError message={error} />
      {notice && <p role="status" className="rounded-lg bg-success-50 p-3 text-sm text-success-600">{notice}</p>}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1.5 text-sm">
          <span className="font-medium"><T>Business type</T></span>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as SalonType)}
            className="h-11 rounded-lg border border-border bg-white px-3 text-sm"
          >
            <option value="" disabled>
              Choose…
            </option>
            {SALON_TYPES.map((t) => (
              <option key={t} value={t}>
                {SALON_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        {type && type !== salonType && (
          <Button className="min-h-11" disabled={busy !== null} onClick={() => run("type", () => setSalonType(type, services.length === 0), (r) => (r.added ? `Saved. Added ${r.added} preset services.` : "Saved."))}>
            Save type
          </Button>
        )}
        {type && (
          <Button
            variant="secondary"
            className="min-h-11"
            disabled={busy !== null}
            onClick={() => run("presets", () => loadPresetServices(type), (r) => (r.added ? `Added ${r.added} services from the preset list.` : "You already have every preset service."))}
          >
            Add preset services
          </Button>
        )}
      </div>

      <div className="space-y-2">
        <div className="hidden grid-cols-[1fr_6rem_6rem_auto] gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid">
          <span>Service</span>
          <span>Price (₹)</span>
          <span>Comes back in (days)</span>
          <span />
        </div>
        {active.map((s) => (
          <ServiceRowEditor key={s.id} service={s} busy={busy} onRun={run} />
        ))}
        {active.length === 0 && <p className="text-sm text-muted-foreground">No services yet — choose your business type and add the preset list.</p>}
        {adding ? (
          <ServiceRowEditor busy={busy} onRun={run} onDone={() => setAdding(false)} />
        ) : (
          <Button variant="ghost" className="min-h-11" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" />
            Add a service
          </Button>
        )}
      </div>

      {inactive.length > 0 && (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-2 text-muted-foreground">Hidden services ({inactive.length})</summary>
          <ul className="space-y-1">
            {inactive.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span>{s.name}</span>
                <Button size="sm" variant="ghost" className="min-h-11" disabled={busy !== null} onClick={() => run(s.id, () => setServiceActive(s.id, true))}>
                  Show again
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ServiceRowEditor({
  service,
  busy,
  onRun,
  onDone,
}: {
  service?: ServiceRow;
  busy: string | null;
  onRun: (key: string, fn: () => Promise<{ error?: string }>, ok?: () => string | null) => Promise<void>;
  onDone?: () => void;
}) {
  const [name, setName] = React.useState(service?.name ?? "");
  const [price, setPrice] = React.useState(service ? String(Number(service.price)) : "");
  const [days, setDays] = React.useState(service?.default_return_days ? String(service.default_return_days) : "");
  const dirty =
    !service || name !== service.name || Number(price) !== Number(service.price) || (days ? Number(days) : null) !== service.default_return_days;
  const key = service?.id ?? "new";

  return (
    <div className="grid grid-cols-2 gap-2 rounded-xl border border-border p-2 sm:grid-cols-[1fr_6rem_6rem_auto] sm:border-0 sm:p-0">
      <Input aria-label="Service name" className="col-span-2 h-11 sm:col-span-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Service name" />
      <Input aria-label="Price in rupees" className="h-11" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="₹" />
      <Input aria-label="Return days" className="h-11" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} placeholder="days" />
      <div className="col-span-2 flex gap-1 sm:col-span-1">
        {dirty && (
          <Button
            size="sm"
            className="min-h-11"
            disabled={busy !== null}
            onClick={() =>
              onRun(key, async () => {
                const r = await saveService({ id: service?.id, name, price: Number(price || 0), defaultReturnDays: days ? Number(days) : null });
                if (!r.error) onDone?.();
                return r;
              })
            }
          >
            Save
          </Button>
        )}
        {service ? (
          <Button size="sm" variant="ghost" className="min-h-11" disabled={busy !== null} onClick={() => onRun(key, () => setServiceActive(service.id, false))}>
            Hide
          </Button>
        ) : (
          <Button size="sm" variant="ghost" className="min-h-11" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
