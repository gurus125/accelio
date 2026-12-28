import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { guardPage } from "@/lib/auth/page-guard";
import { loadOfferWorkspace, workspaceBigPicture, type OfferWorkspace } from "@/lib/offers/queries";
import { loadTargetPace } from "@/lib/intelligence/smart-owner-queries";
import { brainBrief, type BrainBrief } from "@/lib/intelligence/brain";
import { BriefCard } from "@/components/offers/brief-card";
import { OfferCard } from "@/components/offers/offer-card";
import { PastOffers, PriceAdviceCard, SkippedIdeas, StudyStrip } from "@/components/offers/offer-sections";
import { getBillingSnapshotForBusiness } from "@/lib/billing/subscription";

export const dynamic = "force-dynamic";

/** Smart offers: Accelio studies the salon and decides which offers to run, for whom, at what discount. */
export default async function SmartOffersPage() {
  await guardPage("/offers");
  if (!isSupabaseConfigured) {
    return (
      <>
        <TopBar title="Smart offers" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">Smart offers need your Supabase project connected.</p>
      </>
    );
  }
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  const business = membership.business;
  const isOwner = membership.role === "owner";

  let workspace: OfferWorkspace | null = null;
  let brief: BrainBrief | null = null;
  let loadError: string | null = null;
  let planAllowsSending = true;
  try {
    const [ws, target, snapshot] = await Promise.all([
      loadOfferWorkspace(business),
      isOwner ? loadTargetPace(business).catch(() => null) : Promise.resolve(null),
      getBillingSnapshotForBusiness(business.id).catch(() => null),
    ]);
    planAllowsSending = !snapshot || snapshot.plan.limits.maxCampaignsPerMonth > 0;
    workspace = ws;
    const big = isOwner ? workspaceBigPicture(ws) : null;
    brief = brainBrief({
      today: ws.input.today,
      insight: ws.insight,
      offers: ws.plan,
      target,
      busy: ws.busy,
      bridge: big?.bridge ?? null,
      levers: big?.levers ?? [],
      role: isOwner ? "owner" : "manager",
    });
  } catch (err) {
    console.error("[offers] Couldn't plan offers.", err instanceof Error ? err.message : err);
    loadError = "Accelio couldn't study your salon just now. Please refresh in a minute.";
  }

  return (
    <>
      <TopBar title="Smart offers" subtitle="Which offers to run, for whom, and what they'll earn after the discount" />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-8">
        {loadError && <p className="rounded-lg bg-danger-50 p-3 text-sm text-danger-600">{loadError}</p>}
        {brief && <BriefCard brief={brief} />}
        {workspace && workspace.plan.plans.length > 0 && !planAllowsSending && (
          <p className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm">
            Accelio&apos;s plan is free to see. Sending smart offers on WhatsApp comes with <strong>Starter</strong> (4 offers a month) and{" "}
            <strong>Growth</strong> (20 a month).{" "}
            <a href="/billing" className="font-semibold text-brand-700 underline">
              See plans
            </a>
          </p>
        )}

        {workspace && !workspace.plan.enoughData && (
          <Card>
            <CardContent className="flex gap-3 p-4 text-sm">
              <Sparkles className="h-5 w-5 shrink-0 text-brand-600" />
              <div>
                <p className="font-semibold">Accelio is still getting to know your salon</p>
                <p className="mt-1 text-muted-foreground">{workspace.plan.notEnoughReason}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {workspace && workspace.plan.enoughData && (
          <>
            <StudyStrip study={workspace.plan.study} />
            {workspace.plan.plans.length === 0 ? (
              <Card>
                <CardContent className="p-4 text-sm">
                  <p className="font-semibold">No offer would pay for itself right now</p>
                  <p className="mt-1 text-muted-foreground">
                    Your customers are coming on their own rhythm, so a discount would mostly go to people who&apos;d come anyway. Accelio checks again every day.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <section aria-label="Recommended offers" className="space-y-4">
                <h2 className="text-base font-semibold">
                  Recommended offers ({workspace.plan.plans.length}) <span className="font-normal text-muted-foreground">· best first</span>
                </h2>
                {workspace.plan.plans.map((plan, i) => (
                  <OfferCard
                    key={plan.key}
                    plan={plan}
                    rank={i + 1}
                    canPrepare
                    planAllowsSending={planAllowsSending}
                    salonName={business.name}
                    language={workspace!.input.language}
                  />
                ))}
              </section>
            )}
            {isOwner && <PriceAdviceCard advice={workspace.plan.priceAdvice} />}
            <SkippedIdeas skipped={workspace.plan.skipped} />
          </>
        )}

        {workspace && <PastOffers prepared={workspace.prepared} />}

        <p className="text-xs text-muted-foreground">
          How it decides: an offer only earns from visits it causes. Customers who&apos;d have come anyway still use the discount, so that discount is counted as a
          cost. Accelio picks the smallest discount that still works, gives each customer at most one offer, leaves out customers who didn&apos;t agree to WhatsApp,
          and keeps a share aside (not messaged) to measure what each offer really earned.
        </p>
      </div>
    </>
  );
}
