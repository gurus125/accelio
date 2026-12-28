import { Droplets } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/utils";
import { Why } from "@/components/insights/owner-cards";
import type { Leak, LeakReport } from "@/lib/intelligence/leaks";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** One comparison as two bars: with this thing, and without it. */
function Compare({ leak }: { leak: Leak }) {
  const max = Math.max(leak.rate, leak.usualRate, 0.01);
  const rows = [
    { label: leak.factor === "busy_day" ? "Busiest days" : leak.factor === "discounted" ? "On a discount" : leak.value, rate: leak.rate, n: `${leak.lost} of ${leak.n}`, tone: "bg-danger-500" },
    { label: "Similar customers", rate: leak.usualRate, n: "usual", tone: "bg-slate-400" },
  ];
  return (
    <div className="mt-2 space-y-1.5" role="img" aria-label={`${pct(leak.rate)} did not come back, against ${pct(leak.usualRate)} usually for similar customers`}>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-xs">
          <span className="w-24 shrink-0 truncate text-muted-foreground">{r.label}</span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span className={`block h-full rounded-full ${r.tone}`} style={{ width: `${Math.max(3, (r.rate / max) * 100)}%` }} />
          </span>
          <span className="w-24 shrink-0 text-right tabular-nums">
            {pct(r.rate)} <span className="text-muted-foreground">({r.n})</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Insights: where more customers than usual never come back. Owner only
 * (the page is), because it can name a staff member.
 */
export function LeaksCard({ report }: { report: LeakReport | null }) {
  if (!report) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Droplets className="h-4 w-4 text-rose-500" /> Where customers are being lost
        </CardTitle>
        <p className="text-sm text-muted-foreground" lang="hi">
          ग्राहक कहाँ छूट रहे हैं
        </p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!report.enough ? (
          <p className="text-muted-foreground">{report.note}</p>
        ) : (
          <>
            <p>
              Of {report.judged.regulars} regulars Accelio can judge, {report.usual.regulars != null ? pct(report.usual.regulars) : "—"} did not come back
              {report.judged.firstVisits > 0 && report.usual.firstVisits != null ? `; of ${report.judged.firstVisits} new customers, ${pct(report.usual.firstVisits)}` : ""}. {report.note}
            </p>
            {report.leaks.length > 0 && (
              <ul className="space-y-3">
                {report.leaks.map((leak) => (
                  <li key={leak.key} className="rounded-xl border border-border p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold leading-snug">{leak.headline}</p>
                      <Badge variant={leak.strength === "clear" ? "danger" : "muted"}>{leak.strength === "clear" ? "Clear" : "Worth watching"}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground" lang="hi">
                      {leak.headlineHi}
                    </p>
                    <Compare leak={leak} />
                    {leak.monthly > 0 && (
                      <p className="mt-2">
                        About <strong>{Math.round(leak.excess)}</strong> more customers lost than usual, worth about <strong>{formatINR(leak.monthly)}</strong> a month
                        (estimated).
                      </p>
                    )}
                    <p className="mt-1 text-muted-foreground">{leak.advice}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <Why>
          <p>
            Each customer is judged once, by their latest visit that is old enough for a no-show to be visible. If they came again after it, that visit kept them;
            if not, it lost them. Regulars and first visits are compared separately.
          </p>
          <p>
            Accelio then compares like with like: visits with one staff member against visits with the others, one service against the rest, your busiest days
            against normal days, discounted bills against full-price ones. A customer of 20 visits is far less likely to leave than one of 2, so each customer
            is compared with others who had a similar number of visits before. A service that nearly every visit includes can&apos;t be compared with &quot;the
            rest&quot;, and is left out.
          </p>
          <p>
            &quot;Clear&quot; means the gap is too big to be chance. &quot;Worth watching&quot; means it could still be chance, because many things are compared at once.
            It shows where customers are lost, not why.
          </p>
        </Why>
      </CardContent>
    </Card>
  );
}
