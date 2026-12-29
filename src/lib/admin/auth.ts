import { notFound } from "next/navigation";
import { cache } from "react";
import { getAuthUser } from "@/lib/business/queries";
import { isSupabaseConfigured } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { bootstrapEmails, can, resolveAdminRole, type AdminAction, type AdminRole } from "./roles";

export interface PlatformAdmin {
  userId: string;
  email: string;
  role: AdminRole;
}

/**
 * The signed-in user if they are an Accelio admin, else null. Checked on
 * every admin page and every admin action. The admin table is only
 * readable with the server's service-role key.
 */
export const getPlatformAdmin = cache(async (): Promise<PlatformAdmin | null> => {
  if (!isSupabaseConfigured) return null;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn("[admin] SUPABASE_SERVICE_ROLE_KEY is not set: the admin panel can't open. Add it to .env.local (or Vercel) and restart.");
    return null;
  }
  const user = await getAuthUser();
  if (!user?.email) return null;
  let tableRole: string | null = null;
  try {
    const { data } = await createAdminClient().from("platform_admins").select("role").eq("user_id", user.id).maybeSingle();
    tableRole = (data as { role?: string } | null)?.role ?? null;
  } catch {
    tableRole = null;
  }
  const role = resolveAdminRole(user.email, tableRole, bootstrapEmails(process.env.PLATFORM_ADMIN_EMAILS));
  return role ? { userId: user.id, email: user.email, role } : null;
});

/** For pages: anyone who is not an admin gets a plain "not found" (the panel's existence is not advertised). */
export async function requireAdmin(action: AdminAction = "view"): Promise<PlatformAdmin> {
  const admin = await getPlatformAdmin();
  if (!admin || !can(admin.role, action)) notFound();
  return admin;
}

/** For actions: the same check, as a result instead of a redirect. */
export async function adminFor(action: AdminAction): Promise<{ admin: PlatformAdmin } | { error: string }> {
  const admin = await getPlatformAdmin();
  if (!admin) return { error: "Not allowed." };
  if (!can(admin.role, action)) return { error: "Your admin role can't do this." };
  return { admin };
}
