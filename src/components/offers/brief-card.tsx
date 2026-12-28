import Link from "next/link";
import { ArrowRight, Brain, CalendarClock, Clock, Droplets, Gift, IndianRupee, Megaphone, Phone, Scale, Target, TrendingDown, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";
import type { BrainBrief, BriefAction, BriefKind } from "@/lib/intelligence/brain";

const ICON: Record<BriefKind, React.ComponentType<{ className?: string }>> = {
  reminders: Megaphone,
  offer: Gift,
  staff: Users,
  price: Scale,
  target: Target,
  quiet_day: CalendarClock,
  grow: TrendingUp,
  data: Phone,
  sales: TrendingDown,
  leak: Droplets,
};
const URGENCY: Record<BriefAction["urgency"], { label: string; variant: "danger" | "warning" | "muted" }> = {
  today: { label: "Today", variant: "danger" },
  this_week: { label: "This week", variant: "warning" },
  soon: { label: "Soon", variant: "muted" },
};
const CONFIDENCE: Record<BriefAction["confidence"], string> = { high: "Sure", medium: "Fairly sure", low: "Early estimate" };

/**
 * Accelio's brief: the week's best moves, ranked, each with its ₹ and why.
 * `sample` is for the website, where the card shows a made-up salon: the
 * buttons are shown but lead nowhere (a visitor has no app to open).
 */
export function BriefCard({ brief, limit, showAllHref, sample = false }: { brief: BrainBrief; limit?: number; showAllHref?: string; sample?: boolean }) {
  const actions = limit ? brief.actions.slice(0, limit) : brief.actions;
  return (
    <Card className="border-brand-200 bg-gradient-to-b from-brand-50/70 to-white">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Brain className="h-5 w-5 text-brand-600" /> Accelio&apos;s plan for this week
        </CardTitle>
        <p className="text-sm font-medium text-foreground">{brief.headline}</p>
        <p className="text-sm text-muted-foreground" lang="hi">
          {brief.headlineHi}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {actions.length === 0 && <p className="text-sm text-muted-foreground">Nothing needs you right now.</p>}
        <ol className="space-y-2">
          {actions.map((a, i) => {
            const Icon = ICON[a.kind];
            return (
              <li key={a.key} className="rounded-xl border border-border bg-white p-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                    <span className="sr-only">{i + 1}.</span>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="font-semibold leading-snug">{a.title}</p>
                      <Badge variant={URGENCY[a.urgency].variant}>{URGENCY[a.urgency].label}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground" lang="hi">
                      {a.titleHi}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {a.impact != null && a.impact > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-success-600">
                          <IndianRupee className="h-3 w-3" />
                          {formatINR(a.impact).replace("₹", "")} est.
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {a.effort}
                      </span>
                      <span>{CONFIDENCE[a.confidence]}</span>
                    </div>
                    <details className="mt-1 text-xs text-muted-foreground">
                      <summary className="-my-3 cursor-pointer py-3 font-medium text-brand-700">Why?</summary>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {a.why.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    </details>
                  </div>
                  {sample ? (
                    <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-700">
                      <span className="hidden sm:inline">{a.cta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  ) : (
                    <Link
                      href={a.href}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <span className="hidden sm:inline">{a.cta}</span>
                      <ArrowRight className="h-4 w-4" aria-label={a.cta} />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {showAllHref && brief.actions.length > actions.length && (
          <Link href={showAllHref} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-700">
            See the full plan ({brief.actions.length}) <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {!limit && brief.watch.length > 0 && (
          <div className="rounded-xl bg-success-50/60 p-3 text-sm">
            <p className="font-semibold text-success-600">Good to know</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-foreground">
              {brief.watch.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          ₹ figures are estimates from your own bills, after any discount. Accelio checks them against customers it keeps aside, and learns.
        </p>
      </CardContent>
    </Card>
  );
}
