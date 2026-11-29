"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { seedDemoSalon } from "@/lib/demo/actions";

/**
 * Settings -> Demo salon. Shown on an EMPTY account (no customers) or on a
 * demo salon. Fills a realistic Kolkata salon for showing Accelio to owners.
 */
export function DemoSalonCard({ isDemo }: { isDemo: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    const r = await seedDemoSalon();
    setBusy(false);
    if (r.error) setError(r.error);
    else {
      setDone(`Added ${r.customers} demo customers and ${r.bills} bills.`);
      router.refresh();
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <CardTitle>Demo salon</CardTitle>
          <CardDescription>For showing Accelio to salon owners on your phone.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {isDemo ? (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
            This is a <span className="font-semibold">demo salon</span>: sample customers and 18 months of bills. WhatsApp is
            switched off for it permanently, so no sample number can ever be messaged. Use a separate account for your
            real business.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground">
              Fills this empty account with a realistic Kolkata salon: 120 customers, about 18 months of bills, 4 staff, slow
              Tuesdays, regulars and customers drifting away. Insights, the counter and reports then look like a real shop.
            </p>
            <p className="rounded-lg bg-muted/60 p-3 text-muted-foreground">
              <span className="font-medium text-foreground">Use a separate account for this.</span> It marks this account as a demo
              for good: WhatsApp can never be connected to it.
            </p>
            <InlineError message={error} />
            {done && <p className="rounded-lg bg-success-50 p-3 text-success-600">{done}</p>}
            {!done &&
              (confirming ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button className="min-h-11" onClick={run} disabled={busy}>
                    {busy ? "Filling… (about a minute)" : "Yes, make this a demo salon"}
                  </Button>
                  <Button className="min-h-11" variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button className="min-h-11" variant="secondary" onClick={() => setConfirming(true)}>
                  Fill with demo data
                </Button>
              ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
