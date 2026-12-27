import Link from "next/link";
import { BarChart3, CheckCircle2, CircleSlash, HelpCircle, Hourglass, Lightbulb, Microscope, Scale, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";
import { OFFER_TYPE_LABELS, type OfferPlanResult, type PriceAdvice } from "@/lib/offers/planner";
import type { PreparedOffer } from "@/lib/offers/queries";

/** What Accelio looked at before recommending anything. */
export function StudyStrip({ study }: { study: OfferPlanResult["study"] }) {
  const items = [
    { label: "Customers studied", value: study.customers.toLocaleString("en-IN") },
    { label: "Can get WhatsApp", value: study.reachable.toLocaleString("en-IN") },
    { label: "Visits on record", value: study.visits120.toLocaleString("en-IN") },
    { label: "Average bill", value: study.averageTicket != null ? formatINR(study.averageTicket) : "—" },
    { label: "Quietest day", value: study.slowDay ?? "Not clear yet" },
    { label: "Discount that works", value: study.learnedDiscount ?? "Still learning" },
  ];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Microscope className="h-4 w-4 text-brand-600" /> What Accelio studied
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Every customer&apos;s rhythm and spend, your price list, busy and quiet hours, services bought together, services growing or fading, price changes,
          festivals coming up{study.measured ? ", and how your past reminders and offers did against customers kept aside" : ""}.
        </p>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {items.map((i) => (
            <div key={i.label} className="rounded-lg bg-muted/50 p-2">
              <dt className="text-xs text-muted-foreground">{i.label}</dt>
              <dd className="font-semibold">{i.value}</dd>
            </div>
          ))}
        </dl>
        {study.topServices.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Top services: {study.topServices.join(", ")}.</p>}
      </CardContent>
    </Card>
  );
}

const VERDICT: Record<string, { label: string; variant: "success" | "muted" | "warning"; Icon: React.ComponentType<{ className?: string }> }> = {
  worked: { label: "Worked", variant: "success", Icon: CheckCircle2 },
  cost_more: { label: "Cost more than it earned", variant: "warning", Icon: TrendingDown },
  unclear: { label: "Promising, not proven", variant: "muted", Icon: HelpCircle },
  no_effect: { label: "No clear effect", variant: "warning", Icon: CircleSlash },
  too_early: { label: "Running", variant: "muted", Icon: Hourglass },
  too_few: { label: "Too few to judge", variant: "muted", Icon: Hourglass },
};

/** Offers already prepared, with offered vs kept-aside results. */
export function PastOffers({ prepared }: { prepared: PreparedOffer[] }) {
  if (prepared.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="h-4 w-4 text-brand-600" /> Your offers and what they really did
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Each offer is compared with customers kept aside, so you see what the offer itself brought, after the discount and the messages. Accelio only says
          &quot;worked&quot; when the groups are big enough to rule out chance, and it learns from every result.
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {prepared.map((p) => {
          const v = p.result ? VERDICT[p.result.verdict] : null;
          const notSent = p.campaignStatus !== "sending" && p.campaignStatus !== "completed";
          return (
            <div key={p.id} className="rounded-xl border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{p.title}</p>
                {v ? (
                  <Badge variant={v.variant}>
                    <v.Icon className="mr-1 h-3 w-3" />
                    {v.label}
                  </Badge>
                ) : (
                  <Badge variant="muted">{notSent ? "Not sent yet" : "Waiting for results"}</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {OFFER_TYPE_LABELS[p.type].en} · {p.discountPercent > 0 ? `${p.discountPercent}% · ` : ""}
                {new Date(`${p.validFrom}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })} –{" "}
                {new Date(`${p.validTo}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}
                {p.expectedNet != null ? ` · expected ${formatINR(p.expectedNet)}` : ""}
              </p>
              {p.result && <p className="mt-1">{p.result.text}</p>}
              {p.campaignId && (
                <Link href={`/campaigns/${p.campaignId}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700">
                  {notSent ? "Review and send" : "See the campaign"}
                </Link>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function PriceAdviceCard({ advice }: { advice: PriceAdvice[] }) {
  if (advice.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Scale className="h-4 w-4 text-brand-600" /> Your prices
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {advice.map((a) => (
            <li key={a.service}>{a.text}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function SkippedIdeas({ skipped }: { skipped: OfferPlanResult["skipped"] }) {
  if (skipped.length === 0) return null;
  return (
    <details className="rounded-xl border border-border bg-white p-4 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold">
        <Lightbulb className="h-4 w-4 text-amber-500" /> Offers Accelio checked and didn&apos;t recommend ({skipped.length})
      </summary>
      <ul className="mt-2 space-y-1">
        {skipped.map((s, i) => (
          <li key={`${s.type}-${i}`}>
            <strong>{OFFER_TYPE_LABELS[s.type].en}:</strong> {s.reason}
          </li>
        ))}
      </ul>
    </details>
  );
}
