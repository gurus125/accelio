import Link from "next/link";
import { CalendarCheck, CheckCircle2, Gift, Upload, Wifi } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { FreeMonthPhase, FreeMonthResults } from "@/lib/billing/free-month";
import { FREE_MONTH_DAYS, FREE_MONTH_OUTREACH_CAP } from "@/lib/billing/free-month";
import { formatINR } from "@/lib/utils";
import { StartFreeMonthButton } from "./start-free-month-button";

export interface FreeMonthCardProps {
  phase: FreeMonthPhase;
  day: number | null;
  daysLeft: number | null;
  results: FreeMonthResults | null;
  outreachLeft: number | null;
  starterPrice: string;
  /** Plan buttons (Billing page), or a link to Billing (dashboard). */
  actions?: React.ReactNode;
  /** Ended and back on Free (show "keep reminders" offer). */
  endedOnFree?: boolean;
}

/** The free month, in plain words: start it, what to do first, who came back, keep it. */
export function FreeMonthCard({ phase, day, daysLeft, results, outreachLeft, starterPrice, actions, endedOnFree = false }: FreeMonthCardProps) {
  if (phase === "available") {
    return (
      <Card className="border-success-500/40 bg-success-50/50">
        <CardContent className="space-y-3 p-5">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Gift className="h-5 w-5 text-success-600" /> Try reminders free for one month
          </p>
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>✓ WhatsApp bills and reminders to customers who are due</li>
            <li>✓ Offers, wallet and stamps (everything in Growth)</li>
            <li>✓ The 30 days start only when your first reminder goes out</li>
            <li>✓ No card, no UPI. After the month, billing stays free forever</li>
          </ul>
          <StartFreeMonthButton />
        </CardContent>
      </Card>
    );
  }

  if (phase === "ready") {
    return (
      <Card className="border-success-500/40">
        <CardContent className="space-y-3 p-5">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Gift className="h-5 w-5 text-success-600" /> Your free month is ready
          </p>
          <p className="text-sm text-muted-foreground">
            The {FREE_MONTH_DAYS} days start when your first reminder goes out{daysLeft != null ? ` (within ${daysLeft} days)` : ""}. Do these first so there are customers to remind:
          </p>
          <ol className="space-y-2 text-sm">
            <li>
              <Link href="/customers/import" className="flex min-h-11 items-center gap-2 font-medium text-brand-700 underline">
                <Upload className="h-4 w-4" /> 1. Add your regulars with their last visit date
              </Link>
            </li>
            <li>
              <Link href="/settings" className="flex min-h-11 items-center gap-2 font-medium text-brand-700 underline">
                <Wifi className="h-4 w-4" /> 2. Connect your WhatsApp
              </Link>
            </li>
            <li>
              <Link href="/insights" className="flex min-h-11 items-center gap-2 font-medium text-brand-700 underline">
                <CalendarCheck className="h-4 w-4" /> 3. Send the first reminders (or tap Send on the morning message)
              </Link>
            </li>
          </ol>
        </CardContent>
      </Card>
    );
  }

  if (phase === "active") {
    const ending = (day ?? 0) >= 25;
    return (
      <Card className={ending ? "border-amber-400 bg-amber-50/60" : "border-success-500/40"}>
        <CardContent className="space-y-3 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="flex items-center gap-2 text-lg font-semibold">
              <Gift className="h-5 w-5 text-success-600" /> Free month: day {day} of {FREE_MONTH_DAYS}
            </p>
            <span className="text-sm text-muted-foreground">{daysLeft} days left</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="h-full rounded-full bg-success-500" style={{ width: `${Math.min(100, Math.round(((day ?? 0) / FREE_MONTH_DAYS) * 100))}%` }} />
          </div>
          {results && results.cameBack > 0 ? (
            <p className="flex items-start gap-2 text-base">
              <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-success-600" />
              <span>
                <strong>{results.cameBack} customers came back</strong> after a reminder: {results.names.slice(0, 6).join(", ")}
                {results.names.length > 6 ? ` +${results.names.length - 6}` : ""}. About <strong>{formatINR(results.rupees)}</strong> (estimated).
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {results?.reminded ? `${results.reminded} customers reminded so far. ` : ""}Most come back within 1–2 weeks of a reminder. Names will show here.
            </p>
          )}
          {outreachLeft != null && <p className="text-xs text-muted-foreground">{outreachLeft} of {FREE_MONTH_OUTREACH_CAP} free reminders and offers left.</p>}
          {ending && <p className="font-medium">Keep it going for {starterPrice} a month. Your customers and history stay either way.</p>}
          {actions}
        </CardContent>
      </Card>
    );
  }

  if (endedOnFree) {
    return (
      <Card className="border-amber-400">
        <CardContent className="space-y-2 p-5">
          <p className="text-lg font-semibold">Your free month has ended</p>
          <p className="text-sm text-muted-foreground">
            Billing and all your customers stay free. Reminders have stopped. Turn them back on for {starterPrice} a month.
          </p>
          {actions}
        </CardContent>
      </Card>
    );
  }
  return null;
}
