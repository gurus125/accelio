import { Suspense } from "react";
import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { OpportunitiesContent } from "@/components/opportunities/opportunities-content";
import { RealOpportunitiesContent } from "@/components/opportunities/real-opportunities-content";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { opportunitiesFromInsights } from "@/lib/opportunities/calculate";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { guardPage } from "@/lib/auth/page-guard";

export default async function OpportunitiesPage() {
  await guardPage("/opportunities");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar title="Customer opportunities" subtitle="People who may be worth contacting today." />
        <Suspense fallback={null}>
          <OpportunitiesContent />
        </Suspense>
      </>
    );
  }

  const business = await getBusinessForCurrentUser();
  if (!business) {
    return (
      <>
        <TopBar title="Customer opportunities" subtitle="People who may be worth contacting today." />
        <div className="flex-1 p-4 sm:p-8">
          <p className="text-sm text-muted-foreground">
            Finish setting up your business in{" "}
            <Link href="/settings" className="text-brand-600 hover:underline">
              Settings
            </Link>{" "}
            first.
          </p>
        </div>
      </>
    );
  }

  const insight = await getBusinessInsight(business);
  const opportunities = opportunitiesFromInsights(insight.customers);
  const hasEvaluableCustomers = insight.customers.some((c) => c.occasions > 0);

  return (
    <>
      <TopBar title="Customer opportunities" subtitle="People who may be worth contacting today." />
      <RealOpportunitiesContent opportunities={opportunities} hasEvaluableCustomers={hasEvaluableCustomers} />
    </>
  );
}
