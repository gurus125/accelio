import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { RhythmSummary } from "@/lib/intelligence/describe";
import type { ReturnStatus } from "@/lib/intelligence/models";
import { STATUS_LABELS } from "@/lib/intelligence/models";
import { T } from "@/components/i18n/screen-language";

const BADGE: Record<ReturnStatus, "muted" | "default" | "warning" | "danger" | "outline"> = {
  early: "muted",
  due_soon: "outline",
  due: "default",
  overdue: "warning",
  slipping: "danger",
  lost: "muted",
};

/** Accelio Intelligence on the customer page: their rhythm in plain words. */
export function CustomerRhythmCard({ summary }: { summary: RhythmSummary }) {
  if (!summary.every) return null;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-600" />
        <h3 className="text-sm font-semibold"><T>Accelio insight</T></h3>
        {summary.status && <Badge variant={BADGE[summary.status]}>{summary.statusLabel}</Badge>}
        {summary.confidence === "low" && <span className="text-xs text-muted-foreground">(early estimate: few visits so far)</span>}
      </div>
      <p className="mt-3 text-base font-medium">
        {summary.every}
        {summary.due && <> · {summary.due}</>}
        {summary.stillYoursPct !== null && <> · {summary.stillYoursPct}% still yours</>}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {[summary.value, summary.usualDay].filter(Boolean).join(" · ")}
      </p>
      {summary.services.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {summary.services.map((s) => (
            <li key={s.label} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
              <span className="font-medium">{s.label}</span>
              <span className="text-muted-foreground">
                {s.every ? `${s.every} · ` : ""}last {s.last}
                {s.due ? ` · ${s.due}` : ""}
              </span>
              {s.status && s.status !== "early" && <Badge variant={BADGE[s.status]}>{STATUS_LABELS[s.status]}</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
