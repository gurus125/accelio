import Link from "next/link";
import { ArrowRight, Crown, Rocket, Scale3d, UserPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";
import { Why } from "@/components/insights/owner-cards";
import type { GrowthLever, NewCustomerKeeping, SalesBridge, ValueConcentration } from "@/lib/intelligence/levers";

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${formatINR(Math.abs(n))}`;

/** Why sales are up or down this week, split exactly into three reasons. */
export function SalesBridgeCard({ bridge }: { bridge: SalesBridge | null }) {
  if (!bridge) return null;
  const max = Math.max(1, ...bridge.drivers.map((d) => Math.abs(d.amount)));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Scale3d className="h-4 w-4 text-brand-600" /> Why sales moved this week
        </CardTitle>
        <p className="text-sm">{bridge.headline}</p>
        <p className="text-sm text-muted-foreground" lang="hi">
          {bridge.headlineHi}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-baseline justify-between rounded-lg bg-muted/50 p-3 text-sm">
          <span>
            Usual week <strong>{formatINR(bridge.usual)}</strong>
          </span>
          <span className={`whitespace-nowrap font-bold ${bridge.change >= 0 ? "text-success-600" : "text-danger-600"}`}>{signed(bridge.change)}</span>
          <span>
            This week <strong>{formatINR(bridge.week)}</strong>
          </span>
        </div>
        <ul className="space-y-3">
          {bridge.drivers.map((d) => (
            <li key={d.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">
                  {d.label} <span className="text-xs text-muted-foreground">/ {d.labelHi}</span>
                </span>
                <span className={`whitespace-nowrap font-semibold ${d.amount >= 0 ? "text-success-600" : "text-danger-600"}`}>{signed(d.amount)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-muted">
                <div
                  className={`h-2 rounded-full ${d.amount >= 0 ? "bg-success-500" : "bg-danger-500"}`}
                  style={{ width: `${Math.max(3, (Math.abs(d.amount) / max) * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{d.detail}</p>
              {d.amount < 0 && d.fix && (
                <Link href={d.fix.href} className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brand-700">
                  {d.fix.text} <ArrowRight className="h-3 w-3" />
                </Link>
              )}
            </li>
          ))}
        </ul>
        <Why>
          <p>Last 7 complete days against the 4 weeks before, as a weekly average. The three parts add up exactly to the change:</p>
          <p>regulars coming back × usual bill + new customers × usual bill + this week&apos;s visits × change in average bill.</p>
        </Why>
      </CardContent>
    </Card>
  );
}

/** Where the next ₹ a month can come from, sized from the salon's own data. */
export function GrowthLeversCard({ levers, total }: { levers: GrowthLever[]; total: number }) {
  if (levers.length === 0) return null;
  return (
    <Card className="border-brand-200">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Rocket className="h-4 w-4 text-brand-600" /> Where your next ₹ can come from
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Together about <strong className="text-foreground">{formatINR(total)} a month</strong> (estimated, careful numbers), biggest first.
        </p>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2">
          {levers.map((l, i) => (
            <li key={l.key} className="rounded-xl border border-border p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {i + 1}. {l.title}
                  </p>
                  <p className="text-xs text-muted-foreground" lang="hi">
                    {l.titleHi}
                  </p>
                  <p className="mt-1 text-sm">{l.how}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="whitespace-nowrap font-bold text-success-600">+{formatINR(l.monthly)}</p>
                  <p className="text-[11px] text-muted-foreground">a month</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Why>
                  <p>{l.basis}</p>
                </Why>
                <Link href={l.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-700">
                  Start <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/** Of each month's first-timers, how many came back. */
export function KeepingCard({ keeping }: { keeping: NewCustomerKeeping }) {
  if (keeping.months.length < 2) return null;
  const badge =
    keeping.trend === "better" ? { t: "Getting better", v: "success" as const } : keeping.trend === "worse" ? { t: "Getting worse", v: "danger" as const } : { t: "Steady", v: "muted" as const };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-brand-600" /> Keeping new customers
          </span>
          <Badge variant={badge.v}>{badge.t}</Badge>
        </CardTitle>
        {keeping.text && <p className="text-sm">{keeping.text}</p>}
      </CardHeader>
      <CardContent>
        <div className="flex h-32 items-end gap-2" role="img" aria-label="Share of first-timers who came back, by month">
          {keeping.months.map((m) => (
            <div key={m.month} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs font-semibold">{Math.round(m.rate * 100)}%</span>
              <div className="w-full rounded-t-md bg-brand-500" style={{ height: `${Math.max(4, m.rate * 90)}px` }} />
              <span className="text-[11px] text-muted-foreground">{m.label}</span>
            </div>
          ))}
        </div>
        <Why>
          <p>For each month: customers whose first visit was that month, and how many came back at least once. Only months that ended 45+ days ago are shown, so everyone had time to return.</p>
          {keeping.months.map((m) => (
            <p key={m.month}>
              {m.label}: {m.cameBack} of {m.firstTimers}
            </p>
          ))}
        </Why>
      </CardContent>
    </Card>
  );
}

/** How much of the money comes from a few customers. */
export function ConcentrationCard({ value }: { value: ValueConcentration | null }) {
  if (!value) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Crown className="h-4 w-4 text-amber-500" /> Your most valuable customers
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="h-3 overflow-hidden rounded-full bg-muted">
          <div className="h-3 bg-amber-400" style={{ width: `${Math.round(value.topShare * 100)}%` }} />
        </div>
        <p>{value.text}</p>
        {value.topAtRiskNames.length > 0 && (
          <p className="text-muted-foreground">
            Late right now: {value.topAtRiskNames.join(", ")}
            {value.topAtRisk > value.topAtRiskNames.length ? ` and ${value.topAtRisk - value.topAtRiskNames.length} more` : ""}. A call from you works better
            than a discount for these customers.
          </p>
        )}
        <Why>
          <p>All customers with a bill, sorted by what they spent (bills from the last two years); the top 20% and their share of the total.</p>
        </Why>
      </CardContent>
    </Card>
  );
}
