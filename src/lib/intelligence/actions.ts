"use server";

/**
 * Accelio Intelligence: owner actions. Creates a review-ready festival /
 * wedding-season offer campaign. Nothing is sent here: the owner reviews
 * and sends it from the campaign page (approved offer template outside the
 * 24h window; consent and opt-out re-checked at send time).
 */

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { addRecipients, createCampaign, setCampaignMessage } from "@/lib/campaigns/actions";
import { loadBusinessInsight } from "./queries";
import { findMoment, pickForMoment } from "./seasons";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

export async function createSeasonCampaign(momentKey: string, offerText: string): Promise<Result<{ campaignId: string; recipients: number }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  const moment = findMoment(momentKey);
  if (!moment) return { error: "That festival isn't in the calendar." };
  const offer = offerText.trim().replace(/\s+/g, " ");
  if (offer.length < 3 || offer.length > 200) return { error: "Write the offer (3–200 characters)." };

  try {
    const insight = await loadBusinessInsight(business);
    const recipients = pickForMoment(insight.customers, moment);
    if (recipients.length === 0) return { error: "No customers who agreed to WhatsApp messages fit this offer yet." };

    const created = await createCampaign({
      name: moment.name,
      description: `${moment.name} offer (${moment.date}).`,
      campaignType: "custom",
    });
    if (created.error || !created.id) return { error: created.error ?? "Couldn't create the campaign." };
    const added = await addRecipients(created.id, recipients.map((r) => r.customer.id));
    if (added.error) return { error: added.error };
    const messageSet = await setCampaignMessage(created.id, { messageTemplate: offer, tone: "friendly", language: "english" });
    if (messageSet.error) return { error: messageSet.error };

    revalidatePath("/campaigns");
    return { campaignId: created.id, recipients: recipients.length };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't create the campaign." };
  }
}
