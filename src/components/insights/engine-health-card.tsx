import Link from "next/link";
import { ArrowRight, Gauge, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { describeBacktest, type BacktestReport } from "@/lib/intelligence/backtest";
import type { InsightSnapshotRow } from "@/lib/intelligence/cache";
import { weekOverWeek } from "@/lib/intelligence/trends";
import { T } from "@/components/i18n/screen-language";

const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)}%`);

/**
 * How much to trust Accelio for this salon: the nightly accuracy test, the
 * data check score, and how the numbers moved since last week.
 */
export function EngineHealthCard({ snapshot, history }: { snapshot: InsightSnapshotRow | null; history: InsightSnapshotRow[] }) {
  const backtest = (snapshot?.backtest ?? null) as BacktestReport | null;
  const quality = snapshot?.data_quality_score ?? null;
  const trend = weekOverWeek(history);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-brand-600" />
          <T>How accurate is Accelio?</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div>
          <p>{backtest ? describeBacktest(backtest) : "The accuracy test runs every night once you have a few weeks of bills."}</p>
          {backtest?.enoughData && (
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Within ±5 days" value={pct(backtest.dateHitRate)} />
              <Stat label="Inside the range" value={pct(backtest.rangeCoverage)} />
              <Stat label="Typical miss" value={backtest.medianErrorDays == null ? "—" : `${backtest.medianErrorDays} days`} />
              <Stat label="Picks the right people" value={pct(backtest.auc)} />
            </dl>
          )}
          {backtest?.enoughData && backtest.calibration.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-muted-foreground">When Accelio says a chance, does it happen?</summary>
              <table className="mt-2 w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 font-medium">Accelio said</th>
                    <th className="py-1 font-medium">Customers</th>
                    <th className="py-1 font-medium">Really came</th>
                  </tr>
                </thead>
                <tbody>
                  {backtest.calibration.map((b) => (
                    <tr key={b.label} className="border-t border-border">
                      <td className="py-1">{pct(b.predicted)}</td>
                      <td className="py-1">{b.customers}</td>
                      <td className="py-1">{pct(b.actual)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
          <Gauge className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <div className="flex-1">
            <p className="font-medium">
              <T>Data check</T>: {quality == null ? "not run yet" : `${quality}/100`}
            </p>
            <p className="text-muted-foreground">
              {quality == null
                ? "Accelio checks your bills for double entries and messy service names."
                : quality >= 85
                  ? "Your bills are clean enough to learn from."
                  : "A few things in your bills confuse the predictions. Fixing them takes a minute."}
            </p>
            <Link href="/insights/data-check" className="mt-1 inline-flex min-h-10 items-center gap-1 font-semibold text-brand-700">
              Open data check <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {trend && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {trend.map((t) => (
              <div key={t.label} className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{t.label}</p>
                <p className="mt-0.5 flex items-center gap-1 font-semibold">
                  {t.lastWeek} → {t.thisWeek}
                  {t.better === true && <TrendingUp className="h-4 w-4 text-success-600" aria-label="better" />}
                  {t.better === false && <TrendingDown className="h-4 w-4 text-danger-600" aria-label="worse" />}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold">{value}</dd>
    </div>
  );
}
