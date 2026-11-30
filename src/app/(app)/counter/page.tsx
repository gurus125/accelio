import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { BillingCounter } from "@/components/counter/billing-counter";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { listServices, listStaff } from "@/lib/counter/queries";
import { buttonVariants } from "@/components/ui/button";
import { getBusinessInsight } from "@/lib/intelligence/queries";
import { getBillingSnapshotForBusiness } from "@/lib/billing/subscription";
import { gstMode, gstSetupProblem, planAllowsGst } from "@/lib/gst/queries";
import { expectedToday, type ExpectedCustomer } from "@/lib/intelligence/expected";

export const dynamic = "force-dynamic";

/** Milestone 3 — the billing counter. */
export default async function CounterPage({ searchParams }: { searchParams: { practice?: string } }) {
  const practice = searchParams.practice === "1";
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar guide="first-bill" title="New bill" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">The billing counter needs your Supabase project connected.</p>
      </>
    );
  }

  const business = await getBusinessForCurrentUser();
  if (!business) {
    return (
      <>
        <TopBar guide="first-bill" title="New bill" />
        <div className="p-4 sm:p-8">
          <p className="text-sm text-muted-foreground">Finish setting up your business first.</p>
          <Link href="/onboarding" className={buttonVariants({ size: "sm", className: "mt-3" })}>
            Finish setting up
          </Link>
        </div>
      </>
    );
  }

  const [services, staff, snapshot] = await Promise.all([
    listServices(business.id),
    listStaff(business.id),
    getBillingSnapshotForBusiness(business.id).catch(() => null),
  ]);
  const gstReady = !gstSetupProblem(business) && planAllowsGst(snapshot);
  // Accelio Intelligence: regulars likely to walk in today (tap instead of typing).
  let expected: ExpectedCustomer[] = [];
  try {
    expected = expectedToday((await getBusinessInsight(business)).customers);
  } catch {
    expected = []; // never block the counter
  }

  return (
    <>
      <TopBar
        guide="first-bill"
        title="New bill"
        action={
          practice ? null : (
            <Link href="/counter?practice=1" className="inline-flex min-h-10 items-center rounded-full border border-amber-300 bg-amber-50 px-3 text-sm font-medium text-amber-800">
              Try a practice bill
            </Link>
          )
        }
      />
      <BillingCounter
        practice={practice}
        gst={gstReady ? (gstMode(business) === "regular" ? "tax" : "supply") : null}
        services={services}
        staff={staff}
        salonType={business.salon_type ?? null}
        businessName={business.name}
        stampSettings={{
          target: Number(business.stamp_target ?? 0),
          rewardType: business.stamp_reward_type === "amount" ? "amount" : "percent",
          rewardValue: Number(business.stamp_reward_value ?? 0),
        }}
        sendWhatsAppBills={business.send_whatsapp_bills !== false}
        expected={expected}
      />
    </>
  );
}
