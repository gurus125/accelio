import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { BillingCounter } from "@/components/counter/billing-counter";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { listServices, listStaff } from "@/lib/counter/queries";
import { buttonVariants } from "@/components/ui/button";
import { getBillingSnapshotForBusiness } from "@/lib/billing/subscription";
import { gstMode, gstSetupProblem, planAllowsGst } from "@/lib/gst/queries";
import { listPackages } from "@/lib/packages/queries";
import { packageContents } from "@/lib/packages/packages";

export const dynamic = "force-dynamic";

/** Milestone 3 — the billing counter. */
export default async function CounterPage(props: { searchParams: Promise<{ practice?: string }> }) {
  const searchParams = await props.searchParams;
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

  const [services, staff, snapshot, packages] = await Promise.all([
    listServices(business.id),
    listStaff(business.id),
    getBillingSnapshotForBusiness(business.id).catch(() => null),
    listPackages(business.id),
  ]);
  const gstReady = !gstSetupProblem(business) && planAllowsGst(snapshot);
  // "Expected today" (Accelio Intelligence) loads on the phone after the
  // counter is showing, so opening the counter never waits for it.

  if (business.billing_mode === "external" && !practice) {
    return (
      <>
        <TopBar guide="first-bill" title="New bill" />
        <div className="mx-auto w-full max-w-md flex-1 space-y-3 p-4 sm:p-8">
          <p className="rounded-xl border border-border bg-white p-4 text-sm">
            You bill in your own software (Settings → How you bill). Add today&apos;s visits here instead:
          </p>
          <Link href="/visits/new" className="flex min-h-14 items-center justify-center rounded-xl bg-success-500 text-lg font-semibold text-white">
            Add a visit
          </Link>
          <Link href="/visits/upload" className="flex min-h-12 items-center justify-center rounded-xl border border-border bg-white font-semibold">
            Upload today&apos;s bills file
          </Link>
          <Link href="/settings#billing-mode" className="block text-center text-sm text-brand-700 underline">
            Bill in Accelio instead
          </Link>
        </div>
      </>
    );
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
        businessId={business.id}
        upiId={business.upi_id ?? null}
        packages={packages.map((p) => ({ id: p.id, name: p.name, price: Number(p.price), contents: packageContents(p.items) }))}
      />
    </>
  );
}
