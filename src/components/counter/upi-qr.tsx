"use client";

import * as React from "react";
import { X } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { upiPayLink } from "@/lib/counter/payment";

/** Full-screen UPI QR with the amount filled in: the customer scans, checks the amount and pays. */
export function UpiQrSheet({ upiId, payeeName, amount, note, onClose }: { upiId: string; payeeName: string; amount: number; note?: string; onClose: () => void }) {
  const [svg, setSvg] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    // Loaded only when needed, so the counter itself stays light.
    void import("@/lib/help/qr").then(({ qrSvg }) => {
      if (alive) setSvg(qrSvg(upiPayLink({ upiId, payeeName, amount, note }), 8, 2).svg);
    });
    return () => {
      alive = false;
    };
  }, [upiId, payeeName, amount, note]);

  return (
    <div role="dialog" aria-modal="true" aria-label="UPI QR code" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white p-6 text-center">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <X className="h-6 w-6" />
      </button>
      <p className="text-lg font-semibold">{payeeName}</p>
      <p className="text-4xl font-bold">{formatINR(amount)}</p>
      <div className="aspect-square w-full max-w-[300px]">
        {svg ? <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="h-full w-full animate-pulse rounded-xl bg-muted" />}
      </div>
      <p className="text-sm text-muted-foreground">Scan with any UPI app · {upiId}</p>
      <p className="text-sm font-medium">Check the payment on your phone, then tap Done.</p>
      <button type="button" onClick={onClose} className="h-14 w-full max-w-xs rounded-xl bg-success-500 text-lg font-semibold text-white">
        Done
      </button>
    </div>
  );
}
