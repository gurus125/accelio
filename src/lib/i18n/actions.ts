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

/** Settings -> Screen language: Hindi/Bengali first (big) with small English, and the simple staff menu. */
export async function updateScreenOptions(options: { localFirst?: boolean; staffSimpleMenu?: boolean }): Promise<{ error?: string }> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change this." };
  }
  const patch: Record<string, boolean> = {};
  if (typeof options.localFirst === "boolean") patch.screen_language_first = options.localFirst;
  if (typeof options.staffSimpleMenu === "boolean") patch.staff_simple_menu = options.staffSimpleMenu;
  if (Object.keys(patch).length === 0) return {};
  const { error } = await createClient().from("businesses").update(patch).eq("id", business.id);
  if (error) return { error: "Couldn't save (is migration 0035 applied?)." };
  revalidatePath("/", "layout");
  return {};
}
