"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, ShieldCheck, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WhatsappBubble } from "@/components/whatsapp-bubble";
import { formatINR } from "@/lib/utils";
import { OFFER_TYPE_LABELS, offerMessagePreview, type OfferLanguage, type OfferPlan } from "@/lib/offers/planner";
import { SEGMENT_LABELS } from "@/lib/intelligence/signals";
import { prepareSmartOffer } from "@/lib/offers/actions";

const CONFIDENCE: Record<OfferPlan["confidence"], { label: string; variant: "success" | "warning" | "muted" }> = {
  high: { label: "Measured in your salon", variant: "success" },
  medium: { label: "Good estimate", variant: "warning" },
  low: { label: "Early estimate", variant: "muted" },
};

function day(d: string): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** One recommended offer: who, what, ₹ after the discount, why — and one tap to prepare it. */
export function OfferCard({
  plan,
  rank,
  canPrepare,
  salonName,
  language,
  planAllowsSending = true,
}: {
  plan: OfferPlan;
  rank: number;
  canPrepare: boolean;
  salonName: string;
  language: OfferLanguage;
  /** False on the Free plan: the plan is shown, sending needs Starter or Growth. */
  planAllowsSending?: boolean;
}) {
  const router = useRouter();
  const [percent, setPercent] = React.useState(plan.mechanic.percent);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const option = plan.options.find((o) => o.percent === percent) ?? plan.options[0];
  const e = option.expected;
  const offerLine = option.offerText ?? plan.offerText;
  const label = OFFER_TYPE_LABELS[plan.type];

  const prepare = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await prepareSmartOffer(plan.key, percent);
      if ("error" in r && r.error) {
        setError(r.error);
        return;
      }
      if ("campaignId" in r) router.push(`/campaigns/${r.campaignId}`);
    } catch {
      setError("Couldn't prepare the offer. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id={plan.key} className="scroll-mt-24 overflow-hidden">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
              #{rank} · {label.en} <span className="font-normal normal-case text-muted-foreground">/ {label.hi}</span>
            </p>
            <h2 className="mt-0.5 text-lg font-bold leading-snug">{plan.title}</h2>
            <p className="text-sm text-muted-foreground" lang="hi">
              {plan.titleHi}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-2xl font-extrabold text-success-600">{formatINR(e.net)}</p>
            <p className="text-[11px] text-muted-foreground">est. after discount</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Users className="h-4 w-4 text-muted-foreground" />
          <span>{plan.audience}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {plan.segments.slice(0, 4).map((s) => (
            <Badge key={s.segment} variant="outline">
              {s.segment === "other" ? "Other" : SEGMENT_LABELS[s.segment].label}: {s.count}
            </Badge>
          ))}
          <Badge variant={CONFIDENCE[plan.confidence].variant}>{CONFIDENCE[plan.confidence].label}</Badge>
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">
            WhatsApp message · sent {day(plan.sendOn)}
            {plan.sendHour != null ? ` around ${plan.sendHour > 12 ? plan.sendHour - 12 : plan.sendHour} ${plan.sendHour >= 12 ? "pm" : "am"}` : ""} · valid till {day(plan.validTo)}
          </p>
          <WhatsappBubble message={offerMessagePreview(offerLine, language, salonName)} />
        </div>

        {plan.options.length > 1 && (
          <div>
            <p className="mb-1.5 text-sm font-medium">Discount</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Discount">
              {plan.options.map((o) => (
                <button
                  key={o.percent}
                  type="button"
                  role="radio"
                  aria-checked={o.percent === percent}
                  onClick={() => setPercent(o.percent)}
                  className={`min-h-11 rounded-xl border px-3 py-1.5 text-left text-sm ${o.percent === percent ? "border-brand-500 bg-brand-50" : "border-border bg-white"}`}
                >
                  <span className="font-semibold">{o.percent}%</span>
                  {o.recommended && <span className="ml-1 text-[11px] font-semibold text-success-600">smallest that works</span>}
                  <span className="block text-xs text-muted-foreground">{formatINR(o.expected.net)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-lg bg-muted/50 p-2">
            <dt className="text-xs text-muted-foreground">Extra visits</dt>
            <dd className="font-semibold">≈ {e.extraVisits}</dd>
          </div>
          <div className="rounded-lg bg-muted/50 p-2">
            <dt className="text-xs text-muted-foreground">Extra sales</dt>
            <dd className="font-semibold">{formatINR(e.extraSales)}</dd>
          </div>
          <div className="rounded-lg bg-muted/50 p-2">
            <dt className="text-xs text-muted-foreground">Discount to people coming anyway</dt>
            <dd className="font-semibold text-danger-600">−{formatINR(e.discountCost)}</dd>
          </div>
          <div className="rounded-lg bg-muted/50 p-2">
            <dt className="text-xs text-muted-foreground">WhatsApp ({e.messaged} msgs)</dt>
            <dd className="font-semibold text-danger-600">−{formatINR(e.messageCost)}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">
          Likely range {formatINR(e.low)} to {formatINR(e.high)}.{e.cashUpfront ? ` Cash paid up front for packs: about ${formatINR(e.cashUpfront)}.` : ""}
        </p>

        <details className="rounded-xl border border-border p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-brand-700">Why this offer, and why these people</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {plan.why.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          {plan.guardrails.length > 0 && (
            <div className="mt-3 rounded-lg bg-success-50/60 p-2">
              <p className="flex items-center gap-1 font-semibold text-success-600">
                <ShieldCheck className="h-4 w-4" /> Left out on purpose
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {plan.guardrails.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-3 font-medium">Who ({plan.customerIds.length})</p>
          <p className="text-muted-foreground">
            {plan.sampleNames.join(", ")}
            {plan.customerIds.length > plan.sampleNames.length ? ` and ${plan.customerIds.length - plan.sampleNames.length} more` : ""}
          </p>
        </details>

        {error && (
          <p role="alert" className="rounded-lg bg-danger-50 p-2 text-sm text-danger-600">
            {error}
          </p>
        )}
        {canPrepare && !planAllowsSending ? (
          <a href="/billing" className="flex min-h-12 w-full items-center justify-center rounded-xl border border-brand-500 px-4 text-base font-semibold text-brand-700">
            Send offers with Starter or Growth
          </a>
        ) : canPrepare ? (
          <Button className="min-h-12 w-full text-base" onClick={prepare} disabled={busy} aria-busy={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {busy ? "Preparing…" : `Prepare WhatsApp offer (${percent}%)`}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">Only the owner or a manager can prepare offers.</p>
        )}
        <p className="text-center text-xs text-muted-foreground">You review the message and the list before anything is sent.</p>
      </CardContent>
    </Card>
  );
}
