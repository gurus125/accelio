"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { isValidReviewUrl } from "./feedback";

type Result = { error?: string };

export interface FeedbackSettingsInput {
  enabled: boolean;
  reviewUrl: string;
  delayHours: number;
  minRating: number;
}

/** Settings → Feedback & Google reviews. */
export async function saveFeedbackSettings(input: FeedbackSettingsInput): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  const url = input.reviewUrl.trim();
  if (url && !isValidReviewUrl(url)) return { error: "Paste the review link from your Google Business Profile (it starts with https://g.page/ or https://maps.app.goo.gl/)." };
  const delay = Math.round(Number(input.delayHours));
  if (!(delay >= 1 && delay <= 48)) return { error: "Choose when to ask (1 to 48 hours after the visit)." };
  const min = Math.round(Number(input.minRating));
  if (!(min >= 3 && min <= 5)) return { error: "Choose 3, 4 or 5." };
  const { error } = await createClient()
    .from("businesses")
    .update({ feedback_enabled: Boolean(input.enabled), google_review_url: url || null, feedback_delay_hours: delay, review_min_rating: min })
    .eq("id", business.id);
  if (error) return { error: "Couldn't save (is migration 0040 applied?)." };
  revalidatePath("/settings");
  return {};
}
