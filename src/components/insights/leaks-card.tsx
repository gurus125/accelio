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
    { label: "Similar visits", rate: leak.usualRate, n: "usual", tone: "bg-slate-400" },
  ];
  return (
    <div className="mt-2 space-y-1.5" role="img" aria-label={`${pct(leak.rate)} did not come back in their usual time, against ${pct(leak.usualRate)} usually for similar visits`}>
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
              {report.judged.regulars > 0 && report.usual.regulars != null
                ? `After ${report.judged.regulars.toLocaleString("en-IN")} visits by regulars that Accelio can judge, the customer did not come back in their usual time ${pct(report.usual.regulars)} of the time. `
                : ""}
              {report.judged.firstVisits > 0 && report.usual.firstVisits != null ? `Of ${report.judged.firstVisits} new customers, ${pct(report.usual.firstVisits)} did not come back in the usual time. ` : ""}
              {report.note}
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
                    <p className="mt-2">
                      About <strong>{leak.excess}</strong> more than usual
                      {leak.stillAway === leak.lost ? "; none has been back since" : `; ${leak.stillAway} of the ${leak.lost} have not been back since`}.
                      {leak.monthly > 0 && (
                        <>
                          {" "}
                          If they stay away: about <strong>{formatINR(leak.monthly)}</strong> a month (estimated).
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-muted-foreground">{leak.advice}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <Why>
          <p>
            Every visit old enough to judge gets the same question: did the customer come back within their own usual time after it? A regular is judged
            once per visit; a new customer&apos;s first visit is judged on its own. &quot;Did not come back in time&quot; covers both customers who are gone
            and customers who came late; the card says how many have not been back at all.
          </p>
          <p>
            Accelio then compares like with like: visits with one staff member against visits with the others, one service against the rest, your busiest days
            against normal days, and (for new customers) a discounted first bill against a full-price one. Each visit is compared only with visits in the same
            two months, by customers who had a similar number of visits before. A service that nearly every visit includes can&apos;t be compared with &quot;the
            rest&quot;, and is left out. So are customers you marked as moved away.
          </p>
          <p>
            {report.compared ? `${report.compared} comparisons were made. ` : ""}The more things are compared, the more likely one looks bad by luck, so the bar
            rises with the number of comparisons. &quot;Clear&quot; means about a 1 in 100 chance that anything listed is a fluke; &quot;Worth watching&quot; about 1
            in 10. It shows where customers are lost, not why.
          </p>
        </Why>
      </CardContent>
    </Card>
  );
}
