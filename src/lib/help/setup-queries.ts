import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { BusinessRow } from "@/types/database";
import type { SetupState } from "./getting-started";

/** Counts for the getting-started checklist (head counts only, cheap). */
export async function loadSetupState(business: BusinessRow, supabase: SupabaseClient = createClient()): Promise<SetupState> {
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [services, staff, bills, connected, reminders] = await Promise.all([
    count(supabase.from("services").select("id", { count: "exact", head: true }).eq("business_id", business.id)),
    count(supabase.from("staff_members").select("id", { count: "exact", head: true }).eq("business_id", business.id)),
    count(supabase.from("bills").select("id", { count: "exact", head: true }).eq("business_id", business.id)),
    count(supabase.from("whatsapp_connections").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("connection_status", "connected")),
    count(
      supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id)
        .eq("status", "sent")
        .in("opportunity_type", ["due_to_return", "service_reminder"])
    ),
  ]);
  return { salonTypeSet: Boolean(business.salon_type), services, staff, bills, whatsappConnected: connected > 0, remindersSent: reminders };
}
