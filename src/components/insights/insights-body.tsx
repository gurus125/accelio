import Link from "next/link";
import { ArrowRight, BellRing, CalendarDays, HeartHandshake, IndianRupee, Phone, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WEEKDAY_NAMES, bestReminderWeekday, type CustomerInsight } from "@/lib/intelligence/engine";
import { STATUS_LABELS, type ReturnStatus } from "@/lib/intelligence/models";
import type { BusinessInsight } from "@/lib/intelligence/business";
import { cn, formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

const STATUS_ORDER: ReturnStatus[] = ["early", "due_soon", "due", "overdue", "slipping", "lost"];
const STATUS_COLOR: Record<ReturnStatus, string> = {
  early: "bg-slate-300",
  due_soon: "bg-sky-400",
  due: "bg-brand-500",
  overdue: "bg-amber-500",
  slipping: "bg-rose-500",
  lost: "bg-slate-500",
};
const STATUS_BADGE: Record<ReturnStatus, "muted" | "default" | "warning" | "danger" | "success" | "outline"> = {
  early: "muted",
  due_soon: "outline",
  due: "default",
  overdue: "warning",
  slipping: "danger",
  lost: "muted",
};

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

/** The Insights page body: everything Accelio Intelligence found, for the owner. */
export function InsightsBody({ insight }: { insight: BusinessInsight }) {
  const withVisits = insight.customers.filter((c) => c.occasions > 0);
  const slipping = withVisits
    .filter((c) => (c.status === "slipping" || c.status === "overdue") && c.occasions >= 3)
    .sort((a, b) => b.monthlyAtRisk - a.monthlyAtRisk)
    .slice(0, 6);
  const dueThisWeek = withVisits.filter((c) => c.returnThisWeek >= 0.35).length;

  return (
    <>
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={BellRing} label="Remind today" value={String(insight.remindToday.length)} sub={insight.expectedGainToday > 0 ? `≈ ${formatINR(insight.expectedGainToday)} extra` : "nobody due"} />
        <Stat icon={IndianRupee} label="₹ at risk / month" value={formatINR(insight.monthlyAtRisk)} sub="overdue + slipping" tone="warning" />
        <Stat icon={HeartHandshake} label="Regulars still with you" value={pct(insight.retentionScore)} sub="customers with 2+ visits" />
        <Stat icon={CalendarDays} label="Likely this week" value={String(dueThisWeek)} sub="customers expected in" />
      </div>

      <Pulse insight={insight} />

      {/* Who to remind */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base"><T>Who to remind today</T></CardTitle>
          <p className="text-sm text-muted-foreground">
            Ranked by the ₹ a reminder is likely to bring back: how much they spend, how likely they are to still be your
            customer, and whether now is the right moment.
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {insight.remindToday.length === 0 ? (
            <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
              Nobody needs a reminder right now. Customers appear here when they&apos;re due and have agreed to WhatsApp
              messages.
            </p>
          ) : (
            insight.remindToday.slice(0, 10).map((c) => <RemindRow key={c.customer.id} c={c} />)
          )}
          {insight.remindToday.length > 0 && (
            <Link href="/opportunities" className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-brand-700">
              Send reminders from Opportunities <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </CardContent>
      </Card>

      {/* Slipping regulars */}
      {slipping.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base"><T>Regulars slipping away</T></CardTitle>
            <p className="text-sm text-muted-foreground">Customers who came 3+ times and are now late. A personal call often works best.</p>
          </CardHeader>
          <CardContent className="space-y-2">
            {slipping.map((c) => (
              <div key={c.customer.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                <div className="min-w-0">
                  <Link href={`/customers/${c.customer.id}`} className="font-medium hover:underline">
                    {c.customer.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {c.occasions} visits · last {c.daysSince} days ago · {Math.round(c.stillWithUs * 100)}% likely still yours
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">{formatINR(c.monthlyAtRisk)}/mo</span>
                  <a
                    href={`tel:${c.customer.phone}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-success-50 text-success-600"
                    aria-label={`Call ${c.customer.name}`}
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Status mix */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Where your customers are</CardTitle>
        </CardHeader>
        <CardContent>
          <StatusBar counts={insight.statusCounts} />
        </CardContent>
      </Card>

      {/* Learned cycles */}
      {insight.learnedCycles.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">How often your customers really come back</CardTitle>
            <p className="text-sm text-muted-foreground">
              Measured from your own bills once 5+ customers have repeated a service. Accelio uses your salon&apos;s number
              instead of the standard one.
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Service</th>
                  <th className="py-2 font-medium">Standard</th>
                  <th className="py-2 font-medium">Your setting</th>
                  <th className="py-2 font-medium">Your salon</th>
                </tr>
              </thead>
              <tbody>
                {insight.learnedCycles.slice(0, 12).map((l) => (
                  <tr key={l.key} className="border-t border-border">
                    <td className="py-2.5 font-medium">{l.label}</td>
                    <td className="py-2.5 text-muted-foreground">{l.standardDays ? `${l.standardDays} days` : "—"}</td>
                    <td className="py-2.5 text-muted-foreground">{l.ownerDays ? `${l.ownerDays} days` : "—"}</td>
                    <td className="py-2.5">
                      {l.salonDays ? (
                        <span className="font-semibold">{l.salonDays} days</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">learning ({l.customersMeasured}/5 customers)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Staff */}
      {insight.staff.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              <T>Staff</T>
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              &quot;Came back&quot; = customers who returned within their normal time after this person served them.
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Name</th>
                  <th className="py-2 font-medium">Sales (90 days)</th>
                  <th className="py-2 font-medium">Avg bill</th>
                  <th className="py-2 font-medium">Came back</th>
                  <th className="py-2 font-medium">Regulars</th>
                </tr>
              </thead>
              <tbody>
                {insight.staff.map((s) => (
                  <tr key={s.staff} className="border-t border-border">
                    <td className="py-2.5 font-medium">{s.staff}</td>
                    <td className="py-2.5 tabular-nums">{formatINR(s.sales90)}</td>
                    <td className="py-2.5 tabular-nums">{s.averageTicket ? formatINR(s.averageTicket) : "—"}</td>
                    <td className="py-2.5">
                      {s.retention === null ? <span className="text-xs text-muted-foreground">needs more visits</span> : <span className="font-semibold">{pct(s.retention)}</span>}
                    </td>
                    <td className="py-2.5 tabular-nums">{s.regulars}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Weekdays */}
      <Weekdays insight={insight} />

      {/* Pairs */}
      {insight.pairs.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Often done together</CardTitle>
            <p className="text-sm text-muted-foreground">Suggest these at the counter.</p>
          </CardHeader>
          <CardContent className="space-y-2">
            {insight.pairs.slice(0, 6).map((p) => (
              <div key={`${p.from}-${p.to}`} className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
                <span>
                  {p.fromLabel} → <span className="font-medium">{p.toLabel}</span>
                </span>
                <span className="text-xs text-muted-foreground">{Math.round(p.share * 100)}% of the time</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <p className="px-1 text-xs text-muted-foreground">
        How this works: Accelio learns each customer&apos;s rhythm per service from their bills, compares it with what is
        normal in your salon, and estimates how likely they are to still be your customer. Expected ₹ uses a reminder
        effect of {Math.round(insight.upliftUsed * 100)}%
        {insight.upliftMeasured ? ", measured from your own hold-back group." : " (a starting estimate until your Money back report has enough data)."}{" "}
        All ₹ figures are estimates.
      </p>
    </>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: typeof BellRing;
  label: string;
  value: string;
  sub: string;
  tone?: "warning";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className={cn("mb-2 flex h-8 w-8 items-center justify-center rounded-lg", tone === "warning" ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700")}>
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        <p className="text-[11px] text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );
}

function RemindRow({ c }: { c: CustomerInsight }) {
  const best = bestReminderWeekday(c);
  const status = c.focus?.status ?? c.status;
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/customers/${c.customer.id}`} className="font-medium hover:underline">
              {c.customer.name}
            </Link>
            {status && <Badge variant={STATUS_BADGE[status]}>{STATUS_LABELS[status]}</Badge>}
            {c.focus && c.focus.key !== "general" && <span className="text-xs text-muted-foreground">{c.focus.label}</span>}
          </div>
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {c.reasons.slice(0, 3).map((r) => (
              <li key={r}>• {r}</li>
            ))}
            {best !== null && <li>• Best day to message: {WEEKDAY_NAMES[best]}</li>}
          </ul>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold tabular-nums text-success-600">≈ {formatINR(c.reminderGain)}</p>
          <p className="text-[11px] text-muted-foreground">expected</p>
        </div>
      </div>
    </div>
  );
}

function StatusBar({ counts }: { counts: Record<ReturnStatus, number> }) {
  const total = STATUS_ORDER.reduce((a, s) => a + counts[s], 0);
  if (total === 0) return <p className="text-sm text-muted-foreground">No customers with visits yet.</p>;
  return (
    <div className="space-y-3">
      <div className="flex h-4 overflow-hidden rounded-full bg-muted">
        {STATUS_ORDER.map((s) =>
          counts[s] > 0 ? <div key={s} className={STATUS_COLOR[s]} style={{ width: `${(counts[s] / total) * 100}%` }} title={`${STATUS_LABELS[s]}: ${counts[s]}`} /> : null
        )}
      </div>
      <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {STATUS_ORDER.map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_COLOR[s])} />
            <span className="text-muted-foreground">{STATUS_LABELS[s]}</span>
            <span className="ml-auto font-semibold tabular-nums">{counts[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pulse({ insight }: { insight: BusinessInsight }) {
  const p = insight.pulse;
  const items = [
    p.changePct !== null && {
      key: "today",
      up: p.changePct >= 0,
      text: `Yesterday ${formatINR(p.daySales)} vs usual ${formatINR(p.usualSales ?? 0)} for a ${WEEKDAY_NAMES[new Date(`${p.day}T12:00:00Z`).getUTCDay()]}`,
      change: p.changePct,
    },
    p.change7Pct !== null && {
      key: "week",
      up: p.change7Pct >= 0,
      text: `Last 7 days ${formatINR(p.last7Sales)} vs your usual week ${formatINR(p.usual7Sales ?? 0)}`,
      change: p.change7Pct,
    },
  ].filter(Boolean) as { key: string; up: boolean; text: string; change: number }[];

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Sales trends appear after a few weeks of bills.</p>}
        {items.map((i) => (
          <div key={i.key} className="flex items-center gap-3 text-sm">
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", i.up ? "bg-success-50 text-success-600" : "bg-danger-50 text-danger-600")}>
              {i.up ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            </span>
            <span className="flex-1">{i.text}</span>
            <span className={cn("font-semibold tabular-nums", i.up ? "text-success-600" : "text-danger-600")}>
              {i.change >= 0 ? "+" : ""}
              {Math.round(i.change * 100)}%
            </span>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          Last 30 days: {p.newCustomers30} new and {p.returningCustomers30} returning customers.
        </p>
      </CardContent>
    </Card>
  );
}

function Weekdays({ insight }: { insight: BusinessInsight }) {
  const max = Math.max(1, ...insight.weekdays.map((w) => w.averageSales));
  const slow = new Set(insight.slowDays.map((d) => d.weekday));
  if (insight.weekdays.every((w) => w.averageSales === 0)) return null;
  // Monday first, the way shops think about the week.
  const order = [1, 2, 3, 4, 5, 6, 0].map((wd) => insight.weekdays[wd]);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Your week (last 12 weeks)</CardTitle>
        {insight.slowDays.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Slowest: {insight.slowDays.map((d) => d.name).join(" and ")}. Send an offer to customers who are due anyway.
          </p>
        )}
      </CardHeader>
      <CardContent>
        <div className="flex h-36 items-end gap-2">
          {order.map((w) => (
            <div key={w.weekday} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] tabular-nums text-muted-foreground">{w.averageSales > 0 ? `₹${Math.round(w.averageSales / 100) / 10}k` : ""}</span>
              <div
                className={cn("w-full rounded-t-md", slow.has(w.weekday) ? "bg-amber-400" : "bg-brand-400")}
                style={{ height: `${Math.max(4, (w.averageSales / max) * 100)}px` }}
              />
              <span className="text-xs text-muted-foreground">{w.name.slice(0, 3)}</span>
            </div>
          ))}
        </div>
        {insight.slowDays.length > 0 && (
          <Link href="/fill-slow-day" className="mt-3 flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-brand-700">
            Fill my slow day <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
