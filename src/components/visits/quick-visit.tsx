"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { logQuickVisit } from "@/lib/marketing-mode/actions";
import { cn, formatINR } from "@/lib/utils";

/**
 * Marketing mode: the bill is made in the salon's own software; this logs the
 * visit in a few seconds so reminders know they came. Number, service, done.
 */
export function QuickVisit({ services }: { services: { id: string; name: string; price: number }[] }) {
  const [phone, setPhone] = React.useState("");
  const [name, setName] = React.useState("");
  const [needName, setNeedName] = React.useState(false);
  const [service, setService] = React.useState<{ name: string; price: number } | null>(null);
  const [amount, setAmount] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const phoneRef = React.useRef<HTMLInputElement>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const r = await logQuickVisit({ phone, name: needName ? name : null, service: service?.name ?? null, amount: amount ? Number(amount) : service?.price ?? null });
    setBusy(false);
    if (r.error !== undefined) {
      if (r.error.startsWith("New customer")) setNeedName(true);
      setError(r.error);
      return;
    }
    setDone(`${r.isNew ? "New customer added. " : ""}Visit saved.`);
    setPhone("");
    setName("");
    setNeedName(false);
    setService(null);
    setAmount("");
    setTimeout(() => phoneRef.current?.focus(), 0);
  }

  return (
    <div className="space-y-4">
      {done && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-success-50 p-3 font-medium text-success-600">
          <CheckCircle2 className="h-5 w-5" /> {done}
        </p>
      )}
      <InlineError message={error} />
      <Input
        ref={phoneRef}
        autoFocus
        inputMode="tel"
        value={phone}
        onChange={(e) => {
          setDone(null);
          setPhone(e.target.value);
        }}
        placeholder="Mobile number / मोबाइल नंबर"
        aria-label="Mobile number"
        className="h-14 text-lg"
      />
      {needName && <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Name / नाम" aria-label="Name" className="h-12 text-base" />}
      <div className="grid grid-cols-2 gap-2">
        {services.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setService(s);
              setAmount(String(s.price));
            }}
            className={cn("min-h-14 rounded-xl border px-3 text-left text-sm", service?.name === s.name ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-border bg-white")}
          >
            {s.name}
            <span className="block text-xs text-muted-foreground">{formatINR(s.price)}</span>
          </button>
        ))}
      </div>
      <label className="flex items-center gap-3 text-sm">
        <span className="font-medium">Amount ₹</span>
        <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className="h-12 w-32 text-base" aria-label="Amount" />
      </label>
      <Button size="lg" variant="success" className="h-14 w-full text-lg" onClick={save} disabled={busy || phone.replace(/\D/g, "").length < 10}>
        {busy ? "Saving…" : "Save visit"}
      </Button>
    </div>
  );
}
