import { BadgeCheck, Check, Clock, IndianRupee, Search, Smartphone, UserRound, WifiOff } from "lucide-react";
import { CountUp } from "@/components/marketing/motion/count-up";
import { delay } from "@/components/marketing/blocks";
import { cn, formatINR } from "@/lib/utils";
import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { DEFAULT_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { daysBetweenDateKeys } from "@/lib/dates";
import type { MoneyBackCounts, MoneyBackEstimate } from "@/lib/proof/money-back";
import type { RhythmExample } from "@/lib/marketing/examples";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** The frame every example sits in, with a label saying what it is. */
export function ExampleFrame({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-3xl border border-border bg-white p-3 shadow-xl shadow-slate-900/5 sm:p-5", className)}>
      <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-800">
        <BadgeCheck className="h-3.5 w-3.5" />
        {label}
      </p>
      {children}
    </div>
  );
}

/* ----------------------------- The 8-second bill -------------------------- */

const BILL_STEPS = [
  { icon: Search, at: 0, title: "Type 4 digits", sub: "4471 finds Rohit Das", hi: "फ़ोन के 4 अंक" },
  { icon: UserRound, at: 0.25, title: "Tap his name", sub: "Last visit 27 days ago · usual: Haircut + Beard trim", hi: "ग्राहक का कार्ड" },
  { icon: Check, at: 0.5, title: "Tap the usual", sub: "Haircut ₹200 · Beard trim ₹100 · Sonu", hi: "रोज़ वाली सर्विस" },
  { icon: IndianRupee, at: 0.75, title: "UPI, Save", sub: "₹300 · the QR shows the amount", hi: "पेमेंट और सेव" },
];

/**
 * A regular's bill, step by step. The bar fills in exactly the target
 * time, so the reader feels how long 8 seconds is.
 */
export function BillTimeline() {
  const seconds = BILL_TARGET_SECONDS.repeat;
  return (
    <ExampleFrame label="Example bill">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-semibold">
          <Smartphone className="h-4 w-4 text-brand-600" /> Billing counter
        </span>
        <span className="flex items-center gap-1 text-muted-foreground">
          <Clock className="h-3.5 w-3.5" /> target: {seconds} seconds
        </span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted">
        <div className="mv-bar mv-steady h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500" style={{ ["--t" as string]: `${seconds}s` }} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">This bar takes {seconds} seconds to fill. That is the whole bill.</p>
      <ol className="mt-4 space-y-2.5">
        {BILL_STEPS.map((s) => (
          <li key={s.title} className="mv-up flex items-start gap-3 rounded-2xl border border-border bg-muted/30 p-3" style={{ ["--d" as string]: `${Math.round(s.at * seconds * 1000)}ms` }}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 shadow-sm">
              <s.icon className="h-4 w-4" />
            </span>
            <span>
              <span className="block font-semibold leading-tight">
                {s.title}{" "}
                <span className="text-xs font-normal text-muted-foreground" lang="hi">
                  · {s.hi}
                </span>
              </span>
              <span className="block text-sm text-muted-foreground">{s.sub}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mv-pop mt-3 flex items-center justify-center gap-2 rounded-2xl bg-success-50 py-3 text-base font-semibold text-success-600" style={{ ["--d" as string]: `${seconds * 1000}ms` }}>
        <Check className="h-5 w-5" strokeWidth={3} /> Saved · सेव हो गया
      </p>
    </ExampleFrame>
  );
}

/** "No internet" strip for the offline section. */
export function OfflineStrip() {
  return (
    <ExampleFrame label="Example screen">
      <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
        <WifiOff className="h-4 w-4" /> No internet. Keep billing. · इंटरनेट नहीं है, बिल बनाते रहें
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {[
          ["11:42 am", "Rohit Das · Haircut + Beard trim", "₹300", "On this phone"],
          ["11:58 am", "Guest · Haircut", "₹200", "On this phone"],
          ["12:10 pm", "Ananya Sen · Hair spa", "₹900", "On this phone"],
        ].map(([time, who, amount, state], i) => (
          <li key={time} className="mv-up flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2" style={delay(i, 160)}>
            <span>
              <span className="block font-medium">{who}</span>
              <span className="block text-xs text-muted-foreground">
                {time} · {state}
              </span>
            </span>
            <span className="font-semibold tabular-nums">{amount}</span>
          </li>
        ))}
      </ul>
      <p className="mv-pop mt-3 rounded-xl bg-success-50 px-3 py-2 text-sm font-medium text-success-600" style={delay(4, 200)}>
        Internet is back: 3 bills sent, each with the time it was really made.
      </p>
    </ExampleFrame>
  );
}

/* ---------------------------- One customer's rhythm ----------------------- */

/** A customer's visits on a line, the gaps between them, and when Accelio expects them next. */
export function RhythmChart({ example }: { example: RhythmExample }) {
  const start = example.visits[0].date;
  const total = Math.max(1, daysBetweenDateKeys(start, example.nextTo) + 6);
  const at = (d: string) => (daysBetweenDateKeys(start, d) / total) * 100;
  const windowLeft = at(example.nextFrom);
  const windowWidth = Math.max(4, at(example.nextTo) - windowLeft);
  return (
    <ExampleFrame label="Sample salon · Accelio's real workings">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-semibold">{example.name}</p>
        <p className="text-sm text-muted-foreground">
          comes every <strong className="text-foreground">{example.usualGap} days</strong> (usually {example.low} to {example.high})
        </p>
      </div>
      <div className="relative mt-9 h-16" role="img" aria-label={`${example.visits.length} visits about ${example.usualGap} days apart; next visit ${example.nextLabel}`}>
        <div className="absolute left-0 right-0 top-3 h-0.5 rounded-full bg-border" />
        {/* The window Accelio expects the next visit in. */}
        <div className="mv-pop absolute top-0 h-7 rounded-lg border border-dashed border-emerald-500 bg-emerald-50" style={{ left: `${windowLeft}%`, width: `${windowWidth}%`, ...delay(example.visits.length + 1, 180) }} />
        {example.visits.map((v, i) => (
          <div key={v.date} className="absolute top-0" style={{ left: `${at(v.date)}%` }}>
            {v.gap != null && (
              <span className="mv-up absolute -top-6 right-2 whitespace-nowrap text-[11px] font-medium text-muted-foreground" style={delay(i, 180)}>
                {v.gap} days
              </span>
            )}
            <span className="mv-pop absolute -left-2 top-1 block h-4 w-4 rounded-full border-2 border-white bg-brand-600 shadow" style={delay(i, 180)} />
            <span className={cn("absolute top-8 -translate-x-1/2 whitespace-nowrap text-[11px] text-muted-foreground", i % 2 ? "hidden sm:block" : "")}>{shortDay(v.date)}</span>
          </div>
        ))}
        {/* Today */}
        <div className="absolute top-0 h-7 w-0.5 bg-rose-500" style={{ left: `${at(example.today)}%` }}>
          <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-rose-600">today</span>
        </div>
      </div>
      <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
        Next visit: {example.nextLabel} · last came {example.daysSince} days ago
      </p>
      <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
        {example.reasons.map((r) => (
          <li key={r} className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" /> {r}
          </li>
        ))}
      </ul>
    </ExampleFrame>
  );
}

/* --------------------------- Reminded vs kept aside ----------------------- */

/** Ten due customers as dots: most reminded, a few kept aside on purpose. */
export function HoldbackDots({ total = 20 }: { total?: number }) {
  const aside = Math.round((total * DEFAULT_HOLDOUT_PERCENT) / 100);
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="img" aria-label={`${total} customers due: ${total - aside} reminded, ${aside} kept aside`}>
        {Array.from({ length: total }, (_, i) => {
          const kept = i % Math.round(total / aside) === Math.round(total / aside) - 1;
          return (
            <span
              key={i}
              className={cn("mv-pop flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold", kept ? "border-2 border-dashed border-slate-400 bg-white text-slate-500" : "bg-emerald-500 text-white")}
              style={delay(i, 60)}
            >
              {kept ? "–" : "✓"}
            </span>
          );
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-emerald-500" /> Reminded on WhatsApp ({total - aside})
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full border-2 border-dashed border-slate-400" /> Kept aside, picked at random ({aside})
        </span>
      </p>
    </div>
  );
}

/** The money-back sum, shown the way the report shows it. Numbers come from the real calculation. */
export function MoneyBackSum({ counts, estimate }: { counts: MoneyBackCounts; estimate: MoneyBackEstimate }) {
  const rows = [
    { label: "Reminded", n: counts.messaged_count, back: counts.messaged_returned, rate: estimate.messagedRate ?? 0, tone: "bg-emerald-500" },
    { label: "Kept aside", n: counts.held_back_count, back: counts.held_back_returned, rate: estimate.heldBackRate ?? 0, tone: "bg-slate-400" },
  ];
  const extra = Math.round(estimate.recoveredCustomers ?? 0);
  return (
    <ExampleFrame label="Example month · the real sum">
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={r.label}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">
                {r.label} <span className="font-normal text-muted-foreground">· {r.n} customers</span>
              </span>
              <span className="tabular-nums">
                {r.back} came back · <strong>{pct(r.rate)}</strong>
              </span>
            </div>
            <div className="mt-1 h-4 overflow-hidden rounded-full bg-muted">
              <div className={cn("mv-bar h-full rounded-full", r.tone)} style={{ width: `${Math.round(r.rate * 100)}%`, ...delay(i, 250) }} />
            </div>
          </div>
        ))}
      </div>
      <ol className="mt-5 space-y-2 text-sm">
        <li className="mv-up flex items-start gap-3" style={delay(3, 250)}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">1</span>
          <span>
            {pct(estimate.messagedRate ?? 0)} − {pct(estimate.heldBackRate ?? 0)} = <strong>about {Math.round(estimate.upliftPoints ?? 0)} points</strong> more came back because they were reminded.
          </span>
        </li>
        <li className="mv-up flex items-start gap-3" style={delay(4, 250)}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">2</span>
          <span>
            That share of {counts.messaged_count} reminded = <strong>{extra} customers</strong> who would not have come.
          </span>
        </li>
        <li className="mv-up flex items-start gap-3" style={delay(5, 250)}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">3</span>
          <span>
            {extra} × {formatINR(estimate.averageReturnValue ?? 0)} (their average bill on return) =
          </span>
        </li>
      </ol>
      <p className="mv-pop mt-4 rounded-2xl bg-success-50 px-4 py-4 text-center" style={delay(6, 250)}>
        <span className="block text-3xl font-semibold tracking-tight text-success-600">
          <CountUp to={estimate.recoveredAmount ?? 0} prefix="₹" />
        </span>
        <span className="block text-sm font-medium text-success-600">brought back by reminders (estimated)</span>
      </p>
    </ExampleFrame>
  );
}

/* ------------------------------ Small pieces ------------------------------ */

/** Who to remind today, from the engine's own list. */
export function DueList({ rows }: { rows: { name: string; status: string; reason: string; worth: number }[] }) {
  const label: Record<string, string> = { due: "Due", due_soon: "Due soon", overdue: "Overdue", slipping: "Slipping away", lost: "Lost", early: "Not yet" };
  return (
    <ExampleFrame label="Sample salon · Accelio's real workings">
      <p className="text-sm font-semibold">Remind today · आज याद दिलाएँ</p>
      <ul className="mt-3 space-y-2">
        {rows.map((r, i) => (
          <li key={r.name} className="mv-up rounded-2xl border border-border p-3" style={delay(i, 140)}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{r.name}</span>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">{label[r.status] ?? r.status}</span>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{r.reason}</p>
            <p className="mt-1 text-xs text-muted-foreground">A visit is worth about {formatINR(r.worth)}</p>
          </li>
        ))}
      </ul>
    </ExampleFrame>
  );
}

/** Bars that rise: an example day-end report. */
export function DayReportMock() {
  const staff = [
    { name: "Sonu", amount: 3100 },
    { name: "Raju", amount: 2450 },
    { name: "Imran", amount: 1900 },
  ];
  const max = Math.max(...staff.map((s) => s.amount));
  const total = staff.reduce((a, s) => a + s.amount, 0);
  const pay = [
    { label: "Cash", amount: 2950, tone: "bg-emerald-500" },
    { label: "UPI", amount: 3900, tone: "bg-brand-500" },
    { label: "Card", amount: 600, tone: "bg-amber-500" },
  ];
  return (
    <ExampleFrame label="Example day report">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Today&apos;s sales · आज की बिक्री</p>
          <p className="text-3xl font-semibold tracking-tight">
            <CountUp to={total} prefix="₹" />
          </p>
        </div>
        <p className="text-right text-sm text-muted-foreground">
          24 bills
          <br />5 first bills · 19 returning
        </p>
      </div>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-muted">
        {pay.map((p, i) => (
          <span key={p.label} className={cn("mv-bar h-full", p.tone)} style={{ width: `${(p.amount / total) * 100}%`, ...delay(i, 200) }} />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {pay.map((p) => (
          <span key={p.label} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-full", p.tone)} /> {p.label} {formatINR(p.amount)}
          </span>
        ))}
      </p>
      <p className="mt-4 text-sm font-semibold">Sales per staff</p>
      <ul className="mt-2 space-y-2">
        {staff.map((s, i) => (
          <li key={s.name} className="flex items-center gap-3 text-sm">
            <span className="w-14 shrink-0 text-muted-foreground">{s.name}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
              <span className="mv-bar block h-full rounded-full bg-brand-500" style={{ width: `${(s.amount / max) * 100}%`, ...delay(i + 3, 200) }} />
            </span>
            <span className="w-16 shrink-0 text-right tabular-nums">{formatINR(s.amount)}</span>
          </li>
        ))}
      </ul>
    </ExampleFrame>
  );
}

/**
 * A plain two- or three-column comparison. Every column fits on a phone
 * screen (fixed column widths, smaller text): the last column is the one
 * that matters, so it must never be off to the side.
 */
export function CompareTable({ columns, rows }: { columns: string[]; rows: { label: string; cells: (string | boolean)[] }[] }) {
  const labelWidth = columns.length >= 3 ? "34%" : "40%";
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
      <table className="w-full table-fixed text-left text-[13px] leading-snug sm:text-sm">
        <colgroup>
          <col style={{ width: labelWidth }} />
          {columns.map((c) => (
            <col key={c} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border bg-muted/40 align-bottom">
            <th className="px-2.5 py-3 font-semibold sm:px-4" />
            {columns.map((c, i) => (
              <th key={c} scope="col" className={cn("px-2 py-3 font-semibold sm:px-4", i === columns.length - 1 ? "bg-brand-50/60 text-brand-700" : "")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.label} className="mv-up border-b border-border/70 last:border-0" style={delay(i, 70)}>
              <th scope="row" className="px-2.5 py-3 font-medium sm:px-4">
                {r.label}
              </th>
              {r.cells.map((cell, j) => (
                <td key={j} className={cn("break-words px-2 py-3 sm:px-4", j === r.cells.length - 1 ? "bg-brand-50/40 font-medium" : "text-muted-foreground")}>
                  {cell === true ? <Check className="h-5 w-5 text-success-600" strokeWidth={3} aria-label="Yes" /> : cell === false ? <span aria-label="No">—</span> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
