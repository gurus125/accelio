import { loadOfferWorkspace, workspaceBigPicture } from "@/lib/offers/queries";
import { brainBrief } from "@/lib/intelligence/brain";
import type { TargetPace } from "@/lib/intelligence/monthly";
import type { BusinessRow } from "@/types/database";
import { BriefCard } from "./brief-card";

/** Home screen: the top 3 moves from Accelio's plan. Streams in after the rest of the page. */
export async function DashboardBrief({ business, role, target }: { business: BusinessRow; role: "owner" | "manager"; target: TargetPace | null }) {
  try {
    const ws = await loadOfferWorkspace(business);
    const big = role === "owner" ? workspaceBigPicture(ws) : null;
    const brief = brainBrief({ today: ws.input.today, insight: ws.insight, offers: ws.plan, target, busy: ws.busy, bridge: big?.bridge ?? null, levers: big?.levers ?? [], role });
    if (brief.actions.length === 0) return null;
    return <BriefCard brief={brief} limit={3} showAllHref="/offers" />;
  } catch (err) {
    console.error("[offers] Home brief unavailable.", err instanceof Error ? err.message : err);
    return null;
  }
}

export function DashboardBriefPlaceholder() {
  return <div className="h-48 animate-pulse rounded-2xl border border-border bg-muted/40" aria-hidden />;
}
