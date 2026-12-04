import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, CalendarX, Copy, HelpCircle, Shuffle, UserRound } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MapUnknownService, MergeNamesButton, RemoveAliasButton } from "@/components/insights/data-check-actions";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { createClient } from "@/lib/supabase/server";
import { loadIntelInputs } from "@/lib/intelligence/queries";
import { checkDataQuality, knownServiceChoices } from "@/lib/intelligence/data-quality";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Data check: messy history that would mislead the predictions, with one-tap fixes. Owner only. */
export default async function DataCheckPage() {
  await guardPage("/insights/data-check");
  if (!isSupabaseConfigured) redirect("/insights");
  const membership = await getCurrentMembership();
  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner") redirect("/dashboard");
  const business = membership.business;

  const supabase = createClient();
  const [inputs, aliasResult] = await Promise.all([
    loadIntelInputs(business, { supabase }),
    supabase.from("service_aliases").select("id, alias, service_name").eq("business_id", business.id).order("created_at", { ascending: false }).limit(200),
  ]);
  const report = checkDataQuality({ visits: inputs.visits, timeZone: inputs.ctx.timeZone });
  const nameById = new Map(inputs.customerRows.map((c) => [c.id, c.name]));
  const aliases = (aliasResult.data ?? []) as { id: string; alias: string; service_name: string }[];
  const choices = Array.from(new Set(knownServiceChoices().map((c) => c.label)));
  const customersWithVisits = new Set(inputs.visits.map((v) => v.customerId)).size;
  const nothingToFix =
    report.duplicates.length === 0 && !report.sameDateImport && report.nameVariants.length === 0 && report.unknownServices.length === 0;

  return (
    <>
      <TopBar
        title="Data check"
        subtitle={
          <Link href="/insights" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to insights
          </Link>
        }
      />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-8">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xl font-bold text-brand-700">
              {report.score}
            </div>
            <div className="text-sm">
              <p className="text-base font-semibold">
                {report.score >= 85 ? "Your bills are clean" : report.score >= 60 ? "A few things to tidy" : "Some history is confusing the predictions"}
              </p>
              <p className="text-muted-foreground">
                Score out of 100, from {inputs.visits.length.toLocaleString("en-IN")} service lines for {customersWithVisits.toLocaleString("en-IN")} customers. Fixes here
                never change your bills: Accelio just reads them better.
              </p>
            </div>
          </CardContent>
        </Card>

        {nothingToFix && (
          <Card>
            <CardContent className="p-5 text-sm text-muted-foreground">Nothing to fix right now. Accelio checks again every night.</CardContent>
          </Card>
        )}

        {report.sameDateImport && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarX className="h-4 w-4 text-amber-600" /> <T>One date on many customers</T>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                {report.sameDateImport.customers.toLocaleString("en-IN")} customers ({Math.round(report.sameDateImport.share * 100)}%) have their last visit on{" "}
                <strong>{formatDate(report.sameDateImport.date)}</strong>. That usually means an import used the upload date instead of the real last visit.
              </p>
              <p className="text-muted-foreground">
                Until they visit again, Accelio treats their dates as uncertain and won&apos;t count them as due. If you have the real dates, import the list again with a
                &quot;last visit&quot; column.
              </p>
              <Link href="/customers/import" className="inline-flex min-h-10 items-center font-semibold text-brand-700">
                Import again with real dates
              </Link>
            </CardContent>
          </Card>
        )}

        {report.nameVariants.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shuffle className="h-4 w-4 text-brand-600" /> <T>Same service, different names</T>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {report.nameVariants.slice(0, 20).map((g) => (
                <div key={g.keep} className="flex flex-col gap-2 border-b border-border pb-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                  <p>
                    <strong>{g.keep}</strong>
                    <span className="text-muted-foreground"> also written as </span>
                    {g.variants.map((v) => `“${v.name}” (${v.uses})`).join(", ")}
                  </p>
                  <MergeNamesButton keep={g.keep} variants={g.variants.map((v) => v.name)} />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {report.unknownServices.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <HelpCircle className="h-4 w-4 text-brand-600" /> <T>Unknown service names</T>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                Tell Accelio what these are so it knows how often customers need them. For your own special services, set the return days in{" "}
                <Link href="/settings" className="font-medium text-brand-700 underline">
                  Settings → Services
                </Link>
                .
              </p>
              {report.unknownServices.slice(0, 25).map((u) => (
                <div key={u.name} className="space-y-2 border-b border-border pb-3 last:border-0">
                  <p>
                    <strong>{u.name}</strong> <span className="text-muted-foreground">· used {u.uses} times</span>
                  </p>
                  <MapUnknownService name={u.name} suggestion={u.suggestion} choices={choices} />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {report.duplicates.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Copy className="h-4 w-4 text-amber-600" /> <T>Possible double entries</T>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-muted-foreground">
                Same customer, same service and amount, a few minutes apart. Accelio counts a day once for predictions, but your sales totals may include both.
              </p>
              <ul className="divide-y divide-border">
                {report.duplicates.slice(0, 30).map((d, i) => (
                  <li key={`${d.customerId}-${i}`} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <Link href={`/customers/${d.customerId}`} className="font-medium text-brand-700 underline">
                        {nameById.get(d.customerId) ?? "Customer"}
                      </Link>{" "}
                      · {d.service ?? "Visit"} · {d.amount != null ? formatINR(d.amount) : "no amount"}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(d.times[0]).toLocaleString("en-IN", { timeZone: inputs.ctx.timeZone, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="flex items-start gap-3 p-5 text-sm">
            <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <p>
              <strong>{report.thinCustomers.toLocaleString("en-IN")}</strong> customers have only one visit so far. Their predictions use what&apos;s normal for the
              service and get sharper with every visit; they&apos;re marked &quot;early guess&quot;.
            </p>
          </CardContent>
        </Card>

        {aliases.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-muted-foreground" /> <T>Your name fixes</T>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border text-sm">
                {aliases.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      “{a.alias}” → <strong>{a.service_name}</strong>
                    </span>
                    <RemoveAliasButton id={a.id} />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
