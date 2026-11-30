"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InlineError } from "@/components/inline-error";
import { setBillingMode } from "@/lib/marketing-mode/actions";

const OPTIONS = [
  { value: "accelio" as const, title: "I bill in Accelio", text: "The free counter: every bill logs the visit by itself." },
  { value: "external" as const, title: "I keep my own billing software", text: "Upload the day's bills (Excel/CSV) or add visits quickly. Reminders, morning list and money-back work the same." },
];

/** Settings → How you bill. */
export function BillingModeCard({ initial }: { initial: "accelio" | "external" }) {
  const router = useRouter();
  const [mode, setMode] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function choose(next: "accelio" | "external") {
    setBusy(true);
    setError(null);
    const r = await setBillingMode(next);
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setMode(next);
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <InlineError message={error} />
      {OPTIONS.map((o) => (
        <label key={o.value} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-3 ${mode === o.value ? "border-brand-500 bg-brand-50" : "border-border"}`}>
          <input type="radio" name="billing-mode" className="mt-1 h-5 w-5" checked={mode === o.value} disabled={busy} onChange={() => void choose(o.value)} />
          <span>
            <span className="block text-sm font-medium">{o.title}</span>
            <span className="block text-xs text-muted-foreground">{o.text}</span>
          </span>
        </label>
      ))}
      {mode === "external" && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/visits/upload" className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-4 font-semibold text-white">
            Upload today&apos;s bills
          </Link>
          <Link href="/visits/new" className="inline-flex h-11 items-center rounded-lg border border-border px-4 font-semibold">
            Add a visit
          </Link>
        </div>
      )}
      {mode === "external" && (
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Reminders pause when visits haven&apos;t been updated for 36 hours, so nobody who already came is reminded. Upload once a day.
        </p>
      )}
    </div>
  );
}
