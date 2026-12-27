import Link from "next/link";
import { TrendingDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { DAYS_FOR_REAL_NUMBER, type RealNumber } from "@/lib/proof/real-number";
import { formatINR } from "@/lib/utils";

const SOURCE = { bills: "From your own bills", register: "From your register", both: "From your bills and your register" } as const;

/** Dashboard: the example until 2 weeks of bills (or a register import), then "From your own bills: …". */
export function RealLosingCard({ data }: { data: RealNumber }) {
  return (
    <Card className="border-rose-200 bg-rose-50/60">
      <CardContent className="flex items-start gap-3 p-4 text-sm">
        <TrendingDown className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        {data.ready && data.overdueRegulars === 0 ? (
          <div>
            <p className="font-semibold text-rose-800">
              {SOURCE[data.basis]}: no known regular is overdue right now.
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
              {SOURCE[data.basis]}: {data.overdueRegulars} {data.basis === "bills" ? "regular" : "customer"}
              {data.overdueRegulars === 1 ? " is" : "s are"} overdue, about {formatINR(data.monthlyAtRisk)} a month (estimated
              {data.basis === "register" ? " from last-visit dates and your prices" : data.basis === "both" ? "; for register customers from their last-visit date and your prices" : ""}).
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
