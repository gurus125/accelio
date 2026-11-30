import Link from "next/link";
import { GraduationCap, MessageCircle, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AllowancePlan, RateRow, StoredLearning } from "@/lib/intelligence/learning";
import { SEGMENT_LABELS, type CustomerSegment } from "@/lib/intelligence/signals";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)}%`);
const DIMENSIONS: { key: RateRow["dimension"]; title: string }[] = [
  { key: "kind", title: "Message" },
  { key: "language", title: "Language" },
  { key: "band", title: "Time of day" },
  { key: "weekday", title: "Day" },
  { key: "discount", title: "Discount" },
];

/** Insights: what Accelio learned from past sends, and how this month's messages are best spent. */
export function LearningCard({ learning, allowance }: { learning: StoredLearning | null | undefined; allowance: AllowancePlan | null }) {
  const works = learning?.works;
  const perSegment = (learning?.perSegment ?? []).filter((s) => s.segment !== "all" && s.uplift != null);
  const overall = learning?.perSegment.find((s) => s.segment === "all");

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <GraduationCap className="h-4 w-4 text-brand-600" /> <T>What Accelio learned from your messages</T>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {allowance && (
          <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-3">
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
            <div>
              {allowance.candidates === 0 ? (
                <p>No customers need a reminder before the month ends. Your {allowance.remaining.toLocaleString("en-IN")} messages are safe.</p>
              ) : (
                <p className="font-medium">
                  Your {allowance.remaining.toLocaleString("en-IN")} messages left this month → about {formatINR(allowance.expectedRupees)} (estimated), from the{" "}
                  {allowance.covered.toLocaleString("en-IN")} customers most worth reminding.
                </p>
              )}
              {allowance.candidates > allowance.remaining && (
                <p className="mt-1 text-muted-foreground">
                  {(allowance.candidates - allowance.remaining).toLocaleString("en-IN")} more customers are worth a message (about{" "}
                  {formatINR(allowance.allCandidatesRupees - allowance.expectedRupees)} more).{" "}
                  <Link href="/billing" className="font-medium text-brand-700 underline">
                    Add a top-up
                  </Link>
                  . Until then Accelio saves messages for the customers worth the most.
                </p>
              )}
            </div>
          </div>
        )}

        {!works || works.overall.sent < 20 ? (
          <p className="text-muted-foreground">
            Once you&apos;ve sent 20+ reminders or offers, Accelio shows which messages, languages, days and discounts bring customers back for your salon.
          </p>
        ) : (
          <div className="space-y-3">
            <p>
              <MessageCircle className="mr-1 inline h-4 w-4 text-brand-600" />
              {pct(works.overall.rate)} of customers came back within 14 days of a message ({works.overall.returned} of {works.overall.sent}).
            </p>
            {Object.values(works.best).length > 0 && (
              <ul className="list-disc space-y-1 pl-5">
                {Object.values(works.best).map((b) =>
                  b ? (
                    <li key={`${b.dimension}-${b.value}`}>
                      <strong>{b.label}</strong> works best ({pct(b.rate)} came back, {Math.round((b.lift - 1) * 100)}% better than usual).
                    </li>
                  ) : null
                )}
              </ul>
            )}
            <details>
              <summary className="cursor-pointer text-muted-foreground">See all the numbers</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {DIMENSIONS.map((d) => {
                  const rows = works.rows.filter((r) => r.dimension === d.key);
                  if (rows.length < 2) return null;
                  return (
                    <table key={d.key} className="w-full text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th className="py-1 font-medium">{d.title}</th>
                          <th className="py-1 font-medium">Sent</th>
                          <th className="py-1 font-medium">Came back</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.value} className="border-t border-border">
                            <td className="py-1">{r.label}</td>
                            <td className="py-1">{r.sent}</td>
                            <td className="py-1">{pct(r.rate)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                &quot;Came back&quot; means a visit within 14 days. Some would have come anyway; the hold-back comparison below measures what the reminder itself
                adds.
              </p>
            </details>
          </div>
        )}

        {learning?.offer && (
          <p>
            <strong>Offers:</strong> {learning.offer.reason}
          </p>
        )}

        <div>
          <p className="font-medium">Do reminders work for each group?</p>
          {perSegment.length === 0 ? (
            <p className="text-muted-foreground">
              Needs 20+ reminded and 20+ held-back customers in a group (Money back). Until then every group gets reminders
              {overall?.uplift != null ? `; overall, reminders bring back ${Math.round(overall.uplift * 100)} more customers in 100` : ""}.
            </p>
          ) : (
            <table className="mt-2 w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 font-medium">Group</th>
                  <th className="py-1 font-medium">Reminded</th>
                  <th className="py-1 font-medium">Not reminded</th>
                  <th className="py-1 font-medium">Effect</th>
                </tr>
              </thead>
              <tbody>
                {perSegment.map((s) => (
                  <tr key={s.segment} className="border-t border-border">
                    <td className="py-1">{SEGMENT_LABELS[s.segment as CustomerSegment]?.label ?? s.segment}</td>
                    <td className="py-1">{pct(s.messagedReturned / s.messaged)} came</td>
                    <td className="py-1">{pct(s.heldBackReturned / s.heldBack)} came</td>
                    <td className="py-1">{s.comesAnyway ? "Comes anyway: messages saved" : `+${Math.round((s.uplift ?? 0) * 100)} in 100`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
