import Link from "next/link";
import { ArrowRight, BellRing, CalendarDays, IndianRupee, Receipt, Sparkles, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { ExpectedCustomer } from "@/lib/intelligence/expected";
import { formatINR } from "@/lib/utils";
import { T } from "@/components/i18n/screen-language";

export interface TodayPanelData {
  salesToday: number | null;
  billsToday: number | null;
  totalCustomers: number;
  likelyThisWeek: number | null;
  monthlyAtRisk: number | null;
  expected: ExpectedCustomer[];
  slippingNames: string[];
  isOwner: boolean;
}

/** The salon dashboard's first screen: today's numbers, who's expected, what to do. */
export function TodayPanel({ data }: { data: TodayPanelData }) {
  return (
    <section className="space-y-4" data-tour="today-panel">
      <Link
        href="/counter"
        className="flex min-h-16 items-center justify-between rounded-2xl bg-brand-600 px-5 text-white shadow-lg shadow-brand-500/25 active:bg-brand-700"
      >
        <span className="flex items-center gap-3">
          <Receipt className="h-6 w-6" />
          <span>
            <span className="block text-lg font-semibold">
              <T>New bill</T>
            </span>
            <span className="block text-xs text-brand-100">Phone number first · about 10 seconds for a regular</span>
          </span>
        </span>
        <ArrowRight className="h-5 w-5" />
      </Link>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={IndianRupee} label="Sales today" value={data.salesToday === null ? "—" : formatINR(data.salesToday)} href="/reports/day" />
        <Tile icon={Receipt} label="Bills today" value={data.billsToday === null ? "—" : String(data.billsToday)} href="/reports/day" />
        <Tile icon={CalendarDays} label="Likely this week" value={data.likelyThisWeek === null ? "—" : String(data.likelyThisWeek)} href={data.isOwner ? "/insights" : undefined} />
        {data.isOwner ? (
          <Tile icon={BellRing} label="₹ at risk / month (est.)" value={data.monthlyAtRisk === null ? "—" : formatINR(data.monthlyAtRisk)} href="/insights" tone="warning" />
        ) : (
          <Tile icon={Users} label="Customers" value={String(data.totalCustomers)} href="/customers" />
        )}
      </div>

      {data.expected.length > 0 && (
        <Card>
          <CardContent className="p-4">
            <p className="mb-2 text-sm font-semibold"><T>Expected today</T></p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.expected.map((e) => (
                <li key={e.id}>
                  <Link href={`/customers/${e.id}`} className="flex min-h-12 flex-col justify-center rounded-xl bg-muted/50 px-3 py-2 hover:bg-muted">
                    <span className="text-sm font-medium">{e.name}</span>
                    <span className="text-xs text-muted-foreground">{e.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {data.isOwner && data.slippingNames.length > 0 && (
        <Link href="/insights" className="flex min-h-14 items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm hover:bg-amber-50">
          <Sparkles className="h-5 w-5 shrink-0 text-amber-600" />
          <span className="flex-1">
            <span className="font-semibold">
              {data.slippingNames.length} regular{data.slippingNames.length === 1 ? " is" : "s are"} slipping away:
            </span>{" "}
            {data.slippingNames.join(", ")}. See who to call in Insights.
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-amber-700" />
        </Link>
      )}
    </section>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  href,
  tone,
}: {
  icon: typeof Receipt;
  label: string;
  value: string;
  href?: string;
  tone?: "warning";
}) {
  const body = (
    <Card className="h-full transition-colors hover:bg-muted/30">
      <CardContent className="p-4">
        <span className={`mb-2 flex h-8 w-8 items-center justify-center rounded-lg ${tone === "warning" ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700"}`}>
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-xs text-muted-foreground">
          <T>{label}</T>
        </p>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
