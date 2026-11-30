"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { saveUpiId } from "@/lib/counter/actions";
import { isValidUpiId } from "@/lib/counter/payment";

/** Settings → UPI QR at the counter. */
export function UpiCard({ initial }: { initial: string | null }) {
  const router = useRouter();
  const [value, setValue] = React.useState(initial ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const looksOk = value.trim() === "" || isValidUpiId(value);

  async function save() {
    setBusy(true);
    setError(null);
    const r = await saveUpiId(value);
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setSaved(true);
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <InlineError message={error} />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Your UPI ID</span>
        <Input
          value={value}
          onChange={(e) => {
            setSaved(false);
            setValue(e.target.value.trim());
          }}
          placeholder="stylepoint@okaxis"
          autoCapitalize="none"
          autoCorrect="off"
          className="h-12 text-base"
        />
        <span className={`text-xs ${looksOk ? "text-muted-foreground" : "text-danger-600"}`}>
          {looksOk ? "Find it in your UPI app (GPay, PhonePe, Paytm) under your profile. Payments go straight to you." : "It looks like name@bank."}
        </span>
      </label>
      <div className="flex items-center gap-3">
        <Button size="lg" onClick={save} disabled={busy || !looksOk}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {saved && <span role="status" className="text-sm text-success-600">Saved. Pick UPI at the counter to see the QR.</span>}
      </div>
    </div>
  );
}
