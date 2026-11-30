"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { switchPlanForTesting } from "@/lib/billing/test-mode";
import type { PlanId } from "@/lib/billing/plans";

const OPTIONS: { id: PlanId; label: string }[] = [
  { id: "free", label: "Free" },
  { id: "starter", label: "Starter" },
  { id: "growth", label: "Growth" },
];

/** Billing page, test mode only: switch plans without payment. */
export function TestModeCard({ current }: { current: PlanId }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<PlanId | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function pick(id: PlanId) {
    setBusy(id);
    setError(null);
    const r = await switchPlanForTesting(id);
    setBusy(null);
    if (r.error) setError(r.error);
    else router.refresh();
  }

  return (
    <div className="space-y-3 rounded-xl border-2 border-dashed border-warning-500 bg-warning-50 text-amber-900 p-4">
      <p className="flex items-center gap-2 font-semibold text-amber-800">
        <FlaskConical className="h-5 w-5" /> Test mode: switch plan without payment
      </p>
      <p className="text-sm text-amber-800">
        For trying the app before payments are set up. Remove <code>BILLING_TEST_MODE</code> before going live (it also switches itself off when a live Razorpay key is added).
      </p>
      <InlineError message={error} />
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map((o) => (
          <Button key={o.id} size="lg" variant={o.id === current ? "default" : "secondary"} disabled={busy !== null || o.id === current} onClick={() => pick(o.id)}>
            {busy === o.id ? "…" : o.label}
            {o.id === current ? " ✓" : ""}
          </Button>
        ))}
      </div>
    </div>
  );
}
