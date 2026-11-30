import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { QuickVisit } from "@/components/visits/quick-visit";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { listServices } from "@/lib/counter/queries";

export const dynamic = "force-dynamic";

/** Marketing mode: log a visit in a few seconds (the bill is made in the salon's own software). */
export default async function QuickVisitPage() {
  const business = isSupabaseConfigured ? await getBusinessForCurrentUser() : null;
  const services = business ? await listServices(business.id) : [];
  return (
    <>
      <TopBar title="Add a visit" subtitle="Number and service: a few seconds. The bill stays in your own software." />
      <div className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 sm:p-8">
        <QuickVisit services={services.map((s) => ({ id: s.id, name: s.name, price: Number(s.price) }))} />
        <p className="text-sm text-muted-foreground">
          Many visits at once?{" "}
          <Link href="/visits/upload" className="font-semibold text-brand-700 underline">
            Upload today&apos;s bills file
          </Link>
        </p>
      </div>
    </>
  );
}
