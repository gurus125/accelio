import Link from "next/link";
import { Brain } from "lucide-react";
import { Card } from "@/components/ui/card";
import { loadOfferWorkspace } from "@/lib/offers/queries";
import { customerAdvice, type AdviceTone } from "@/lib/intelligence/advice";
import type { CustomerInsight } from "@/lib/intelligence/engine";
import type { BusinessRow } from "@/types/database";

const TONE: Record<AdviceTone, string> = {
  act: "border-brand-200 bg-brand-50/60",
  offer: "border-success-50 bg-success-50/60",
  wait: "border-border bg-muted/40",
  care: "border-amber-200 bg-amber-50/70",
  stop: "border-border bg-muted/40",
  info: "border-border bg-white",
};

/** What Accelio would do about this customer now, and why. Streams in after the page. */
export async function CustomerAdviceCard({ business, insight }: { business: BusinessRow; insight: CustomerInsight }) {
  let plan = null;
  try {
    const ws = await loadOfferWorkspace(business);
    plan = ws.plan.plans.find((p) => p.customerIds.includes(insight.customer.id)) ?? null;
  } catch {
    plan = null;
  }
  const a = customerAdvice(insight, plan);
  return (
    <Card className={`p-5 ${TONE[a.tone]}`}>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-700">
        <Brain className="h-4 w-4" /> Accelio&apos;s advice
      </p>
      <p className="mt-1 font-semibold">{a.headline}</p>
      <p className="text-sm text-muted-foreground" lang="hi">
        {a.headlineHi}
      </p>
      {a.lines.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {a.lines.slice(0, 5).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {a.action && (
        <Link href={a.action.href} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white">
          {a.action.label}
        </Link>
      )}
    </Card>
  );
}

export function CustomerAdvicePlaceholder() {
  return <div className="h-28 animate-pulse rounded-2xl border border-border bg-muted/40" aria-hidden />;
}
