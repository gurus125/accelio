import Link from "next/link";
import { CalendarClock, FileBarChart, Flame, RotateCcw, Target, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { T } from "@/components/i18n/screen-language";
import { Why } from "@/components/insights/owner-cards";
import { busyLevel, hourLabel, WEEKDAY_LONG, WEEKDAY_SHORT, type BusyHours } from "@/lib/intelligence/busy-hours";
import type { MoneyLeaks } from "@/lib/intelligence/money-leaks";
import type { TargetPace } from "@/lib/intelligence/monthly";
import type { WinBackSummary } from "@/lib/intelligence/win-back";
import { formatINR } from "@/lib/utils";

const pct = (x: number | null | undefined) => (x == null ? "—" : `${Math.round(x * 100)}%`);

/* ------------------------------- Target ------------------------------- */

export function TargetCard({ pace, compact = false }: { pace: TargetPace | null; compact?: boolean }) {
  if (!pace) {
    if (compact) return null;
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="h-4 w-4 text-brand-600" /> <T>Monthly target</T>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Set a monthly sales target in{" "}
          <Link href="/settings#target" className="font-semibold text-brand-700 hover:underline">
            Settings
          </Link>{" "}
          and Accelio shows each day what you need to reach it.
        </CardContent>
      </Card>
    );
  }
  const width = Math.min(100, pace.pct);
  const bar = pace.status === "reached" || pace.status === "ahead" ? "bg-success-500" : pace.status === "on_track" ? "bg-brand-500" : "bg-amber-500";
  const label = { reached: "Reached", ahead: "Ahead of pace", on_track: "On pace", behind: "Behind pace" }[pace.status];
  const expectedPct = Math.min(100, Math.round((pace.expectedByNow / pace.target) * 100));
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Target className="h-4 w-4 text-brand-600" /> <T>Monthly target</T>
          </span>
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p>
          <strong className="text-lg">{formatINR(pace.done)}</strong> <span className="text-muted-foreground">of {formatINR(pace.target)}</span>
        </p>
        <div className="relative h-3 overflow-hidden rounded-full bg-muted" aria-label={`${pace.pct}% of target`}>
          <span className={`block h-full rounded-full ${bar}`} style={{ width: `${width}%` }} />
          {pace.status !== "reached" && expectedPct > 0 && (
            <span className="absolute top-0 h-full w-0.5 bg-slate-700/60" style={{ left: `${expectedPct}%` }} title="Where a steady pace would be" />
          )}
        </div>
        <p>
          {pace.status === "reached" ? (
            "Target reached. Everything from here is extra."
          ) : (
            <>
              Need <strong>{formatINR(pace.perDay)}</strong> a day for the next {pace.daysLeft} day{pace.daysLeft === 1 ? "" : "s"}.
            </>
          )}
        </p>
        {!compact && (
          <Why>
            <p>{pace.why}</p>
            <p>The line on the bar is where a steady pace would be. Change the target in Settings.</p>
          </Why>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ Busy hours ----------------------------- */

const LEVEL_CLASS = ["bg-slate-100", "bg-brand-100", "bg-brand-300", "bg-brand-500", "bg-brand-700"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function BusyHoursCard({ busy }: { busy: BusyHours }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="h-4 w-4 text-brand-600" /> <T>Busy hours</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!busy.enough ? (
          <p className="text-muted-foreground">{busy.reason} The map shows which hours are full and which are empty, from your bill times.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="border-separate border-spacing-0.5 text-[10px]" aria-label="Bills per hour, by day">
                <thead>
                  <tr>
                    <th />
                    {Array.from({ length: busy.openTo - busy.openFrom }, (_, i) => busy.openFrom + i).map((h) => (
                      <th key={h} className="font-normal text-muted-foreground">
                        {hourLabel(h).split(" ")[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAY_ORDER.map((d) => (
                    <tr key={d}>
                      <th className="pr-1 text-left font-medium">{WEEKDAY_SHORT[d]}</th>
                      {Array.from({ length: busy.openTo - busy.openFrom }, (_, i) => busy.openFrom + i).map((h) => {
                        const v = busy.grid[d][h];
                        return (
                          <td key={h} title={`${WEEKDAY_LONG[d]} ${hourLabel(h)}: about ${v} bills a week`} className={`h-5 w-5 min-w-5 rounded sm:h-6 sm:w-6 ${LEVEL_CLASS[busyLevel(v, busy.peak)]}`} />
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {hourLabel(busy.openFrom)} to {hourLabel(busy.openTo)} ·
              Empty <span className="inline-flex gap-0.5">{LEVEL_CLASS.map((c) => <span key={c} className={`h-3 w-3 rounded ${c}`} />)}</span> Full
            </p>
            {busy.busiest && (
              <p className="flex items-center gap-1">
                <Flame className="h-4 w-4 text-rose-500" /> Busiest: {WEEKDAY_LONG[busy.busiest.weekday]} around {hourLabel(busy.busiest.hour)} (about {busy.busiest.billsPerWeek} bills).
              </p>
            )}
            {busy.quietSlots.length > 0 && (
              <div>
                <p className="font-medium">Quiet slots worth filling</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {busy.quietSlots.map((s) => (
                    <li key={`${s.weekday}-${s.fromHour}`}>{s.text}</li>
                  ))}
                </ul>
                <Link href="/fill-slow-day" className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
                  Send a slow-day offer →
                </Link>
              </div>
            )}
            {busy.quietestDay && busy.quietestDay.vsAveragePct >= 15 && (
              <p>
                Quietest day: <strong>{WEEKDAY_LONG[busy.quietestDay.weekday]}</strong>, about {busy.quietestDay.vsAveragePct}% fewer bills than an average day. A good day for staff to take off.
              </p>
            )}
            <Why>
              <p>
                Average bills per week in each hour, over the last {busy.weeks} weeks ({busy.totalBills} bills), in your time zone. Uploaded visits have no time, so only bills made in Accelio count.
              </p>
              <p>A quiet slot is the emptiest 3 hours of a day, shown when it&apos;s at least half as busy as your busiest hours.</p>
            </Why>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ Money leaks ---------------------------- */

export function MoneyLeaksCard({ leaks }: { leaks: MoneyLeaks | null }) {
  if (!leaks || leaks.staff.length === 0) return null;
  return (
    <Card className={leaks.alerts.length ? "border-amber-300" : undefined}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-4 w-4 text-amber-600" /> <T>Money leaks</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {leaks.alerts.length === 0 ? (
          <p>Nothing unusual this week: discounts and fixed bills look normal for every staff member.</p>
        ) : (
          <ul className="space-y-2">
            {leaks.alerts.map((a) => (
              <li key={`${a.staff}-${a.kind}`} className="rounded-lg bg-amber-50 p-3">
                <p className="font-medium text-amber-900">{a.text}</p>
                <p className="mt-0.5 text-xs text-amber-800">{a.why}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="text-muted-foreground">
                <th className="py-1 pr-2 font-medium">Staff (last 7 days)</th>
                <th className="py-1 pr-2 text-right font-medium">Sales</th>
                <th className="py-1 pr-2 text-right font-medium">Discount</th>
                <th className="py-1 pr-2 text-right font-medium">Usual</th>
                <th className="py-1 text-right font-medium">Fixed bills</th>
              </tr>
            </thead>
            <tbody>
              {leaks.staff.map((s) => (
                <tr key={s.staff} className="border-t border-border">
                  <td className="py-1.5 pr-2">{s.staff}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{formatINR(s.sales)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">
                    {formatINR(s.discount)} <span className="text-muted-foreground">({pct(s.discountShare)})</span>
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums text-muted-foreground">{pct(s.usualDiscountShare)}</td>
                  <td className="py-1.5 text-right tabular-nums">{s.fixedBills}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Why>
          <p>Each staff member&apos;s last 7 days compared with their own 8 weeks before (someone new is compared with the team).</p>
          <p>A bill&apos;s discount counts for the staff member on each line. A fixed (cancelled) bill counts for everyone on it.</p>
          <p>This is a prompt to ask, not proof of anything: a festival offer or a training week can explain it. Only you (the owner) see this.</p>
        </Why>
      </CardContent>
    </Card>
  );
}

/* ---------------------------- Monthly report link --------------------------- */

export function MonthlyReportLinkCard({ month, label }: { month: string; label: string }) {
  return (
    <Link href={`/reports/month?m=${month}`} className="block">
      <Card className="transition hover:border-brand-300">
        <CardContent className="flex min-h-14 items-center gap-3 p-4 text-sm">
          <FileBarChart className="h-5 w-5 shrink-0 text-brand-600" />
          <span className="flex-1">
            <span className="font-semibold">
              <T>Monthly report</T>
            </span>
            <span className="block text-muted-foreground">{label}: sales, customers, ₹ brought back by reminders. Printable.</span>
          </span>
          <span aria-hidden className="text-brand-700">
            →
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

/* ------------------------------- Win-back ------------------------------- */

export function WinBackCard({ summary }: { summary: WinBackSummary | null }) {
  if (!summary || summary.inProgress + summary.cameBack + summary.stopped === 0) return null;
  const items: [string, number, string][] = [
    ["Being won back", summary.inProgress, "1 or 2 tries sent, waiting for the next"],
    ["Came back after an offer", summary.cameBack, "visited after a win-back offer"],
    ["Stopped (3 tries)", summary.stopped, "no more messages until they visit"],
  ];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <RotateCcw className="h-4 w-4 text-brand-600" /> <T>Win-back</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid grid-cols-3 gap-2 text-center">
          {items.map(([label, n, hint]) => (
            <div key={label} className="rounded-lg border border-border p-2" title={hint}>
              <p className="text-xl font-semibold tabular-nums">{n}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
        <Why>
          <p>
            A regular who stops coming gets up to 3 tries: a friendly reminder, then 14+ days later a small offer, then 21+ days later a last offer. After
            that Accelio stops until they visit again. Offers go out only when you tap &ldquo;Send reminders&rdquo; on the morning WhatsApp.
          </p>
          <p>Last 120 days. {summary.offersSent} offers sent. The money-back report compares this with customers held back on purpose.</p>
        </Why>
      </CardContent>
    </Card>
  );
}
