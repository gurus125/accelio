import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CalendarClock, UserX, MessageSquare, Tag, Users, UserCheck, Clock } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { countCustomersByStatus, deriveCustomerStatus } from "@/lib/customers/status";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";
import { getAllOpportunities, getOpportunityCounts } from "@/lib/opportunity-engine";
import { getCustomerById } from "@/lib/mock-data";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser, getCurrentRole } from "@/lib/business/queries";
import { createClient } from "@/lib/supabase/server";
import { OwnerDigestCard, type TodaysDigest } from "@/components/owner/owner-digest-card";
import { TargetCard } from "@/components/insights/smart-owner-cards";
import { loadTargetPace } from "@/lib/intelligence/smart-owner-queries";
import type { OwnerNotificationRow } from "@/types/database";
import { opportunityFromInsight } from "@/lib/opportunities/calculate";
import { getDailyRecommendations } from "@/lib/recommendations/dailyRecommendations";
import { TodaysRecommendations } from "@/components/recommendations/todays-recommendations";
import { listLeadsForBusiness } from "@/lib/leads/queries";
import { buildLeadFollowUps } from "@/lib/leads/priority";
import { MAX_LEAD_FOLLOWUPS_SHOWN } from "@/lib/leads/constants";
import { WebsiteLeadFollowUps } from "@/components/leads/website-lead-follow-ups";
import { AutomationsSummaryCard } from "@/components/automations/automations-summary-card";
import { getAutomationDashboardSummary } from "@/lib/automations/queries";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import { TodayPanel } from "@/components/dashboard/today-panel";
import { getDayEndReport } from "@/lib/counter/queries";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { loadUnusualAlerts } from "@/lib/intelligence/owner-queries";
import { UnusualAlertsCard } from "@/components/insights/owner-cards";
import { RealLosingCard } from "@/components/proof/real-losing-card";
import { GettingStartedCard } from "@/components/help/getting-started-card";
import { FreeMonthCard } from "@/components/billing/free-month-card";
import { VisitDataCard } from "@/components/visits/visit-data-card";
import { lastVisitDataAt } from "@/lib/marketing-mode/server";
import { loadFreeMonthView } from "@/lib/billing/free-month-server";
import { FirstTour } from "@/components/help/first-tour";
import { InstallApp } from "@/components/help/install-app";
import { gettingStartedSteps } from "@/lib/help/getting-started";
import { loadSetupState } from "@/lib/help/setup-queries";
import { realNumber } from "@/lib/proof/real-number";
import { expectedToday } from "@/lib/intelligence/expected";

export default async function DashboardPage() {
  if (!isSupabaseConfigured) {
    return <MockDashboard />;
  }

  const business = await getBusinessForCurrentUser();

  // Staff on the simple menu start at the counter.
  if (business && business.staff_simple_menu !== false && (await getCurrentRole()) === "staff") redirect("/counter");

  if (!business) {
    return (
      <>
        <TopBar guide="how-it-works" title="Welcome to Accelio" subtitle="Finish setting up your business to see your dashboard." />
        <div className="flex-1 p-4 sm:p-8">
          <div className="rounded-2xl border border-dashed border-border p-8 text-center">
            <p className="font-medium">Your business profile isn&apos;t set up yet.</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Go to{" "}
              <Link href="/settings" className="text-brand-600 hover:underline">
                Settings
              </Link>{" "}
              to finish setting up your business.
            </p>
          </div>
        </div>
      </>
    );
  }

  const timeZone = getBusinessTimeZone(business);
  const todayKey = businessDateKey(new Date(), timeZone);
  // Owner-only extras start loading now, alongside everything else.
  const role = await getCurrentRole();
  const isOwnerRole = role === "owner";
  const externalBilling = business.billing_mode === "external";
  const visitDataAt = externalBilling ? lastVisitDataAt(createClient(), business.id).catch(() => null) : Promise.resolve(null);
  const ownerExtras = Promise.all([
    isOwnerRole ? loadUnusualAlerts(business).catch(() => []) : Promise.resolve([]),
    isOwnerRole ? loadFreeMonthView(business, createClient()).catch(() => null) : Promise.resolve(null),
    isOwnerRole
      ? loadSetupState(business).catch(() => ({ salonTypeSet: true, services: 1, staff: 1, bills: 1, whatsappConnected: true, remindersSent: 1 }))
      : Promise.resolve(null),
    isOwnerRole
      ? createClient()
          .from("owner_notifications")
          .select("*")
          .eq("business_id", business.id)
          .eq("kind", "morning_digest")
          .eq("local_date", businessDateKey(new Date(), getBusinessTimeZone(business)))
          .maybeSingle()
          .then((r) => r.data as OwnerNotificationRow | null)
      : Promise.resolve(null),
    isOwnerRole ? loadTargetPace(business).catch(() => null) : Promise.resolve(null),
  ]);
  const insight = await getBusinessInsight(business).catch(() => null);
  const [dailyRecommendations, leads, automationsSummary, todayReport] = await Promise.all([
    getDailyRecommendations(business, insight ?? undefined),
    listLeadsForBusiness(business.id),
    getAutomationDashboardSummary(business.id, undefined, undefined, timeZone),
    getDayEndReport(
      business.id,
      zonedTimeToUtc(todayKey, "00:00", timeZone).toISOString(),
      zonedTimeToUtc(addDaysToDateKey(todayKey, 1), "00:00", timeZone).toISOString()
    ),
  ]);
  const leadFollowUps = buildLeadFollowUps(leads).slice(0, MAX_LEAD_FOLLOWUPS_SHOWN);
  // Statuses come from Accelio Intelligence, the one engine.
  const customerInsights = insight?.customers ?? [];
  const statusById = new Map(customerInsights.map((i) => [i.customer.id, deriveCustomerStatus(opportunityFromInsight(i), i.occasions)]));
  const statusOf = (customerId: string) => statusById.get(customerId) ?? "new";
  const customers = customerInsights.map((i) => i.customer);
  const statusCounts = countCustomersByStatus(customerInsights.map((i) => statusOf(i.customer.id)));
  const counts = {
    total: customers.length,
    active: statusCounts.active,
    due: statusCounts.due,
    inactive: statusCounts.inactive,
    followUp: statusCounts.follow_up,
  };
  const recent = customers.slice(0, 5);


  // Milestone 5 — today's morning digest (owners only).
  let todaysDigest: TodaysDigest | null = null;
  const [alerts, freeMonth, setupState, digestRow, targetPace] = await ownerExtras;
  const lastVisitAt = await visitDataAt;
  const setupSteps = setupState ? gettingStartedSteps(setupState) : [];
  if (role === "owner") {
    const d = digestRow;
    todaysDigest = d
      ? {
          status: d.status,
          dueCount: d.customer_ids.length,
          estimated: Number(d.estimated_amount ?? 0),
          approvedAt: d.approved_at,
          declinedAt: d.declined_at,
          processedAt: d.processed_at,
          processedCount: d.processed_count,
          detail: d.detail,
        }
      : null;
  }

  const withVisits = insight?.customers.filter((c) => c.occasions > 0) ?? [];
  const slippingNames = withVisits
    .filter((c) => c.occasions >= 3 && (c.status === "slipping" || c.status === "overdue"))
    .sort((a, b) => b.monthlyAtRisk - a.monthlyAtRisk)
    .slice(0, 3)
    .map((c) => c.customer.name.split(/\s+/)[0]);

  return (
    <>
      <TopBar guide="how-it-works" title="Today" subtitle={business.name} />

      <div className="flex-1 space-y-8 p-4 sm:p-8">
        {role === "owner" && <FirstTour />}
        {externalBilling && <VisitDataCard lastAt={lastVisitAt} />}
        <InstallApp />
        {freeMonth && (
          <FreeMonthCard
            {...freeMonth}
            actions={
              freeMonth.phase === "active" || freeMonth.endedOnFree ? (
                <Link href="/billing" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-5 font-semibold text-white">
                  Keep reminders on
                </Link>
              ) : null
            }
          />
        )}
        {setupSteps.length > 0 && <GettingStartedCard steps={setupSteps} />}
        <UnusualAlertsCard alerts={alerts} />
        {role === "owner" && insight && <RealLosingCard data={realNumber(insight.daily ?? [], insight.customers)} />}
        <TodayPanel
          data={{
            salesToday: todayReport ? Number(todayReport.total_sales) : null,
            billsToday: todayReport ? Number(todayReport.bill_count) : null,
            totalCustomers: counts.total,
            likelyThisWeek: insight ? withVisits.filter((c) => c.returnThisWeek >= 0.35).length : null,
            monthlyAtRisk: insight ? Math.round(insight.monthlyAtRisk) : null,
            expected: insight ? expectedToday(insight.customers) : [],
            slippingNames,
            isOwner: role === "owner",
          }}
        />
        {role === "owner" && <OwnerDigestCard digest={todaysDigest} />}
        {role === "owner" && targetPace && <TargetCard pace={targetPace} compact />}
        {/* Phase 12 — the dashboard's primary action area: "here's what
            you should do today," ranked from the same Phase 6 opportunity
            engine the rest of the app already uses, filtered down to what's
            actually worth a fresh nudge (see lib/recommendations). */}
        <TodaysRecommendations result={dailyRecommendations} />

        {/* Phase 13 — website leads sit alongside Phase 12's customer
            recommendations as their own actionable "today" item, since a
            lead isn't a customer opportunity and shouldn't be merged into
            one (see lib/leads/priority.ts). */}
        <WebsiteLeadFollowUps followUps={leadFollowUps} totalLeads={leads.length} />

        {/* Phase 14 — a single compact row, secondary to Phase 12's
            recommendations above: what automations are doing, not another
            "what to do today" section competing for attention. */}
        <AutomationsSummaryCard summary={automationsSummary} />

        <Link href="/analytics" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
          Reminders, replies and returns: see Analytics
          <ArrowRight className="h-4 w-4" />
        </Link>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Recently added customers</h2>
            <Link
              href="/customers"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
            >
              View all customers
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No customers yet — add your first one from the{" "}
              <Link href="/customers" className="text-brand-600 hover:underline">
                Customers
              </Link>{" "}
              page.
            </p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border">
              <ul className="divide-y divide-border">
                {recent.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/customers/${c.id}`}
                      className="flex items-center justify-between px-4 py-3 text-sm transition-colors hover:bg-muted/40"
                    >
                      <span className="font-medium">{c.name}</span>
                      <StatusBadge status={statusOf(c.id)} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** Unchanged Phase 1–3 mock version, used only when Supabase isn't configured yet. */
function MockDashboard() {
  const opportunities = getAllOpportunities();
  const counts = getOpportunityCounts();
  const featured = opportunities.slice(0, 8);

  return (
    <>
      <TopBar guide="how-it-works" title="Good morning 👋" subtitle="Here are today's customer opportunities." />

      <div className="flex-1 space-y-8 p-4 sm:p-8">
        <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-6">
          <p className="text-2xl font-semibold tracking-tight text-brand-800 sm:text-3xl">
            {counts.total} customers are worth contacting today
          </p>
          <p className="mt-1.5 text-sm text-brand-700/80">
            Accelio scanned your customer list and found people who are overdue, going quiet, or worth a timely offer.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Link href="/opportunities?filter=due_to_return">
            <StatCard icon={CalendarClock} value={counts.dueToReturn} label="Customers due to return" tone="warning" />
          </Link>
          <Link href="/opportunities?filter=inactive">
            <StatCard icon={UserX} value={counts.inactive} label="Inactive customers" tone="danger" />
          </Link>
          <Link href="/opportunities?filter=follow_up">
            <StatCard icon={MessageSquare} value={counts.followUp} label="Follow-ups" tone="muted" />
          </Link>
          <Link href="/opportunities?filter=offer">
            <StatCard icon={Tag} value={counts.offer} label="Relevant offers" tone="brand" />
          </Link>
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Today&apos;s opportunities</h2>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {featured.map((opp) => {
              const customer = getCustomerById(opp.customerId);
              if (!customer) return null;
              return <OpportunityCard key={opp.id} customer={customer} opportunity={opp} />;
            })}
          </div>

          <div className="mt-6 text-center">
            <Link
              href="/opportunities"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
            >
              View all opportunities
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
