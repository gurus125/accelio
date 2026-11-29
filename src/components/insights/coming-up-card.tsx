"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarHeart, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/inline-error";
import { createSeasonCampaign } from "@/lib/intelligence/actions";
import type { UpcomingMoment } from "@/lib/intelligence/seasons";
import { T } from "@/components/i18n/screen-language";

function formatDay(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

function phaseBadge(m: UpcomingMoment) {
  if (m.phase === "on") return <Badge variant="success">On now</Badge>;
  if (m.phase === "send") return <Badge variant="warning">Send offers now</Badge>;
  return <Badge variant="outline">Start by {formatDay(m.startBy)}</Badge>;
}

/** Accelio Intelligence: festivals and wedding seasons coming up, with a one-tap offer campaign. */
export function ComingUpCard({ moments, offerTip }: { moments: UpcomingMoment[]; offerTip?: string | null }) {
  const [open, setOpen] = React.useState<string | null>(moments.find((m) => m.phase !== "plan")?.key ?? null);
  if (moments.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarHeart className="h-4 w-4 text-rose-500" /> <T>Coming up</T>
        </CardTitle>
        <p className="text-sm text-muted-foreground">Festivals and wedding seasons in Kolkata. Customers book 1–3 weeks ahead, so start early.</p>
      </CardHeader>
      <CardContent className="space-y-2">
        {moments.map((m) => (
          <MomentRow key={m.key} m={m} offerTip={offerTip ?? null} open={open === m.key} onToggle={() => setOpen(open === m.key ? null : m.key)} />
        ))}
      </CardContent>
    </Card>
  );
}

function MomentRow({ m, open, onToggle, offerTip }: { m: UpcomingMoment; open: boolean; onToggle: () => void; offerTip: string | null }) {
  const router = useRouter();
  const [offer, setOffer] = React.useState(m.offer);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    const r = await createSeasonCampaign(m.key, offer);
    setBusy(false);
    if (r.error !== undefined) setError(r.error);
    else router.push(`/campaigns/${r.campaignId}`);
  };

  return (
    <div className="rounded-xl border border-border">
      <button type="button" onClick={onToggle} className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left" aria-expanded={open}>
        <span className="min-w-0">
          <span className="block font-medium">
            {m.name} <span className="font-normal text-muted-foreground">· {m.nameBn}</span>
          </span>
          <span className="block text-xs text-muted-foreground">
            {formatDay(m.date)}
            {m.endDate ? ` – ${formatDay(m.endDate)}` : ""}
            {m.phase === "on" ? "" : ` · in ${m.daysUntil} days`}
            {!m.confirmed && " · date to confirm"}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {phaseBadge(m)}
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-border p-3">
          <p className="text-sm text-muted-foreground">💡 {m.tip}</p>
          <label className="block text-sm">
            <span className="font-medium">
              <T>Offer</T>
            </span>
            <textarea
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              rows={3}
              maxLength={200}
              className="mt-1 w-full rounded-lg border border-border p-2.5 text-sm"
            />
            <span className="text-xs text-muted-foreground">Goes into your approved offer template. You review the campaign before anything is sent.</span>
          </label>
          {offerTip && <p className="rounded-lg bg-brand-50 p-2.5 text-sm text-brand-800">🎯 {offerTip}</p>}
          <p className="text-xs text-muted-foreground">Customers likely to come this week anyway are left out, so the discount goes to people who need a reason.</p>
          <InlineError message={error} />
          <Button className="min-h-11 w-full sm:w-auto" onClick={create} disabled={busy}>
            {busy ? "Creating…" : "Create offer campaign"}
          </Button>
        </div>
      )}
    </div>
  );
}
