"use server";

/**
 * Milestone 5 — owner actions: answer today's digest from the app, owner
 * WhatsApp settings, and "Fill my slow day".
 */

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOwner } from "@/lib/auth/access";
import { addRecipients, createCampaign, setCampaignMessage } from "@/lib/campaigns/actions";
import { addDaysToDateKey, businessDateKey, getBusinessTimeZone, zonedTimeToUtc } from "@/lib/dates";
import { computeDueCustomers, recordDigestAnswer } from "./notifications";
import { sumEstimated } from "./digest";

type Result<T = object> = ({ error?: undefined } & T) | { error: string };

function message(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

export async function answerTodaysDigest(answer: "send" | "skip"): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: message(err, "Only the business owner can do that.") };
  }
  const ok = await recordDigestAnswer(createClient(), business, answer, new Date());
  if (!ok) return { error: "There's no open digest for today (already answered, or none was sent)." };
  revalidatePath("/dashboard");
  return {};
}

export async function saveOwnerWhatsAppSettings(input: { digest: boolean; summary: boolean }): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: message(err, "Only the business owner can do that.") };
  }
  const { error } = await createClient()
    .from("businesses")
    .update({ owner_digest_enabled: input.digest === true, owner_summary_enabled: input.summary === true })
    .eq("id", business.id);
  if (error) return { error: "Couldn't save. Please try again." };
  revalidatePath("/settings");
  return {};
}

/** Slow day = a business-local date within the next 14 days. */
function validSlowDay(dateKey: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey >= today && dateKey <= addDaysToDateKey(today, 14);
}

/** How many customers will be due by that day (and may be messaged). */
export async function previewSlowDay(dateKey: string): Promise<Result<{ count: number; estimated: number }>> {
  try {
    const { business } = await requireOwner();
    const timeZone = getBusinessTimeZone(business);
    const today = businessDateKey(new Date(), timeZone);
    if (!validSlowDay(dateKey, today)) return { error: "Pick a day in the next two weeks." };
    // Preview only: don't record hold-back assignments yet.
    const due = await computeDueCustomers(business, createClient(), zonedTimeToUtc(dateKey, "12:00", timeZone), new Date(), { record: false });
    return { count: due.length, estimated: sumEstimated(due) };
  } catch (err) {
    return { error: message(err, "Couldn't work out who's due.") };
  }
}

/** Creates a review-ready offer campaign to everyone due by that day. The
 * owner reviews and sends it from the campaign page (approved offer
 * template outside the 24h window; consent and opt-out re-checked). */
export async function createSlowDayCampaign(dateKey: string, offerText: string): Promise<Result<{ campaignId: string }>> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch (err) {
    return { error: message(err, "Only the business owner can do that.") };
  }
  const offer = offerText.trim().replace(/\s+/g, " ");
  if (offer.length < 3 || offer.length > 200) return { error: "Write the offer (3–200 characters), e.g. 15% off all services." };
  const timeZone = getBusinessTimeZone(business);
  const today = businessDateKey(new Date(), timeZone);
  if (!validSlowDay(dateKey, today)) return { error: "Pick a day in the next two weeks." };

  const due = await computeDueCustomers(business, createClient(), zonedTimeToUtc(dateKey, "12:00", timeZone), new Date());
  if (due.length === 0) return { error: "No customers are due by that day — try a later day." };

  const dayLabel = new Date(`${dateKey}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  const created = await createCampaign({
    name: `Fill my slow day — ${dayLabel}`,
    description: `Offer to customers due by ${dayLabel}.`,
    campaignType: "custom",
  });
  if (created.error || !created.id) return { error: created.error ?? "Couldn't create the campaign." };

  const added = await addRecipients(created.id, due.map((d) => d.customerId));
  if (added.error) return { error: added.error };
  // Fills the offer slot of the approved offer template ("…has a special
  // offer for you: {{3}}") outside the 24h window.
  const messageSet = await setCampaignMessage(created.id, {
    messageTemplate: `${offer} on ${dayLabel}`,
    tone: "friendly",
    language: "english",
  });
  if (messageSet.error) return { error: messageSet.error };

  revalidatePath("/campaigns");
  return { campaignId: created.id };
}
