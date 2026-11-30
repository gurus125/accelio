"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Gift } from "lucide-react";
import { startFreeMonth } from "@/lib/billing/free-month-actions";

export function StartFreeMonthButton() {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await startFreeMonth();
            setError(r.error ?? null);
            if (!r.error) router.refresh();
          })
        }
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-success-500 px-5 font-semibold text-white sm:w-auto"
      >
        <Gift className="h-5 w-5" /> {pending ? "Starting…" : "Start my free month"}
      </button>
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
