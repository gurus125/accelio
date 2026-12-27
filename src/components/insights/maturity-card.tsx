import { CheckCircle2, Clock, GraduationCap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Maturity } from "@/lib/intelligence/history";

/**
 * A new salon's Insights: what Accelio can already tell them, and the date
 * each of the rest becomes ready. Shown until everything is ready, so no
 * card ever shows a confident number built on too few days.
 */
export function MaturityCard({ maturity }: { maturity: Maturity | null }) {
  if (!maturity || maturity.complete) return null;
  const ready = maturity.capabilities.filter((c) => c.ready);
  // Waiting items as a small timeline: nearest date first, then the ones that depend on activity, not on time.
  const waiting = maturity.capabilities
    .filter((c) => !c.ready)
    .sort((a, b) => (a.readyOn ?? "9999") .localeCompare(b.readyOn ?? "9999"));
  return (
    <Card className="border-brand-200 bg-brand-50/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <GraduationCap className="h-4 w-4 text-brand-600" /> What Accelio knows so far
        </CardTitle>
        <p className="text-sm">{maturity.headline}</p>
        <p className="text-sm text-muted-foreground" lang="hi">
          {maturity.headlineHi}
        </p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="h-2 rounded-full bg-muted" role="img" aria-label={`${maturity.percent}% ready`}>
          <div className="h-2 rounded-full bg-brand-600" style={{ width: `${Math.max(4, maturity.percent)}%` }} />
        </div>
        <ul className="space-y-2">
          {[...ready, ...waiting].map((c) => (
            <li key={c.key} className="flex items-start gap-2">
              {c.ready ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" /> : <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
              <span>
                <span className="block font-medium">{c.title}</span>
                <span className="block text-xs text-muted-foreground" lang="hi">
                  {c.titleHi}
                </span>
                <span className="block text-muted-foreground">{c.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Accelio compares your weeks and months only when it has enough of your own days behind it. Until then it shows the date it will be ready, not a
          guess.
        </p>
      </CardContent>
    </Card>
  );
}
