import Link from "next/link";
import { redirect } from "next/navigation";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HoldoutSetting } from "@/components/proof/holdout-setting";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import { REACTIVATION_ATTRIBUTION_DAYS } from "@/lib/analytics/reactivation";
import { estimateMoneyBack, type MoneyBackCounts } from "@/lib/proof/money-back";
import { clampHoldoutPercent } from "@/lib/proof/holdout";
import { cn, formatINR } from "@/lib/utils";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

const RANGES = [
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "90", label: "Last 90 days", days: 90 },
  { key: "365", label: "Last year", days: 365 },
] as const;

const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);

/** Milestone 6 — money-back report (owner only). */
export default async function MoneyBackPage(props: { searchParams: Promise<{ range?: string }> }) {
  const searchParams = await props.searchParams;
  await guardPage("/reports/money-back");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar guide="money-back" title="Money back" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">This report needs your Supabase project connected.</p>
      </>
    );
  }
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner") redirect("/dashboard");
  const business = membership.business;

  const range = RANGES.find((r) => r.key === searchParams.range) ?? RANGES[0];
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(new Date(), timeZone);
  const from = zonedTimeToUtc(addDaysToDateKey(today, 1 - range.days), "00:00", timeZone).toISOString();
  const to = zonedTimeToUtc(addDaysToDateKey(today, 1), "00:00", timeZone).toISOString();

  const { data, error } = await createClient().rpc("money_back_report", {
    p_business_id: business.id,
    p_from: from,
    p_to: to,
    p_attribution_days: REACTIVATION_ATTRIBUTION_DAYS,
  });
  const counts = error ? null : (data as MoneyBackCounts);
  const estimate = counts ? estimateMoneyBack(counts) : null;

  return (
    <>
      <TopBar guide="money-back" title="Money back" />
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 p-4 sm:p-8">
        <div className="flex gap-2 overflow-x-auto" role="tablist">
          {RANGES.map((r) => (
            <Link
              key={r.key}
              href={`/reports/money-back?range=${r.key}`}
              className={cn("min-h-11 shrink-0 rounded-full border px-4 py-2.5 text-sm", r.key === range.key ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-border bg-white")}
            >
              {r.label}
            </Link>
          ))}
        </div>

        {!counts || !estimate ? (
          <p className="text-sm text-muted-foreground">The report isn&apos;t available yet — apply database migration 0024 (see the README).</p>
        ) : (
          <>
            <Card className="p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Estimated ₹ recovered by reminders</p>
              {estimate.recoveredAmount === null ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  Not enough data yet. Once some due customers have been reminded and some held back, Accelio compares how many of
                  each came back.
                </p>
              ) : (
                <>
                  <p className="mt-1 text-3xl font-semibold">{formatINR(estimate.recoveredAmount)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    About {estimate.recoveredCustomers} extra customers came back because of reminders
                    {estimate.averageReturnValue ? `, spending about ${formatINR(estimate.averageReturnValue)} each` : ""}.
                    {" "}
                    <span className="font-medium">Estimated</span> — a comparison with customers who weren&apos;t reminded, not a receipt.
                  </p>
                  {estimate.confidence === "low" && (
                    <p className="mt-2 rounded-lg bg-warning-50 p-2 text-xs text-warning-600">
                      Early numbers: fewer than 20 customers in a group, so this can swing a lot. It gets more reliable every week.
                    </p>
                  )}
                </>
              )}
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Reminded</p>
                <p className="text-2xl font-semibold">{pct(estimate.messagedRate)}</p>
                <p className="text-xs text-muted-foreground">
                  came back · {counts.messaged_returned} of {counts.messaged_count} · {formatINR(Number(counts.messaged_return_amount))}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Held back (not reminded)</p>
                <p className="text-2xl font-semibold">{pct(estimate.heldBackRate)}</p>
                <p className="text-xs text-muted-foreground">
                  came back · {counts.held_back_returned} of {counts.held_back_count} · {formatINR(Number(counts.held_back_return_amount))}
                </p>
              </Card>
            </div>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">How this works</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>
                  When customers become due, {clampHoldoutPercent(business.holdout_percent)}% of them are picked at random and{" "}
                  <strong>not</strong> reminded this time. Everyone else gets a reminder. A customer &ldquo;came back&rdquo; if they visited within{" "}
                  {REACTIVATION_ATTRIBUTION_DAYS} days.
                </p>
                <p>
                  The difference between the two return rates ({estimate.upliftPoints === null ? "—" : `${estimate.upliftPoints} points`}) is what the reminders
                  added. Customers who were due but whose reminder never went out (e.g. you chose &ldquo;Not today&rdquo;:{" "}
                  {counts.not_sent_count}) aren&apos;t counted on either side.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Hold-back group</CardTitle>
              </CardHeader>
              <CardContent>
                <HoldoutSetting percent={clampHoldoutPercent(business.holdout_percent)} />
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
