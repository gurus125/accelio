import { AlertTriangle, CalendarClock, Sparkles, UserRound } from "lucide-react";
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
export function CustomerRhythmCard({ summary, footer }: { summary: RhythmSummary; footer?: React.ReactNode }) {
  if (!summary.every) return footer ? <Card className="p-5">{footer}</Card> : null;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-600" />
        <h3 className="text-sm font-semibold"><T>Accelio insight</T></h3>
        {summary.status && <Badge variant={BADGE[summary.status]}>{summary.statusLabel}</Badge>}
        {summary.trust && <Badge variant={summary.trust.level === "high" ? "success" : "muted"}>{summary.trust.label}</Badge>}
      </div>
      <p className="mt-3 text-base font-medium">
        {summary.every}
        {summary.due && <> · {summary.due}</>}
        {summary.stillYoursPct !== null && <> · {summary.stillYoursPct}% still yours</>}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {[summary.value, summary.usualDay].filter(Boolean).join(" · ")}
      </p>
      {summary.segment && (
        <p className="mt-3 text-sm">
          <Badge variant="outline">{summary.segment.label}</Badge> <span className="text-muted-foreground">{summary.segment.hint}</span>
        </p>
      )}
      {summary.nextVisit && (
        <p className="mt-3 flex items-start gap-2 text-sm">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <span>
            <span className="font-medium">{summary.nextVisit}</span>
            {summary.nextVisitWhy.length > 0 && <span className="text-muted-foreground"> · {summary.nextVisitWhy.join(" · ")}</span>}
          </span>
        </p>
      )}
      {summary.secondVisit && <p className="mt-2 text-sm text-muted-foreground">{summary.secondVisit}</p>}
      {summary.sendTime && <p className="mt-2 text-sm text-muted-foreground">{summary.sendTime}</p>}
      {summary.favouriteStaff && (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <UserRound className="h-4 w-4" /> Usually sees {summary.favouriteStaff}
        </p>
      )}
      {summary.warnings.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {summary.warnings.map((w) => (
            <li key={w.text} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${w.severity >= 3 ? "bg-danger-50 text-danger-600" : "bg-amber-50 text-amber-800"}`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w.text}
            </li>
          ))}
        </ul>
      )}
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
      {summary.why.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-brand-700">Why does Accelio think this?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {summary.why.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          {summary.trust && <p className="mt-2 text-xs text-muted-foreground">{summary.trust.explain}</p>}
        </details>
      )}
      {footer}
    </Card>
  );
}
