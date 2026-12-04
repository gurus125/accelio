import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { CustomersContent } from "@/components/customers/customers-content";
import { RealCustomersContent } from "@/components/customers/real-customers-content";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser, getCurrentRole } from "@/lib/business/queries";
import { listCustomerPhoneIssues, listCustomers } from "@/lib/customers/queries";
import { PhoneIssuesCard } from "@/components/customers/phone-issues-card";
import { buttonVariants } from "@/components/ui/button";
import { opportunityFromInsight } from "@/lib/opportunities/calculate";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { deriveCustomerStatus } from "@/lib/customers/status";
import type { RealCustomer } from "@/types/database";
import { guardPage } from "@/lib/auth/page-guard";

export default async function CustomersPage() {
  await guardPage("/customers");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar title="Customers" />
        <CustomersContent />
      </>
    );
  }

  const business = await getBusinessForCurrentUser();

  if (!business) {
    return (
      <>
        <TopBar title="Customers" />
        <div className="flex-1 p-4 sm:p-8">
          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-8 text-center">
            <p className="font-medium">Your business profile isn&apos;t set up yet.</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Finish the quick setup steps first — it only takes a minute, and then you can import or add customers.
            </p>
            <Link href="/onboarding" className={buttonVariants({ size: "sm", className: "mt-4" })}>
              Finish setting up
            </Link>
          </div>
        </div>
      </>
    );
  }

  const [rows, phoneIssues, insight] = await Promise.all([
    listCustomers(business.id),
    listCustomerPhoneIssues(business.id),
    getBusinessInsight(business),
  ]);

  // Status comes from Accelio Intelligence, the same engine as reminders and
  // the dashboard, never from a hand-set dropdown.
  const insightByCustomer = new Map(insight.customers.map((i) => [i.customer.id, i]));

  const customers: RealCustomer[] = rows.map((row) => {
    const i = insightByCustomer.get(row.id);
    const visitCount = i?.occasions ?? 0;
    return {
      ...row,
      visitCount,
      totalSpent: i?.totalSpent ?? 0,
      lastVisitAt: i?.lastVisitAt ?? null,
      derivedStatus: deriveCustomerStatus(i ? opportunityFromInsight(i) : null, visitCount),
    };
  });

  return (
    <>
      <TopBar
        title="Customers"
        action={
          (await getCurrentRole()) === "owner" ? (
            <a
              href="/api/customers/export"
              className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Export CSV
            </a>
          ) : undefined
        }
      />
      {phoneIssues.length > 0 && (
        <div className="px-4 pt-4 sm:px-8 sm:pt-8">
          <PhoneIssuesCard issues={phoneIssues} />
        </div>
      )}
      <RealCustomersContent customers={customers} />
    </>
  );
}
