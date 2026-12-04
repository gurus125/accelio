import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership, type CurrentMembership } from "@/lib/business/queries";
import { canOpen, homeFor } from "./page-access";

/**
 * Call at the top of a page: someone whose role doesn't include this page
 * (src/lib/auth/page-access.ts) is sent to their own home (counter staff →
 * the counter). Returns the membership (null before sign-up / without
 * Supabase, when the page handles that itself).
 */
export async function guardPage(path: string): Promise<CurrentMembership | null> {
  if (!isSupabaseConfigured) return null;
  const membership = await getCurrentMembership();
  if (!membership) return null;
  if (!canOpen(membership.role, path)) redirect(homeFor(membership.role));
  return membership;
}
