import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { InsightsBody } from "@/components/insights/insights-body";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { getBusinessInsight, loadRecentSnapshots, loadTodaySnapshot } from "@/lib/intelligence/queries";
import { createClient } from "@/lib/supabase/server";
import { EngineHealthCard } from "@/components/insights/engine-health-card";
import { SignalsCards } from "@/components/insights/signals-cards";
import { LearningCard } from "@/components/insights/learning-card";
import { ForecastCard, HealthCard, ServiceInsightsCard, StaffScorecard, UnusualAlertsCard } from "@/components/insights/owner-cards";
import { AskBox } from "@/components/insights/ask-box";
import { serviceChangeLines, weeklyHealth, type UnusualAlert } from "@/lib/intelligence/owner";
import { loadUnusualAlerts } from "@/lib/intelligence/owner-queries";
import { monthEndOf, planAllowance, type AllowancePlan } from "@/lib/intelligence/learning";
import { getRemainingWhatsAppMessageQuota } from "@/lib/billing/limits";
import type { InsightSnapshotRow } from "@/lib/intelligence/cache";
import type { BusinessInsight } from "@/lib/intelligence/business";
import { ComingUpCard } from "@/components/insights/coming-up-card";
import { upcomingMoments } from "@/lib/intelligence/seasons";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { BusyHoursCard, MoneyLeaksCard, MonthlyReportLinkCard, TargetCard, WinBackCard } from "@/components/insights/smart-owner-cards";
import { loadWinBackSummary } from "@/lib/intelligence/win-back-queries";
import type { WinBackSummary } from "@/lib/intelligence/win-back";
import { loadBusyHours, loadMoneyLeaks, loadTargetPace } from "@/lib/intelligence/smart-owner-queries";
import { addMonths, monthLabel, monthOf } from "@/lib/intelligence/monthly";
import type { BusyHours } from "@/lib/intelligence/busy-hours";
import type { MoneyLeaks } from "@/lib/intelligence/money-leaks";
import type { TargetPace } from "@/lib/intelligence/monthly";
import { guardPage } from "@/lib/auth/page-guard";
import { listServices } from "@/lib/counter/queries";
import { toPlannerServices } from "@/lib/offers/queries";
import { growthLevers, newCustomerKeeping, salesBridge, simBase, valueConcentration } from "@/lib/intelligence/levers";
import { ConcentrationCard, GrowthLeversCard, KeepingCard, SalesBridgeCard } from "@/components/insights/big-picture-cards";
import { WhatIfCard } from "@/components/insights/what-if-card";
import { MaturityCard } from "@/components/insights/maturity-card";
import { insightForecast, salonMaturity } from "@/lib/intelligence/business";
import { LeaksCard } from "@/components/insights/leaks-card";

export const dynamic = "force-dynamic";

/** Accelio Intelligence for the owner: who to remind, who is slipping, what the salon's data says. */
export default async function InsightsPage() {
  await guardPage("/insights");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar title="Insights" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">Insights need your Supabase project connected.</p>
      </>
    );
  }
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner") redirect("/dashboard");

  let insight: BusinessInsight | null = null;
  let loadError: string | null = null;
  let snapshot: InsightSnapshotRow | null = null;
  let history: InsightSnapshotRow[] = [];
  let allowance: AllowancePlan | null = null;
  let alerts: UnusualAlert[] = [];
  let busy: BusyHours | null = null;
  let leaks: MoneyLeaks | null = null;
  let pace: TargetPace | null = null;
  let winBack: WinBackSummary | null = null;
  let prices = new Map<string, number>();
  try {
    const business = membership.business;
    [insight, alerts, busy, leaks, pace] = await Promise.all([
      getBusinessInsight(business),
      loadUnusualAlerts(business).catch(() => []),
      loadBusyHours(business).catch(() => null),
      loadMoneyLeaks(business).catch(() => null),
      loadTargetPace(business).catch(() => null),
    ]);
    for (const s of toPlannerServices(await listServices(business.id).catch(() => []), business.salon_type ?? null)) {
      const cur = prices.get(s.key);
      if (cur == null || s.price < cur) prices.set(s.key, s.price);
    }
    winBack = insight ? await loadWinBackSummary(business.id, insight).catch(() => null) : null;
    const remaining = await getRemainingWhatsAppMessageQuota(membership.business.id).catch(() => null);
    if (remaining != null && Number.isFinite(remaining)) {
      const todayKey = businessDateKey(new Date(), getBusinessTimeZone(membership.business));
      allowance = planAllowance(
        insight.customers.map((c) => ({ reminderPotential: c.reminderPotential, canMessage: c.customer.canMessage, nextFrom: c.nextVisit?.from ?? null, status: c.status })),
        remaining,
        todayKey,
        monthEndOf(todayKey)
      );
    }
    const supabase = createClient();
    [snapshot, history] = await Promise.all([
      loadTodaySnapshot(supabase, membership.business),
      loadRecentSnapshots(supabase, membership.business.id, 35),
    ]);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Couldn't load insights.";
  }

  const today = businessDateKey(new Date(), getBusinessTimeZone(membership.business));
  // Early in the month, the report people want is last month's.
  const reportMonth = Number(today.slice(8, 10)) <= 5 ? addMonths(monthOf(today), -1) : monthOf(today);
  const moments = upcomingMoments(today, membership.business.salon_type ?? null, 60);
  const firstReturnRate = insight?.salon?.firstReturn?.returnRate ?? null;
  const levers = insight
    ? growthLevers({
        today,
        customers: insight.customers,
        daily: insight.daily ?? [],
        pairs: insight.pairs,
        trends: insight.serviceTrends,
        prices,
        busy,
        measuredUplift: insight.upliftMeasured ? insight.upliftUsed : null,
        firstReturnRate,
      })
    : null;
  const sim = insight ? simBase(insight.daily ?? [], firstReturnRate, insight.customers) : null;

  return (
    <>
      <TopBar title="Insights" subtitle="What your bills say about your customers" />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-8">
        <ComingUpCard moments={moments} offerTip={insight?.learning?.offer?.reason ?? null} />
        {loadError || !insight ? (
          <Card>
            <CardContent className="p-5 text-sm text-danger-600">{loadError ?? "Couldn't load insights."}</CardContent>
          </Card>
        ) : insight.customers.every((c) => c.occasions === 0) ? (
          <EmptyState />
        ) : (
          <>
            <MaturityCard maturity={salonMaturity(insight, today)} />
            <UnusualAlertsCard alerts={alerts} />
            <MoneyLeaksCard leaks={leaks} />
            <TargetCard pace={pace} />
            <SalesBridgeCard bridge={salesBridge(insight.daily ?? [])} />
            {levers && <GrowthLeversCard levers={levers.levers} total={levers.total} />}
            {sim && <WhatIfCard base={sim} />}
            <MonthlyReportLinkCard month={reportMonth} label={monthLabel(reportMonth)} />
            <HealthCard
              health={weeklyHealth({
                daily: insight.daily,
                retentionScore: insight.retentionScore,
                monthlyAtRisk: insight.monthlyAtRisk,
                serviceChanges: serviceChangeLines(insight.serviceTrends),
              })}
            />
            <LeaksCard report={insight.leaks ?? null} />
            <KeepingCard keeping={newCustomerKeeping(insight.customers, today)} />
            <ConcentrationCard value={valueConcentration(insight.customers)} />
            <AskBox />
            <ForecastCard forecast={insightForecast(insight, today)} track={insight.forecastTrack ?? null} />
            {busy && <BusyHoursCard busy={busy} />}
            <InsightsBody insight={insight} />
            <WinBackCard summary={winBack} />
            <StaffScorecard staff={insight.staff} />
            <ServiceInsightsCard trends={insight.serviceTrends} />
            <SignalsCards insight={insight} timeZone={getBusinessTimeZone(membership.business)} />
            <LearningCard learning={insight.learning} allowance={allowance} />
            <EngineHealthCard snapshot={snapshot} history={history} />
            <Card>
              <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm">
                <span className="text-muted-foreground">More detail:</span>
                <Link href="/analytics" className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
                  Analytics
                </Link>
                <Link href="/activity" className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
                  Message activity
                </Link>
                <Link href="/insights/data-check" className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
                  Data check
                </Link>
                <Link href="/reports/gst" className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
                  GST report
                </Link>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  );
}

function EmptyState() {
  return (
    <Card>
      <CardContent className="space-y-3 p-6 text-center">
        <Sparkles className="mx-auto h-8 w-8 text-brand-500" />
        <p className="text-lg font-semibold">Insights start with your first bills</p>
        <p className="text-sm text-muted-foreground">
          Bill customers at the counter or import your customer list. Accelio learns each customer&apos;s rhythm from their
          visits and shows who to remind here.
        </p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <Link href="/counter" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white">
            Make a bill
          </Link>
          <Link href="/customers/import" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold">
            Import customers
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

