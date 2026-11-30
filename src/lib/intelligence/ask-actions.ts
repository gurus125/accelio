"use server";

import { requireOwner } from "@/lib/auth/access";
import { businessDateKey, getBusinessTimeZone } from "@/lib/dates";
import { answerQuestion, type AskAnswer } from "./ask";
import { getBusinessInsight } from "./queries";

/** Owner's question box: answered from their own data by fixed rules (no AI). */
export async function askAccelio(question: string): Promise<AskAnswer | { error: string }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can do that." };
  }
  const q = String(question ?? "").slice(0, 200);
  try {
    const insight = await getBusinessInsight(business);
    return answerQuestion(q, insight, businessDateKey(new Date(), getBusinessTimeZone(business)));
  } catch {
    return { error: "Couldn't answer right now. Please try again." };
  }
}
