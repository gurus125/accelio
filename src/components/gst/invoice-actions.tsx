"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Printer, MessageCircle, Receipt, FileText, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cancelInvoice } from "@/lib/gst/actions";

/** Print / thermal size / share on WhatsApp / cancel with a credit note (owner). */
export function InvoiceActions({
  invoiceId,
  number,
  shareToken,
  customerWhatsApp,
  thermal,
  canCancel,
}: {
  invoiceId: string;
  number: string;
  shareToken: string;
  customerWhatsApp: string | null;
  thermal: boolean;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function share() {
    const link = `${window.location.origin}/i/${shareToken}`;
    const text = `Your invoice ${number}: ${link}`;
    const to = customerWhatsApp ? customerWhatsApp : "";
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  function confirmCancel() {
    setError(null);
    startTransition(async () => {
      const result = await cancelInvoice(invoiceId, reason);
      if (result.error) {
        setError(result.error);
        return;
      }
      setCancelling(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 print:hidden">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button size="lg" onClick={() => window.print()}>
          <Printer className="h-5 w-5" /> Print
        </Button>
        <Button size="lg" variant="success" onClick={share}>
          <MessageCircle className="h-5 w-5" /> WhatsApp
        </Button>
        <Link
          href={thermal ? `/invoices/${invoiceId}` : `/invoices/${invoiceId}?format=thermal`}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-border bg-white px-4 text-sm font-medium"
        >
          {thermal ? <FileText className="h-5 w-5" /> : <Receipt className="h-5 w-5" />}
          {thermal ? "Full page (A4)" : "Small printer (58/80 mm)"}
        </Link>
        {canCancel && !cancelling && (
          <Button size="lg" variant="outline" onClick={() => setCancelling(true)}>
            <XCircle className="h-5 w-5" /> Cancel invoice
          </Button>
        )}
      </div>
      {cancelling && (
        <div className="space-y-2 rounded-lg border border-red-200 bg-danger-50 p-3">
          <p className="text-sm">
            An issued invoice can&apos;t be deleted or edited. Cancelling makes a <strong>credit note</strong> against it, which your CA reports. Then bill again if needed.
          </p>
          <label className="block text-sm font-medium" htmlFor="cancel-reason">
            Why? (for your records)
          </label>
          <input
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Wrong service billed"
            className="h-12 w-full rounded-lg border border-border bg-white px-3 text-base"
            maxLength={200}
          />
          {error && <p className="text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <Button size="lg" variant="destructive" disabled={pending} onClick={confirmCancel}>
              {pending ? "Cancelling…" : "Make credit note"}
            </Button>
            <Button size="lg" variant="ghost" disabled={pending} onClick={() => setCancelling(false)}>
              Keep invoice
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
