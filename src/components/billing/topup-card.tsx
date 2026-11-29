"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { TOPUP_PACKS } from "@/lib/billing/plans";
import { startTopUp, verifyTopUp } from "@/lib/billing/topups";
import { openRazorpayOrderCheckout } from "./razorpay-checkout";

function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

/** Billing → WhatsApp top-ups (paid plans): buy extra messages for this month. */
export function TopUpCard({ topUpMessages, canBuy }: { topUpMessages: number; canBuy: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const buy = async (packId: string) => {
    setBusy(packId);
    setError(null);
    setNotice(null);
    const started = await startTopUp(packId);
    if (started.error !== undefined) {
      setBusy(null);
      setError(started.error);
      return;
    }
    try {
      await openRazorpayOrderCheckout({
        razorpayKeyId: started.razorpayKeyId,
        orderId: started.orderId,
        amountPaise: started.amountPaise,
        description: `${started.messages} WhatsApp messages`,
        onSuccess: async (response) => {
          const verified = await verifyTopUp({
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          });
          setBusy(null);
          if (verified.error) setError(verified.error);
          else {
            setNotice(`Added ${started.messages} WhatsApp messages for this month.`);
            router.refresh();
          }
        },
        onDismiss: () => setBusy(null),
      });
    } catch (err) {
      setBusy(null);
      setError(err instanceof Error ? err.message : "Couldn't open the payment form.");
    }
  };

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success-50 text-success-600">
          <MessageCircle className="h-4 w-4" />
        </span>
        <div>
          <h3 className="font-semibold">WhatsApp top-ups</h3>
          <p className="text-sm text-muted-foreground">
            Need more messages this month? Top-ups are added straight away and used this billing month.
            {topUpMessages > 0 && <> You&apos;ve added {topUpMessages.toLocaleString("en-IN")} this month.</>}
          </p>
        </div>
      </div>
      <InlineError message={error} />
      {notice && <p className="rounded-lg bg-success-50 p-3 text-sm text-success-600">{notice}</p>}
      {canBuy ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {TOPUP_PACKS.map((p) => (
            <Button key={p.id} variant="secondary" className="min-h-12 justify-between" disabled={busy !== null} onClick={() => buy(p.id)}>
              <span>+{p.messages} messages</span>
              <span className="font-semibold">{busy === p.id ? "…" : rupees(p.pricePaise)}</span>
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Top-ups are available on Starter and Growth.</p>
      )}
    </Card>
  );
}
