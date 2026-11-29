"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { isScreenLanguage } from "./ui-labels";

/** Settings -> Screen language: English only, or English + Hindi / Bengali. */
export async function updateScreenLanguage(language: string): Promise<{ error?: string }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  if (!isScreenLanguage(language)) return { error: "Choose a language." };
  const { error } = await createClient().from("businesses").update({ screen_language: language }).eq("id", business.id);
  if (error) return { error: "Couldn't save (is migration 0031 applied?)." };
  revalidatePath("/", "layout");
  return {};
}
