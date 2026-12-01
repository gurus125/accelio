"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { answerTodaysDigest } from "@/lib/owner/actions";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

export interface TodaysDigest {
  status: "sending" | "sent" | "skipped" | "failed";
  dueCount: number;
  estimated: number;
  approvedAt: string | null;
  declinedAt: string | null;
  processedAt: string | null;
  processedCount: number | null;
  detail: string | null;
}

/** Dashboard — today's morning digest (Milestone 5): the same "Send
 * reminders / Not today" choice as on WhatsApp, for an owner at the shop. */
export function OwnerDigestCard({ digest }: { digest: TodaysDigest | null }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const answer = async (a: "send" | "skip") => {
    setBusy(true);
    setError(null);
    const r = await answerTodaysDigest(a);
    setBusy(false);
    if (r.error !== undefined) setError(r.error);
    else router.refresh();
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-white p-4">
      <div className="flex items-center gap-2">
        <MessageCircle className="h-5 w-5 text-success-600" />
        <h2 className="font-semibold"><T>{"Today's reminders"}</T></h2>
      </div>
      <InlineError message={error} />
      {!digest ? (
        <p className="text-sm text-muted-foreground">
          Your morning WhatsApp digest arrives between 9 and 11am with the customers due today.
        </p>
      ) : digest.status === "sending" ? (
        <p className="text-sm text-muted-foreground">Today&apos;s digest is being sent to your WhatsApp now.</p>
      ) : digest.status !== "sent" ? (
        <p className="text-sm text-muted-foreground">{digest.detail ?? "No digest today."}</p>
      ) : (
        <>
          <p className="text-sm">
            <span className="font-semibold">{digest.dueCount}</span> customers due today, worth about{" "}
            <span className="font-semibold">{formatINR(digest.estimated)}</span>.
          </p>
          {digest.declinedAt ? (
            <p className="text-sm text-muted-foreground">You chose not to send reminders today.</p>
          ) : digest.processedAt ? (
            <p className="text-sm text-success-600">✓ Reminders sent to {digest.processedCount ?? 0} customers.</p>
          ) : digest.approvedAt ? (
            <p className="text-sm text-muted-foreground">Approved — sending in the next few minutes…</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button className="h-12" disabled={busy} onClick={() => answer("send")}>
                Send reminders
              </Button>
              <Button variant="secondary" className="h-12" disabled={busy} onClick={() => answer("skip")}>
                Not today
              </Button>
            </div>
          )}
        </>
      )}
      <Link href="/fill-slow-day" className="inline-flex min-h-11 items-center text-sm font-medium text-brand-600">
        Fill my slow day →
      </Link>
    </div>
  );
}
