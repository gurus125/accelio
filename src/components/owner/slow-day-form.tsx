"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { createSlowDayCampaign, previewSlowDay } from "@/lib/owner/actions";
import { cn, formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

/** "Fill my slow day" (Milestone 5): pick a day, write an offer, and get a
 * review-ready campaign to every customer due by then. */
export function SlowDayForm({ days }: { days: { key: string; label: string }[] }) {
  const router = useRouter();
  const [day, setDay] = React.useState<string | null>(null);
  const [offer, setOffer] = React.useState("");
  const [preview, setPreview] = React.useState<{ count: number; estimated: number } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!day) return;
    let cancelled = false;
    setPreview(null);
    previewSlowDay(day).then((r) => {
      if (cancelled) return;
      if (r.error !== undefined) setError(r.error);
      else setPreview(r);
    });
    return () => {
      cancelled = true;
    };
  }, [day]);

  const create = async () => {
    if (!day) return;
    setBusy(true);
    setError(null);
    const r = await createSlowDayCampaign(day, offer);
    setBusy(false);
    if (r.error !== undefined) setError(r.error);
    else router.push(`/campaigns/${r.campaignId}`);
  };

  return (
    <div className="space-y-5">
      <InlineError message={error} />
      <section className="space-y-2">
        <h2 className="text-sm font-medium"><T>1. Which day is slow?</T></h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {days.map((d) => (
            <button
              key={d.key}
              onClick={() => setDay(d.key)}
              className={cn("min-h-12 rounded-xl border px-2 text-sm", day === d.key ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-border bg-white")}
            >
              {d.label}
            </button>
          ))}
        </div>
        {day && (
          <p className="text-sm text-muted-foreground" role="status">
            {preview === null
              ? "Counting customers due…"
              : `${preview.count} customers will be due by then (who agreed to WhatsApp), worth about ${formatINR(preview.estimated)}.`}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium"><T>{"2. What's the offer?"}</T></h2>
        <Input className="h-12" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="e.g. 15% off all services" maxLength={200} />
        <p className="text-xs text-muted-foreground">
          Sent with your approved offer template: &ldquo;…has a special offer for you: <em>{offer || "your offer"} on {days.find((d) => d.key === day)?.label ?? "that day"}</em>.&rdquo;
        </p>
      </section>

      <Button className="h-12 w-full" disabled={busy || !day || offer.trim().length < 3 || preview?.count === 0} onClick={create}>
        {busy ? "Creating…" : "Review and send"}
      </Button>
    </div>
  );
}
