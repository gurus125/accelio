import { Megaphone, PauseCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

/** The announcement Accelio's admins set for every salon (migration 0049). Shows nothing if none, or before the migration. */
export async function PlatformAnnouncement() {
  let value: { text?: string; tone?: string } | null = null;
  try {
    const { data } = await createClient().rpc("platform_announcement");
    value = (data as { text?: string; tone?: string } | null) ?? null;
  } catch {
    value = null;
  }
  if (!value?.text) return null;
  const tone = value.tone === "warning" ? "bg-warning-50 text-warning-600" : value.tone === "success" ? "bg-success-50 text-success-600" : "bg-brand-50 text-brand-700";
  return (
    <div className={cn("flex items-start gap-2 px-4 py-2 text-sm print:hidden", tone)} role="status">
      <Megaphone className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{value.text}</p>
    </div>
  );
}

/** What a suspended salon sees instead of the app. */
export function SuspendedNotice({ reason }: { reason: string | null | undefined }) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-border bg-white p-6 text-center shadow-card">
        <PauseCircle className="mx-auto h-10 w-10 text-warning-600" />
        <h1 className="mt-3 text-xl font-semibold">Your Accelio account is paused</h1>
        <p className="mt-1 text-sm text-muted-foreground" lang="hi">
          आपका Accelio अकाउंट रोका गया है
        </p>
        {reason && <p className="mt-3 text-sm">Reason: {reason}</p>}
        <p className="mt-3 text-sm text-muted-foreground">Your customers and bills are safe. Please contact Accelio on WhatsApp to switch it back on.</p>
      </div>
    </div>
  );
}
