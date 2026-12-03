"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { saveMonthlyTarget } from "@/lib/intelligence/smart-owner-actions";
import { formatINR } from "@/lib/utils";

/** Settings → Monthly target. */
export function TargetSettingCard({ initial, suggested }: { initial: number | null; suggested: number | null }) {
  const router = useRouter();
  const [value, setValue] = React.useState(initial ? String(initial) : "");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function save(v: string) {
    setBusy(true);
    setError(null);
    const r = await saveMonthlyTarget(v);
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setSaved(r.target ? `Saved: ${formatINR(r.target)} a month.` : "Target removed.");
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <InlineError message={error} />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Sales target for each month (₹)</span>
        <Input
          value={value}
          onChange={(e) => {
            setSaved(null);
            setValue(e.target.value);
          }}
          inputMode="numeric"
          placeholder="200000 or 2 lakh"
          className="h-12 text-base"
        />
        <span className="text-xs text-muted-foreground">
          Insights, your home screen and the evening WhatsApp then show how far you are and what you need each day. Leave empty for no target.
        </span>
      </label>
      {suggested && !initial && (
        <button type="button" onClick={() => setValue(String(suggested))} className="min-h-11 text-left text-sm font-medium text-brand-700 hover:underline">
          Suggestion: {formatINR(suggested)} (last month + 10%). Tap to use.
        </button>
      )}
      <div className="flex items-center gap-3">
        <Button size="lg" onClick={() => save(value)} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <span role="status" className="text-sm text-success-600">
            {saved}
          </span>
        )}
      </div>
    </div>
  );
}
