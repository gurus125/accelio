"use server";

/**
 * Smart offers: turns one recommended offer into a WhatsApp campaign the
 * owner reviews before anything is sent. The plan is re-made here on the
 * server (never trusted from the browser), a share of the audience is held
 * back to measure it, and both groups are recorded (migration 0047).
 */

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireManagerOrOwner } from "@/lib/auth/access";
import { addRecipients, createCampaign, setCampaignMessage } from "@/lib/campaigns/actions";
import { chunk } from "@/lib/supabase/paginate";
import type { MessageLanguage } from "@/lib/ai/types";
import { isHeldBackForOffer, withPercent } from "./planner";
import { loadOfferWorkspace } from "./queries";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

const CAMPAIGN_LANGUAGE: Record<string, MessageLanguage> = { en: "english", hi: "hindi", hinglish: "hinglish", bn: "english" };

export async function prepareSmartOffer(planKey: string, percent?: number): Promise<Result<{ campaignId: string; offered: number; heldBack: number }>> {
  let membership;
  try {
    membership = await requireManagerOrOwner();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Only the owner or a manager can prepare offers." };
  }
  const business = membership.business;
  const supabase = createClient();

  const { plan, input } = await loadOfferWorkspace(business, { supabase });
  let offer = plan.plans.find((p) => p.key === planKey);
  if (!offer) return { error: "This offer isn't recommended any more (the salon's numbers changed). Refresh the page to see today's offers." };
  if (percent != null && percent !== offer.mechanic.percent) {
    if (!offer.options.some((o) => o.percent === percent)) return { error: "Pick one of the discounts shown." };
    offer = withPercent(offer, percent, input.language);
  }

  const slotKey = `${offer.key}|${offer.validFrom}`;
  const offered = offer.customerIds.filter((id) => !isHeldBackForOffer(slotKey, id, input.holdoutPercent));
  const heldBack = offer.customerIds.filter((id) => isHeldBackForOffer(slotKey, id, input.holdoutPercent));
  if (offered.length === 0) return { error: "Nobody left to send this offer to." };

  // Claim the slot first: a second tap (or a second phone) finds it taken.
  const { data: row, error: insertError } = await supabase
    .from("smart_offers")
    .insert({
      business_id: business.id,
      plan_key: offer.key,
      offer_type: offer.type,
      title: offer.title,
      offer_text: offer.offerText,
      discount_percent: offer.mechanic.percent,
      mechanic: offer.mechanic,
      expected: offer.expected,
      why: offer.why,
      valid_from: offer.validFrom,
      valid_to: offer.validTo,
      holdout_percent: input.holdoutPercent,
    })
    .select("id")
    .single();
  if (insertError || !row) {
    if (insertError?.code === "23505") {
      const { data: existing } = await supabase
        .from("smart_offers")
        .select("campaign_id")
        .eq("business_id", business.id)
        .eq("plan_key", offer.key)
        .eq("valid_from", offer.validFrom)
        .neq("status", "cancelled")
        .maybeSingle();
      const campaignId = (existing as { campaign_id: string | null } | null)?.campaign_id;
      if (campaignId) return { campaignId, offered: offered.length, heldBack: heldBack.length };
      return { error: "This offer is already being prepared. Try again in a minute." };
    }
    if (insertError && /smart_offers/.test(insertError.message)) return { error: "Smart offers need the latest database update (migration 0047)." };
    return { error: "Couldn't save the offer. Please try again." };
  }
  const offerId = (row as { id: string }).id;
  const cancel = async () => {
    await supabase.from("smart_offers").update({ status: "cancelled" }).eq("id", offerId);
  };

  const segmentOf = new Map(input.customers.map((c) => [c.customer.id, c.segment ?? null]));
  const members = [
    ...offered.map((id) => ({ offer_id: offerId, business_id: business.id, customer_id: id, group_name: "offered", segment: segmentOf.get(id) ?? null })),
    ...heldBack.map((id) => ({ offer_id: offerId, business_id: business.id, customer_id: id, group_name: "held_back", segment: segmentOf.get(id) ?? null })),
  ];
  for (const part of chunk(members, 200)) {
    const { error } = await supabase.from("smart_offer_members").insert(part);
    if (error) {
      await cancel();
      return { error: "Couldn't save who gets the offer. Please try again." };
    }
  }

  const created = await createCampaign({
    name: `Smart offer: ${offer.title}`.slice(0, 120),
    description: `${offer.audience}. Valid ${offer.validFrom} to ${offer.validTo}. ${heldBack.length} kept aside to measure it.`,
    campaignType: "custom",
  });
  if (created.error || !created.id) {
    await cancel();
    return { error: created.error ?? "Couldn't create the WhatsApp campaign." };
  }
  const added = await addRecipients(created.id, offered);
  if (added.error) {
    await cancel();
    return { error: added.error };
  }
  // The line fills the approved offer template's offer slot ({{3}}) outside the 24h window.
  const message = await setCampaignMessage(created.id, {
    messageTemplate: offer.offerText,
    tone: "friendly",
    language: CAMPAIGN_LANGUAGE[input.language] ?? "english",
  });
  if (message.error) {
    await cancel();
    return { error: message.error };
  }
  await supabase.from("smart_offers").update({ campaign_id: created.id }).eq("id", offerId);

  revalidatePath("/offers");
  revalidatePath("/campaigns");
  return { campaignId: created.id, offered: offered.length, heldBack: heldBack.length };
}
