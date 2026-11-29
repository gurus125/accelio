"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { saveOwnerWhatsAppSettings } from "@/lib/owner/actions";
import { formatPhone } from "@/lib/utils";

/** Settings → Your WhatsApp updates (Milestone 5). */
export function OwnerWhatsAppCard({ ownerPhone, digest, summary }: { ownerPhone: string | null; digest: boolean; summary: boolean }) {
  const router = useRouter();
  const [d, setD] = React.useState(digest);
  const [s, setS] = React.useState(summary);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const dirty = d !== digest || s !== summary;

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await saveOwnerWhatsAppSettings({ digest: d, summary: s });
    setBusy(false);
    if (r.error !== undefined) setError(r.error);
    else router.refresh();
  };

  return (
    <div className="space-y-3 text-sm">
      <InlineError message={error} />
      <p className="text-muted-foreground">
        {ownerPhone ? (
          <>Sent to your number {formatPhone(ownerPhone)} (change it in Business profile above).</>
        ) : (
          <>Add your own WhatsApp number in Business profile above to get these.</>
        )}
      </p>
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={d} onChange={(e) => setD(e.target.checked)} />
        <span>
          <span className="font-medium">Morning digest (9–11am)</span>
          <span className="block text-muted-foreground">Customers due today and estimated ₹ — tap &ldquo;Send reminders&rdquo; to message them. / सुबह की रिपोर्ट</span>
        </span>
      </label>
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={s} onChange={(e) => setS(e.target.checked)} />
        <span>
          <span className="font-medium">Evening summary (8–10pm)</span>
          <span className="block text-muted-foreground">Visits, sales and customers who came back after a reminder. / शाम का हिसाब</span>
        </span>
      </label>
      {dirty && (
        <Button className="min-h-11" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      )}
    </div>
  );
}
