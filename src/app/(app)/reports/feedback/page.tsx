import Link from "next/link";
import { Phone, Star } from "lucide-react";
import { TopBar } from "@/components/layout/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { LOW_RATING, summarizeFeedback } from "@/lib/feedback/feedback";
import { summarizeReasons } from "@/lib/feedback/reasons";
import { T } from "@/components/i18n/screen-language";
import { formatPhone } from "@/lib/utils";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  customer_id: string;
  rating: number | null;
  comment: string | null;
  requested_at: string;
  rated_at: string | null;
  review_link_sent_at: string | null;
  owner_alerted_at: string | null;
  customers: { name: string; phone: string } | { name: string; phone: string }[] | null;
};

/** Feedback from the last 30 days (owner and manager). */
export default async function FeedbackReportPage() {
  await guardPage("/reports/feedback");
  const membership = isSupabaseConfigured ? await getCurrentMembership() : null;
  if (!membership || membership.role === "staff") {
    return (
      <>
        <TopBar title="Feedback" />
        <p className="p-4 text-sm text-muted-foreground sm:p-8">Only the owner or a manager can see feedback.</p>
      </>
    );
  }
  const { business } = membership;
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const rows = await fetchAllPages<Row>((a, b) =>
    createClient()
      .from("customer_feedback")
      .select("id, customer_id, rating, comment, requested_at, rated_at, review_link_sent_at, owner_alerted_at, customers(name, phone)")
      .eq("business_id", business.id)
      .gte("requested_at", since)
      .order("requested_at", { ascending: false })
      .order("id")
      .range(a, b)
      .then((r) => ({ data: r.data as Row[] | null, error: r.error }))
  ).catch(() => [] as Row[]);
  const s = summarizeFeedback(rows);
  const reasons = summarizeReasons(rows);
  const person = (r: Row) => (Array.isArray(r.customers) ? r.customers[0] : r.customers) ?? { name: "Customer", phone: "" };
  const rated = rows.filter((r) => r.rating != null).slice(0, 60);
  const maxBar = Math.max(1, ...s.distribution);

  return (
    <>
      <TopBar title="Feedback" subtitle="Last 30 days. Customers rate their visit 1 to 5 on WhatsApp." />
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 p-4 sm:p-8">
        {!business.feedback_enabled && (
          <Card className="space-y-2 p-4">
            <p className="font-semibold">Feedback is off</p>
            <p className="text-sm text-muted-foreground">Turn it on and add your Google review link in Settings.</p>
            <Link href="/settings#feedback" className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white">
              Open settings
            </Link>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {[
            ["Average", s.average != null ? `${s.average} ★` : "—"],
            ["Replied", s.responseRate != null ? `${s.answered} of ${s.asked}` : "—"],
            ["Google link sent", String(s.reviewLinksSent)],
            ["Unhappy (1–2)", String(s.low)],
          ].map(([k, v]) => (
            <Card key={k} className="p-3">
              <p className="text-xs text-muted-foreground">{k}</p>
              <p className="text-lg font-semibold">{v}</p>
            </Card>
          ))}
        </div>

        {s.answered > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Ratings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {[5, 4, 3, 2, 1].map((n) => (
                <div key={n} className="flex items-center gap-2 text-sm">
                  <span className="w-8 shrink-0">{n} ★</span>
                  <div className="h-3 flex-1 rounded-full bg-muted">
                    <div className={`h-3 rounded-full ${n <= LOW_RATING ? "bg-danger-500" : n === 3 ? "bg-amber-400" : "bg-success-500"}`} style={{ width: `${(s.distribution[n - 1] / maxBar) * 100}%` }} />
                  </div>
                  <span className="w-8 shrink-0 text-right text-muted-foreground">{s.distribution[n - 1]}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {reasons.unhappy > 0 && (
          <Card id="reasons">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                <T>Why customers are unhappy</T>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {reasons.headline && <p className="font-medium">{reasons.headline}</p>}
              {reasons.groups.length === 0 ? (
                <p className="text-muted-foreground">
                  {reasons.unhappy} rated 3 or lower but didn&apos;t write why. A quick call usually tells you.
                </p>
              ) : (
                <ul className="space-y-3">
                  {reasons.groups.map((g) => (
                    <li key={g.reason} className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{g.label}</p>
                        <p className="shrink-0 text-muted-foreground">
                          {g.count} · {g.share}%
                        </p>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-muted">
                        <div className="h-2 rounded-full bg-danger-500" style={{ width: `${g.share}%` }} />
                      </div>
                      {g.examples.map((e) => (
                        <p key={e} className="mt-1.5 text-muted-foreground">
                          &ldquo;{e}&rdquo;
                        </p>
                      ))}
                      <p className="mt-2 text-xs text-brand-700">What helps: {g.tip}</p>
                    </li>
                  ))}
                </ul>
              )}
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer font-medium text-brand-700">Why?</summary>
                <p className="mt-1">
                  Comments on ratings of 3 or lower ({reasons.withComment} of {reasons.unhappy} wrote one) are grouped by words in English, Hindi, Hinglish and Bengali (e.g. &ldquo;wait&rdquo;, &ldquo;mehenga&rdquo;, &ldquo;देर&rdquo;, &ldquo;নোংরা&rdquo;). A comment can count for more than one reason. No AI: you can read every comment behind each number.
                </p>
              </details>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Latest replies</CardTitle>
          </CardHeader>
          <CardContent>
            {rated.length === 0 ? (
              <p className="text-sm text-muted-foreground">No ratings yet. They appear here as customers reply.</p>
            ) : (
              <ul className="divide-y divide-border">
                {rated.map((r) => {
                  const p = person(r);
                  const low = (r.rating ?? 5) <= LOW_RATING;
                  return (
                    <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <Link href={`/customers/${r.customer_id}`} className="font-medium hover:underline">
                          {p.name}
                        </Link>
                        <p className={`flex items-center gap-1 text-sm ${low ? "text-danger-600" : "text-amber-600"}`}>
                          {Array.from({ length: r.rating ?? 0 }).map((_, i) => (
                            <Star key={i} className="h-3.5 w-3.5 fill-current" />
                          ))}
                          <span className="ml-1 text-xs text-muted-foreground">
                            {r.rated_at ? new Date(r.rated_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}
                            {r.review_link_sent_at ? " · Google link sent" : ""}
                          </span>
                        </p>
                        {r.comment && <p className="mt-1 text-sm text-muted-foreground">&ldquo;{r.comment}&rdquo;</p>}
                      </div>
                      {low && p.phone && (
                        <a href={`tel:${p.phone}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-semibold text-danger-600" aria-label={`Call ${p.name} ${formatPhone(p.phone)}`}>
                          <Phone className="h-4 w-4" /> Call
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
