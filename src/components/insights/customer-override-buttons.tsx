"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { clearCustomerOverride, setCustomerOverride } from "@/lib/intelligence/override-actions";
import type { CustomerOverride } from "@/lib/intelligence/engine";

const CURRENT: Record<CustomerOverride["kind"], string> = {
  moved_away: "You marked them as moved away. Accelio won't remind them or count them as at risk.",
  do_not_remind: "You asked Accelio not to remind them.",
  pause: "Reminders are paused",
  comes_less_often: "You said they come less often. Accelio expects longer gaps for them.",
};

/** "Is this right?" Owner corrections for one customer's prediction. */
export function CustomerOverrideButtons({ customerId, current }: { customerId: string; current: CustomerOverride | null }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.error ?? null);
      if (!r.error) router.refresh();
    });

  if (current) {
    return (
      <div className="mt-4 flex flex-col gap-2 rounded-xl bg-muted/60 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p>
          {CURRENT[current.kind]}
          {current.kind === "pause" && current.until ? ` until ${current.until}.` : current.kind === "pause" ? "." : ""}
        </p>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => clearCustomerOverride(customerId))}>
          Undo
        </Button>
        {error && <p className="text-xs text-danger-600">{error}</p>}
      </div>
    );
  }
  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="text-sm font-medium">Is this right? Tell Accelio:</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setCustomerOverride(customerId, "moved_away"))}>
          Moved away
        </Button>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setCustomerOverride(customerId, "do_not_remind"))}>
          Don&apos;t remind
        </Button>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setCustomerOverride(customerId, "pause", 30))}>
          Pause 30 days
        </Button>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setCustomerOverride(customerId, "comes_less_often"))}>
          Comes less often
        </Button>
      </div>
      {error && <p className="mt-1 text-xs text-danger-600">{error}</p>}
    </div>
  );
}
