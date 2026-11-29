import { staffLanguageFor } from "@/lib/i18n/staff-labels";
import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { BillingCounter } from "@/components/counter/billing-counter";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { listServices, listStaff } from "@/lib/counter/queries";
import { buttonVariants } from "@/components/ui/button";
import { loadBusinessInsight } from "@/lib/intelligence/queries";
import { expectedToday, type ExpectedCustomer } from "@/lib/intelligence/expected";

export const dynamic = "force-dynamic";

/** Milestone 3 — the billing counter. */
export default async function CounterPage() {
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar title="New bill" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">The billing counter needs your Supabase project connected.</p>
      </>
    );
  }

  const business = await getBusinessForCurrentUser();
  if (!business) {
    return (
      <>
        <TopBar title="New bill" />
        <div className="p-4 sm:p-8">
          <p className="text-sm text-muted-foreground">Finish setting up your business first.</p>
          <Link href="/onboarding" className={buttonVariants({ size: "sm", className: "mt-3" })}>
            Finish setting up
          </Link>
        </div>
      </>
    );
  }

  const [services, staff] = await Promise.all([listServices(business.id), listStaff(business.id)]);
  // Accelio Intelligence: regulars likely to walk in today (tap instead of typing).
  let expected: ExpectedCustomer[] = [];
  try {
    expected = expectedToday((await loadBusinessInsight(business)).customers);
  } catch {
    expected = []; // never block the counter
  }

  return (
    <>
      <TopBar title="New bill / नया बिल" />
      <BillingCounter
        services={services}
        staff={staff}
        salonType={business.salon_type ?? null}
        staffLanguage={staffLanguageFor(business.whatsapp_language)}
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
