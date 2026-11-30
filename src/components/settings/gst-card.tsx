"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { saveGstSettings, saveServiceGst, type GstSettingsInput } from "@/lib/gst/actions";
import { GSTIN_PROBLEM_TEXT, gstinProblem, normalizeGstin, stateName, stateOfGstin, STATES } from "@/lib/gst/gstin";

// Kept here (not imported from tax.ts) so the settings bundle stays small.
const GST_RATES = [0, 5, 12, 18, 28] as const;

function currentFy(): string {
  const d = new Date();
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export interface GstCardService {
  id: string;
  name: string;
  gst_rate: number | null;
  sac_code: string | null;
  default_sac: string;
}

const MODES: { value: GstSettingsInput["mode"]; label: string; hint: string }[] = [
  { value: "none", label: "Not registered for GST", hint: "Bills only. No GST invoice." },
  { value: "regular", label: "Regular GST", hint: "Tax invoice with CGST + SGST on every bill." },
  { value: "composition", label: "Composition scheme", hint: "Bill of supply, no tax shown." },
];

/** Settings → GST invoices (paid plans). */
export function GstCard({ initial, allowed, services }: { initial: Required<GstSettingsInput>; allowed: boolean; services: GstCardService[] }) {
  const router = useRouter();
  const [form, setForm] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const set = <K extends keyof GstSettingsInput>(k: K, v: Required<GstSettingsInput>[K]) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: v }));
  };

  const gstin = normalizeGstin(form.gstin);
  const gstinNote = gstin.length === 0 ? null : gstinProblem(gstin);
  const gstinState = gstin && !gstinNote ? stateOfGstin(gstin) : null;

  if (!allowed) {
    return (
      <div className="space-y-2 text-sm">
        <p>Print a proper GST invoice for every bill, numbered in order, with a monthly report for your CA.</p>
        <p className="font-medium">Available on the Starter and Growth plans (and the free month).</p>
        <Link href="/billing" className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-4 font-semibold text-white">
          See plans
        </Link>
      </div>
    );
  }

  async function save() {
    setBusy(true);
    setError(null);
    const r = await saveGstSettings({ ...form, gstin });
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setSaved(true);
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      <InlineError message={error} />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">How are you registered?</legend>
        {MODES.map((m) => (
          <label key={m.value} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border p-3 ${form.mode === m.value ? "border-brand-500 bg-brand-50" : "border-border"}`}>
            <input type="radio" name="gst-mode" className="mt-1 h-5 w-5" checked={form.mode === m.value} onChange={() => set("mode", m.value)} />
            <span>
              <span className="block text-sm font-medium">{m.label}</span>
              <span className="block text-xs text-muted-foreground">{m.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {form.mode !== "none" && (
        <>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">GSTIN{form.mode === "composition" ? " (optional)" : ""}</span>
            <Input value={form.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} placeholder="19ABCDE1234F1Z5" maxLength={15} autoCapitalize="characters" className="h-12 font-mono text-base" />
            {gstinNote && gstin.length >= 15 && <span className="text-xs text-danger-600">{GSTIN_PROBLEM_TEXT[gstinNote]}</span>}
            {gstinState && <span className="text-xs text-success-600">Looks right · {stateName(gstinState)}</span>}
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Legal name (as on GST certificate)</span>
            <Input value={form.legalName} onChange={(e) => set("legalName", e.target.value)} maxLength={120} className="h-12 text-base" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Business address</span>
            <textarea value={form.address} onChange={(e) => set("address", e.target.value)} maxLength={300} rows={3} className="rounded-lg border border-border bg-white px-3 py-2 text-base" />
          </label>
          {!gstinState && (
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">State</span>
              <select value={form.stateCode} onChange={(e) => set("stateCode", e.target.value)} className="h-12 rounded-lg border border-border bg-white px-3 text-base">
                {Object.entries(STATES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name} ({code})
                  </option>
                ))}
              </select>
            </label>
          )}
          {form.mode === "regular" && (
            <>
              <label className="flex min-h-12 items-center gap-3 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={form.pricesIncludeTax} onChange={(e) => set("pricesIncludeTax", e.target.checked)} />
                <span>
                  <span className="font-medium">My prices already include GST</span>
                  <span className="block text-xs text-muted-foreground">{form.pricesIncludeTax ? "₹500 haircut = ₹476.19 + ₹23.81 GST. Customer pays ₹500." : "₹500 haircut + 5% GST. Customer pays ₹525."}</span>
                </span>
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">GST rate for services</span>
                <select value={form.defaultRate} onChange={(e) => set("defaultRate", Number(e.target.value))} className="h-12 rounded-lg border border-border bg-white px-3 text-base">
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%{r === 5 ? " (usual for salons)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Invoice number starts with</span>
            <Input value={form.prefix} onChange={(e) => set("prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))} maxLength={5} className="h-12 w-32 font-mono text-base" />
            <span className="text-xs text-muted-foreground">
              Next looks like {form.prefix || "INV"}/{currentFy()}/0001. Numbers never skip or repeat.
            </span>
          </label>
        </>
      )}
      <p className="rounded-lg bg-warning-50 p-3 text-xs text-warning-700">Check the rate and details with your CA once. Accelio prints what you set here.</p>
      <div className="flex items-center gap-3">
        <Button size="lg" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save GST details"}
        </Button>
        {saved && <span role="status" className="text-sm text-success-600">Saved</span>}
      </div>

      {initial.mode === "regular" && services.length > 0 && <ServiceRates services={services} defaultRate={initial.defaultRate} />}
    </div>
  );
}

/** Products or a service at a different rate, and SAC codes. */
function ServiceRates({ services, defaultRate }: { services: GstCardService[]; defaultRate: number }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="border-t border-border pt-4">
      <button type="button" className="min-h-11 text-sm font-medium text-brand-600" onClick={() => setOpen((o) => !o)}>
        {open ? "Hide" : "Different rate for some services? (optional)"}
      </button>
      {open && (
        <ul className="mt-2 space-y-2">
          {services.map((s) => (
            <ServiceRateRow key={s.id} service={s} defaultRate={defaultRate} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ServiceRateRow({ service, defaultRate }: { service: GstCardService; defaultRate: number }) {
  const [rate, setRate] = React.useState<string>(service.gst_rate == null ? "" : String(service.gst_rate));
  const [sac, setSac] = React.useState(service.sac_code ?? "");
  const [state, setState] = React.useState<"idle" | "saving" | "saved" | string>("idle");
  async function save(nextRate: string, nextSac: string) {
    setState("saving");
    const r = await saveServiceGst(service.id, nextRate === "" ? null : Number(nextRate), nextSac.trim() || null);
    setState(r.error ? r.error : "saved");
  }
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{service.name}</span>
      <select
        aria-label={`GST rate for ${service.name}`}
        value={rate}
        onChange={(e) => {
          setRate(e.target.value);
          void save(e.target.value, sac);
        }}
        className="h-11 rounded-lg border border-border bg-white px-2"
      >
        <option value="">Default ({defaultRate}%)</option>
        {GST_RATES.map((r) => (
          <option key={r} value={r}>
            {r}%
          </option>
        ))}
      </select>
      <input
        aria-label={`SAC code for ${service.name}`}
        value={sac}
        inputMode="numeric"
        placeholder={service.default_sac}
        onChange={(e) => setSac(e.target.value.replace(/\D/g, "").slice(0, 8))}
        onBlur={() => (sac !== (service.sac_code ?? "") ? void save(rate, sac) : undefined)}
        className="h-11 w-24 rounded-lg border border-border bg-white px-2 font-mono"
      />
      {state === "saved" ? <span className="text-xs text-success-600">Saved</span> : state === "saving" ? <span className="text-xs text-muted-foreground">…</span> : state !== "idle" ? <span className="w-full text-xs text-danger-600">{state}</span> : null}
    </li>
  );
}
