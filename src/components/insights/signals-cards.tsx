import Link from "next/link";
import { AlertTriangle, Sprout, Users, UserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { BusinessInsight } from "@/lib/intelligence/business";
import { SEGMENT_LABELS, inSecondVisitWindow, type CustomerSegment } from "@/lib/intelligence/signals";
import { businessDateKeyFast } from "@/lib/dates";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

const SEGMENT_ORDER: CustomerSegment[] = ["gold", "regular", "new", "first_bill", "from_register", "big_occasional", "deal_seeker", "slipping", "one_time", "lost"];

/** Insights: customer groups, early warnings, first-timers and staff loyalty. */
export function SignalsCards({ insight, timeZone }: { insight: BusinessInsight; timeZone: string }) {
  const today = businessDateKeyFast(new Date(), timeZone);
  const withVisits = insight.customers.filter((c) => c.occasions > 0);
  const counts = new Map<CustomerSegment, number>();
  for (const c of withVisits) if (c.segment) counts.set(c.segment, (counts.get(c.segment) ?? 0) + 1);

  const warned = withVisits
    .filter((c) => (c.warnings?.length ?? 0) > 0)
    .sort((a, b) => (b.warnings?.[0]?.severity ?? 0) - (a.warnings?.[0]?.severity ?? 0) || b.expectedYearValue - a.expectedYearValue)
    .slice(0, 8);

  const firstTimers = withVisits.filter((c) => c.occasions === 1 && c.secondVisit && c.status !== "lost");
  const nudgeNow = firstTimers.filter((c) => c.secondVisit && inSecondVisitWindow(c.secondVisit, today));
  const firstReturn = insight.salon?.firstReturn ?? null;
  const loyalty = insight.staffLoyalty ?? [];

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-brand-600" /> <T>Your customer groups</T>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SEGMENT_ORDER.filter((s) => counts.get(s)).map((s) => (
              <li key={s} className="rounded-xl border border-border p-3 text-sm">
                <p className="flex items-center justify-between gap-2 font-semibold">
                  {SEGMENT_LABELS[s].label} <Badge variant="muted">{counts.get(s)}</Badge>
                </p>
                <p className="mt-0.5 text-muted-foreground">{SEGMENT_LABELS[s].hint}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {warned.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> <T>Early warning signs</T>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">Not lost yet, but something changed. A personal call or message now works best.</p>
            <ul className="divide-y divide-border">
              {warned.map((c) => (
                <li key={c.customer.id} className="py-2 text-sm">
                  <Link href={`/customers/${c.customer.id}`} className="font-medium text-brand-700 underline">
                    {c.customer.name}
                  </Link>
                  <span className="text-muted-foreground"> · {(c.warnings ?? []).map((w) => w.text).join(" · ")}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {firstTimers.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sprout className="h-4 w-4 text-success-600" /> <T>New customers: the second visit</T>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              {firstReturn
                ? `${Math.round(firstReturn.returnRate * 100)}% of your new customers come back. The ones who do usually return within ${firstReturn.days} days.`
                : "Once 5+ new customers have come back, Accelio learns how soon yours return."}
            </p>
            <p className="text-muted-foreground">
              {nudgeNow.length > 0
                ? `${nudgeNow.length} first-timer${nudgeNow.length === 1 ? " is" : "s are"} in the nudge window now. They're included in today's reminders (if they agreed to WhatsApp).`
                : `${firstTimers.length} first-timer${firstTimers.length === 1 ? "" : "s"} waiting for their second visit. Accelio nudges each one a little before most new customers return.`}
            </p>
          </CardContent>
        </Card>
      )}

      {loyalty.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="h-4 w-4 text-brand-600" /> <T>Customers loyal to one staff member</T>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {loyalty.slice(0, 6).map((s) => (
              <div key={s.staff} className={`rounded-xl border p-3 ${s.atRisk ? "border-danger-500/40 bg-danger-50" : "border-border"}`}>
                <p className="font-semibold">
                  {s.loyalCustomers.length} customers always go to {s.staff} · about {formatINR(Math.round(s.monthlyValue))} a month
                </p>
                {s.atRisk ? (
                  <p className="mt-0.5 text-danger-600">
                    {s.inactive ? `${s.staff} no longer works here.` : `${s.staff} hasn't served anyone in ${s.awayDays} days.`} Call these customers and introduce them to
                    someone else:
                  </p>
                ) : (
                  <p className="mt-0.5 text-muted-foreground">If {s.staff} is away or leaves, these are the customers to look after first:</p>
                )}
                <p className="mt-1">
                  {s.loyalCustomers.slice(0, 8).map((c, i) => (
                    <span key={c.id}>
                      {i > 0 && ", "}
                      <Link href={`/customers/${c.id}`} className="text-brand-700 underline">
                        {c.name}
                      </Link>
                    </span>
                  ))}
                  {s.loyalCustomers.length > 8 && ` and ${s.loyalCustomers.length - 8} more`}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
