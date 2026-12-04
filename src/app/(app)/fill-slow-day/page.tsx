import { redirect } from "next/navigation";
import { TopBar } from "@/components/layout/topbar";
import { SlowDayForm } from "@/components/owner/slow-day-form";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

/** Milestone 5 — "Fill my slow day" (owner only). */
export default async function FillSlowDayPage() {
  await guardPage("/fill-slow-day");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar guide="slow-day" title="Fill my slow day" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">This needs your Supabase project connected.</p>
      </>
    );
  }
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner") redirect("/dashboard");

  const timeZone = getBusinessTimeZone(membership.business);
  const today = businessDateKey(new Date(), timeZone);
  const days = Array.from({ length: 8 }, (_, i) => {
    const key = addDaysToDateKey(today, i);
    const label =
      i === 0
        ? "Today"
        : i === 1
          ? "Tomorrow"
          : new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    return { key, label };
  });

  return (
    <>
      <TopBar guide="slow-day" title="Fill my slow day" />
      <div className="mx-auto w-full max-w-xl flex-1 p-4 sm:p-8">
        <p className="mb-5 text-sm text-muted-foreground">
          Pick a quiet day and an offer. Accelio prepares a WhatsApp campaign to every customer who&apos;ll be due by then — you
          review it before anything is sent.
        </p>
        <SlowDayForm days={days} />
      </div>
    </>
  );
}
