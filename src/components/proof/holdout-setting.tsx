"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { saveHoldoutPercent } from "@/lib/proof/actions";

const OPTIONS = [0, 10, 20, 30];

/** Milestone 6 — the hold-back share, on the money-back report. */
export function HoldoutSetting({ percent }: { percent: number }) {
  const router = useRouter();
  const [value, setValue] = React.useState(percent);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await saveHoldoutPercent(value);
    setBusy(false);
    if (r.error) setError(r.error);
    else router.refresh();
  };

  return (
    <div className="space-y-3 text-sm">
      <InlineError message={error} />
      <p className="text-muted-foreground">
        Share of due customers who are <strong>not</strong> reminded, so Accelio can compare. Higher = clearer proof, but fewer
        reminders. 0% turns the comparison off.
      </p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Hold-back share">
        {OPTIONS.map((o) => (
          <button
            key={o}
            onClick={() => setValue(o)}
            className={`h-12 rounded-xl border text-sm font-medium ${value === o ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white"}`}
          >
            {o}%
          </button>
        ))}
      </div>
      {value !== percent && (
        <Button className="min-h-11" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      )}
    </div>
  );
}
