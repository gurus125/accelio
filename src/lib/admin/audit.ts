import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlatformAdmin } from "./auth";

/** Every admin change is written down: who, what, which salon, the details. Never throws. */
export async function logAdminAction(
  supabase: SupabaseClient,
  admin: PlatformAdmin,
  action: string,
  entry: { businessId?: string | null; target?: string | null; details?: Record<string, unknown> } = {}
): Promise<void> {
  const { error } = await supabase.from("admin_audit_log").insert({
    admin_user_id: admin.userId,
    admin_email: admin.email,
    action,
    business_id: entry.businessId ?? null,
    target: entry.target ?? null,
    details: entry.details ?? {},
  });
  if (error) console.error("[admin] Couldn't write the audit log:", error.message);
}
