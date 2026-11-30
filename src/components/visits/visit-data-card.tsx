import Link from "next/link";
import { FileSpreadsheet, UserPlus } from "lucide-react";
import { agoText, visitDataIsStale } from "@/lib/marketing-mode/visits";

/** Dashboard (marketing mode): how fresh the visit data is, and the two ways to add visits. */
export function VisitDataCard({ lastAt }: { lastAt: string | null }) {
  const stale = visitDataIsStale(lastAt);
  return (
    <div className={`rounded-2xl border p-4 ${stale ? "border-amber-300 bg-amber-50" : "border-border bg-white"}`}>
      <p className="font-semibold">{stale ? "Upload today's visits to keep reminders on" : "Visits are up to date"}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Last visit added {agoText(lastAt)}.
        {stale ? " Reminders and the morning list wait until visits are updated, so nobody who already came is reminded." : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/visits/upload" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white">
          <FileSpreadsheet className="h-4 w-4" /> Upload bills file
        </Link>
        <Link href="/visits/new" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-white px-4 text-sm font-semibold">
          <UserPlus className="h-4 w-4" /> Add a visit
        </Link>
      </div>
    </div>
  );
}
