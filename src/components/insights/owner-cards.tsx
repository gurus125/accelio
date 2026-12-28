import { Activity, AlertOctagon, CalendarRange, HeartPulse, Scissors, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Forecast, ForecastTrack, ServiceTrend, UnusualAlert, WeeklyHealth } from "@/lib/intelligence/owner";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
import type { StaffInsight } from "@/lib/intelligence/business";
import { MIN_STAFF_ELIGIBLE } from "@/lib/intelligence/business";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)}%`);

/** "Why?" disclosure for any number. */
export function Why({ children }: { children: React.ReactNode }) {
  return (
    <details className="mt-2 text-xs text-muted-foreground">
      <summary className="-my-3 cursor-pointer py-3 font-medium text-brand-700">Why?</summary>
      <div className="mt-1 space-y-1">{children}</div>
    </details>
  );
}

export function HealthCard({ health }: { health: WeeklyHealth }) {
  const color = health.score == null ? "bg-muted text-muted-foreground" : health.score >= 70 ? "bg-success-50 text-success-600" : health.score >= 50 ? "bg-amber-50 text-amber-700" : "bg-danger-50 text-danger-600";
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <HeartPulse className="h-4 w-4 text-rose-500" /> <T>{"This week's health"}</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex items-center gap-3">
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold ${color}`}>{health.score ?? "—"}</div>
          <div>
            <p className="font-semibold">{health.label}</p>
            <p className="text-muted-foreground">Last 7 days compared with your usual week (the 4 weeks before).</p>
          </div>
        </div>
        <div>
          <p className="font-medium">What changed</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {health.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        {health.parts.length > 0 && (
          <Why>
            {health.parts.map((p) => (
              <p key={p.label}>
                <strong>{p.label}</strong> {p.score}/100: {p.detail}
              </p>
            ))}
            <p>The score weighs sales 30%, regulars still coming 25%, visits, new customers and money at risk 15% each.</p>
          </Why>
        )}
      </CardContent>
    </Card>
  );
}

export function ForecastCard({ forecast, track = null }: { forecast: Forecast; track?: ForecastTrack | null }) {
  const week = forecast.days.slice(0, 7);
  const max = Math.max(1, ...week.map((d) => d.customers));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarRange className="h-4 w-4 text-brand-600" /> <T>Coming days (estimated)</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Next 7 days: about <strong>{forecast.next7.customers}</strong> customers and <strong>{formatINR(forecast.next7.sales)}</strong>. Next 30 days: about{" "}
          {forecast.next30.customers} customers, {formatINR(forecast.next30.sales)} (estimated).
        </p>
        <ul className="space-y-1.5">
          {week.map((d) => (
            <li key={d.date} className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-muted-foreground">{d.weekday.slice(0, 3)} {Number(d.date.slice(8, 10))}</span>
              <span className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.round((d.customers / max) * 100)}%` }} />
              </span>
              <span className="w-28 shrink-0 text-right tabular-nums">
                ~{Math.round(d.customers)} · {d.staffNeeded != null ? `${d.staffNeeded} staff${d.full ? " (all)" : ""}` : formatINR(d.sales)}
              </span>
            </li>
          ))}
        </ul>
        {track && track.checks.length > 0 && (
          <div className="rounded-xl bg-muted/50 p-3">
            <p className="font-medium">How close was it? / पिछला अंदाज़ा कितना सही था</p>
            {track.text && <p className="mt-0.5 text-muted-foreground">{track.text}</p>}
            <ul className="mt-2 space-y-1">
              {track.checks.map((c) => (
                <li key={c.day} className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="text-muted-foreground">
                    Week after {Number(c.day.slice(8, 10))} {MONTHS_SHORT[Number(c.day.slice(5, 7)) - 1]}
                  </span>
                  <span>
                    expected <strong>{c.expectedCustomers}</strong>, came <strong>{c.cameCustomers}</strong>{" "}
                    <span className={Math.abs(c.miss) <= 0.15 ? "text-success-600" : "text-amber-700"}>
                      ({c.miss >= 0 ? "+" : "−"}
                      {Math.round(Math.abs(c.miss) * 100)}%)
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Why>
          {forecast.basis === "pattern" ? (
            <p>
              In your first weeks Accelio hasn&apos;t met most of your regulars yet, so this goes by what your days have looked like so far: the usual number
              for each weekday. It switches to each customer&apos;s own rhythm as it gets to know them.
            </p>
          ) : (
            <p>
              Each customer&apos;s chance of coming on each day, from their own rhythm and how likely they are still yours, plus your usual new customers for
              that weekday.
              {forecast.basis === "blend" ? " While Accelio is still getting to know your regulars, this is mixed with what your days usually look like." : ""}
            </p>
          )}
          {forecast.perStaff != null && (
            <p>
              Staff needed assumes one person handles about {forecast.perStaff} customers a day, as on your normal days lately
              {forecast.team ? `, and is never more than the ${forecast.team} who work on your fuller days. “(all)” marks a day with more customers than your whole team has handled even on its busy days.` : "."}
            </p>
          )}
          <p>A forecast, not a promise: festivals, weather and walk-ins change it.</p>
          <p>
            Every morning Accelio keeps its forecast for the 7 days that follow and later compares it with the customers who came. If it runs low or high for
            several weeks, the next forecasts are corrected half-way.
          </p>
        </Why>
      </CardContent>
    </Card>
  );
}

export function StaffScorecard({ staff }: { staff: StaffInsight[] }) {
  const rows = staff.filter((s) => s.visits90 > 0);
  if (rows.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4 text-brand-600" /> <T>Staff scorecard</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto text-sm">
        <table className="w-full min-w-[36rem] text-left">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1.5 font-medium">Staff</th>
              <th className="py-1.5 font-medium">Sales (90 days)</th>
              <th className="py-1.5 font-medium">Visits</th>
              <th className="py-1.5 font-medium">Average bill</th>
              <th className="py-1.5 font-medium">Customers came back</th>
              <th className="py-1.5 font-medium">Added a service</th>
              <th className="py-1.5 font-medium">Regulars</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.staff} className="border-t border-border">
                <td className="py-2 font-medium">{s.staff}</td>
                <td className="py-2 tabular-nums">{formatINR(Math.round(s.sales90))}</td>
                <td className="py-2">{s.visits90}</td>
                <td className="py-2">{s.averageTicket != null ? formatINR(Math.round(s.averageTicket)) : "—"}</td>
                <td className="py-2">{s.retention != null ? `${pct(s.retention)} (${s.returned}/${s.eligible})` : "Not enough yet"}</td>
                <td className="py-2">{s.addOnRate != null ? pct(s.addOnRate) : "Not enough yet"}</td>
                <td className="py-2">{s.regulars}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Why>
          <p>&quot;Customers came back&quot;: of the customers they served whose normal return time has passed, how many came back in time. Shown after {MIN_STAFF_ELIGIBLE}+ such customers.</p>
          <p>&quot;Added a service&quot;: share of their visits with 2+ services. Shown after 20+ visits, so a new staff member isn&apos;t judged on a handful.</p>
        </Why>
      </CardContent>
    </Card>
  );
}

export function ServiceInsightsCard({ trends }: { trends: ServiceTrend[] }) {
  if (trends.length === 0) return null;
  const badge: Record<ServiceTrend["trend"], { text: string; variant: "success" | "danger" | "muted" | "default" }> = {
    growing: { text: "Growing", variant: "success" },
    fading: { text: "Fading", variant: "danger" },
    steady: { text: "Steady", variant: "muted" },
    new: { text: "New", variant: "default" },
    too_early: { text: "Learning", variant: "muted" },
  };
  const backs = trends.filter((t) => t.bringsBack != null).sort((a, b) => (b.bringsBack ?? 0) - (a.bringsBack ?? 0));
  const prices = trends.filter((t) => t.priceChange);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Scissors className="h-4 w-4 text-brand-600" /> <T>Your services</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ul className="divide-y divide-border">
          {trends.slice(0, 10).map((t) => (
            <li key={t.key} className="flex items-center justify-between gap-2 py-2">
              <span className="font-medium">{t.label}</span>
              <span className="flex items-center gap-2 text-muted-foreground">
                {t.last90} visits in 3 months{t.change != null ? ` (${t.change > 0 ? "+" : ""}${Math.round(t.change * 100)}%)` : ""}
                <Badge variant={badge[t.trend].variant}>{badge[t.trend].text}</Badge>
              </span>
            </li>
          ))}
        </ul>
        {backs.length > 0 && (
          <div>
            <p className="font-medium">Which first visits bring people back</p>
            <p className="text-muted-foreground">
              {backs
                .slice(0, 3)
                .map((t) => `${t.label}: ${pct(t.bringsBack)} came back`)
                .join(" · ")}
              {backs.length > 3 ? ` · lowest: ${backs[backs.length - 1].label} ${pct(backs[backs.length - 1].bringsBack)}` : ""}
            </p>
          </div>
        )}
        {prices.map((t) =>
          t.priceChange ? (
            <p key={`p-${t.key}`} className="rounded-lg bg-muted/60 p-2.5">
              <strong>{t.label}</strong> price went from {formatINR(t.priceChange.from)} to {formatINR(t.priceChange.to)} around {t.priceChange.on}. Visits per week:{" "}
              {t.priceChange.visitsPerWeekBefore} before → {t.priceChange.visitsPerWeekAfter} after.
            </p>
          ) : null
        )}
        <Why>
          <p>Growing/fading compares the last 3 months with the 3 months before (±20%).</p>
          <p>&quot;Came back&quot;: of customers whose first visit included that service (60+ days ago), how many ever returned. Shown after 8+ such customers.</p>
        </Why>
      </CardContent>
    </Card>
  );
}

export function UnusualAlertsCard({ alerts }: { alerts: UnusualAlert[] }) {
  if (alerts.length === 0) return null;
  return (
    <Card className="border-amber-300">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertOctagon className="h-4 w-4 text-amber-600" /> <T>Worth a look</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {alerts.map((a) => (
          <p key={`${a.date}-${a.kind}`}>
            <span className="text-muted-foreground">{a.date}: </span>
            {a.text}
          </p>
        ))}
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Activity className="h-3 w-3" /> Only you (the owner) see this. Compared with the same weekday over the last 8 weeks.
        </p>
      </CardContent>
    </Card>
  );
}
