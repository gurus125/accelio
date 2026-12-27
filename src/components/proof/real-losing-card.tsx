import Link from "next/link";
import { TrendingDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { DAYS_FOR_REAL_NUMBER, type RealNumber } from "@/lib/proof/real-number";
import { formatINR } from "@/lib/utils";

/** Dashboard: the example until 2 weeks of bills (or a register import), then "From your own bills: …". */
export function RealLosingCard({ data }: { data: RealNumber }) {
  return (
    <Card className="border-rose-200 bg-rose-50/60">
      <CardContent className="flex items-start gap-3 p-4 text-sm">
        <TrendingDown className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        {data.ready && data.overdueRegulars === 0 ? (
          <div>
            <p className="font-semibold text-rose-800">
              {data.basis === "register" ? "From your register" : "From your own bills"}: no known regular is overdue right now.
            </p>
            <p className="mt-0.5 text-rose-800/80">
              Accelio shows who is late, and what they are worth, as customers come due.{" "}
              <Link href="/insights" className="font-medium underline">
                See Insights
              </Link>
            </p>
          </div>
        ) : data.ready ? (
          <div>
            <p className="font-semibold text-rose-800">
              {data.basis === "register" ? "From your register" : "From your own bills"}: {data.overdueRegulars}{" "}
              {data.basis === "register" ? "customer" : "regular"}
              {data.overdueRegulars === 1 ? " is" : "s are"} overdue, about {formatINR(data.monthlyAtRisk)} a month (estimated
              {data.basis === "register" ? " from last-visit dates and your prices" : ""}).
            </p>
            <p className="mt-0.5 text-rose-800/80">
              <Link href="/insights" className="font-medium underline">
                See who to remind
              </Link>{" "}
              before they&apos;re gone.
            </p>
          </div>
        ) : (
          <div>
            <p className="font-semibold text-rose-800">
              Your own &quot;₹ you&apos;re losing&quot; number appears after {DAYS_FOR_REAL_NUMBER} days of billing (day {data.daysSoFar} of {DAYS_FOR_REAL_NUMBER}).
            </p>
            <p className="mt-0.5 text-rose-800/80">
              Until then,{" "}
              <Link href="/check" className="font-medium underline">
                see what salons like yours lose
              </Link>
              .
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
