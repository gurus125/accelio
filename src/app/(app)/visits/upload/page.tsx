import Link from "next/link";
import { TopBar } from "@/components/layout/topbar";
import { VisitUpload } from "@/components/visits/visit-upload";
import { isSupabaseConfigured } from "@/lib/config";
import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** Marketing mode: upload the day's bills from the salon's own billing software. */
export default async function VisitUploadPage() {
  const business = isSupabaseConfigured ? await getBusinessForCurrentUser() : null;
  const today = businessDateKey(new Date(), getBusinessTimeZone(business));
  return (
    <>
      <TopBar title="Upload visits" subtitle="From your own billing software. Do it once a day (evening is best)." />
      <div className="mx-auto w-full max-w-xl flex-1 space-y-4 p-4 sm:p-8">
        <VisitUpload today={today} />
        <p className="text-sm text-muted-foreground">
          One customer at a time instead?{" "}
          <Link href="/visits/new" className="font-semibold text-brand-700 underline">
            Add a visit
          </Link>
        </p>
      </div>
    </>
  );
}
