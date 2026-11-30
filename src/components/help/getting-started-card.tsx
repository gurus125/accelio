import Link from "next/link";
import { CheckCircle2, Circle, Rocket } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { setupProgress, type SetupStep } from "@/lib/help/getting-started";
import { WatchHow } from "./watch-how";
import { T } from "@/components/i18n/screen-language";

/** Dashboard: "Getting started 3 of 6", each step with its how-to video. Hidden once everything is done. */
export function GettingStartedCard({ steps }: { steps: SetupStep[] }) {
  const p = setupProgress(steps);
  if (p.complete) return null;
  const next = steps.find((s) => !s.done);
  return (
    <Card className="border-brand-200" data-tour="getting-started">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Rocket className="h-4 w-4 text-brand-600" /> <T>Getting started</T>
          </span>
          <span className="text-sm font-normal text-muted-foreground">
            {p.done} of {p.total} done
          </span>
        </CardTitle>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round((p.done / p.total) * 100)}%` }} />
        </div>
      </CardHeader>
      <CardContent>
        <ol className="divide-y divide-border">
          {steps.map((s) => (
            <li key={s.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <Link href={s.href} className="flex min-h-11 items-start gap-3">
                {s.done ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-600" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />}
                <span>
                  <span className={`block font-medium ${s.done ? "text-muted-foreground line-through" : ""} ${next?.key === s.key ? "text-brand-700" : ""}`}>{s.label}</span>
                  <span className="block text-sm text-muted-foreground">{s.hint}</span>
                </span>
              </Link>
              {!s.done && <WatchHow guide={s.guide} className="self-start sm:self-auto" />}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
