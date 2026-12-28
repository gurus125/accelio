/**
 * The owner's big questions, answered from the salon's own bills:
 *
 *   salesBridge         why sales are up or down this week (exact split)
 *   valueConcentration  how much of the money comes from a few customers
 *   newCustomerKeeping  are new customers coming back more than before
 *   growthLevers        where the next ₹ a month can come from, sized
 *   simulate            what-if: more returning visits, a bigger bill…
 *
 * Pure (no Supabase). Every number says how it was worked out.
 */

import { addDaysToDateKey, type DateKey } from "@/lib/dates";
import { visitsKnown, type CustomerInsight } from "./engine";
import { newKnown, type DailyPoint, type ServiceTrend } from "./owner";
import type { ServicePair } from "./business";
import type { BusyHours } from "./busy-hours";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const inr = (n: number) => `₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${inr(n)}`;
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/* ------------------------------ Sales bridge ----------------------------- */

export interface BridgeDriver {
  key: "new_visits" | "returning_visits" | "average_bill" | "visits";
  label: string;
  labelHi: string;
  /** ₹ this driver moved sales by (they add up to the total change). */
  amount: number;
  detail: string;
  /** Where to act when this driver is pulling sales down. */
  fix: { text: string; href: string } | null;
}

export interface SalesBridge {
  /** Sales in the last 7 complete days. */
  week: number;
  /** A usual week: the 4 weeks before, averaged. */
  usual: number;
  change: number;
  changePct: number | null;
  drivers: BridgeDriver[];
  headline: string;
  headlineHi: string;
}

/**
 * Last 7 days against the 4 weeks before (as a weekly average), split
 * exactly into: new-customer visits, returning visits, and average bill.
 *   Δsales = Δnew × usual bill + Δreturning × usual bill + visits now × Δbill
 */
export function salesBridge(daily: DailyPoint[]): SalesBridge | null {
  if (daily.length < 35) return null;
  const last = daily.slice(-7);
  const before = daily.slice(-35, -7);
  const week = sum(last.map((d) => d.sales));
  const usual = sum(before.map((d) => d.sales)) / 4;
  const visitsNow = sum(last.map((d) => d.visits));
  const visitsUsual = sum(before.map((d) => d.visits)) / 4;
  if (visitsUsual < 3) return null;
  const newNow = sum(last.map((d) => d.newCustomers));
  const newUsual = sum(before.map((d) => d.newCustomers)) / 4;
  const retNow = visitsNow - newNow;
  const retUsual = visitsUsual - newUsual;
  const billUsual = usual / visitsUsual;
  const billNow = visitsNow > 0 ? week / visitsNow : billUsual;
  const change = week - usual;
  const billDriver: BridgeDriver = {
    key: "average_bill",
    label: "Average bill",
    labelHi: "औसत बिल",
    amount: Math.round(visitsNow * (billNow - billUsual)),
    detail: `${inr(billNow)} a visit vs ${inr(billUsual)} usually`,
    fix: { text: "Suggest add-ons that sell together", href: "/offers" },
  };
  // New vs returning is only known once the salon's first weeks are behind
  // both windows: before that a first bill is usually an old customer, and
  // splitting would invent a "new customers" story.
  const split = newKnown(last) && newKnown(before);
  const drivers: BridgeDriver[] = split
    ? [
        {
          key: "returning_visits",
          label: "Regulars coming back",
          labelHi: "लौटने वाले customers",
          amount: Math.round((retNow - retUsual) * billUsual),
          detail: `${Math.round(retNow)} returning visits vs ${retUsual.toFixed(1)} in a usual week`,
          fix: { text: "Remind the customers who are due", href: "/opportunities" },
        },
        {
          key: "new_visits",
          label: "New customers",
          labelHi: "नए customers",
          amount: Math.round((newNow - newUsual) * billUsual),
          detail: `${Math.round(newNow)} new customers vs ${newUsual.toFixed(1)} in a usual week`,
          fix: null,
        },
        billDriver,
      ]
    : [
        {
          key: "visits",
          label: "Customers coming in",
          labelHi: "आने वाले customers",
          amount: Math.round((visitsNow - visitsUsual) * billUsual),
          detail: `${Math.round(visitsNow)} visits vs ${visitsUsual.toFixed(1)} in a usual week`,
          fix: { text: "Remind the customers who are due", href: "/opportunities" },
        },
        billDriver,
      ];
  // Rounding: make the parts add up exactly to the change.
  const diff = Math.round(change) - sum(drivers.map((d) => d.amount));
  billDriver.amount += diff;
  drivers.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const changePct = usual > 0 ? change / usual : null;
  const biggest = drivers[0];
  const steady = changePct != null && Math.abs(changePct) < 0.05;
  const headline = steady
    ? `Sales this week are about the same as a usual week (${inr(week)}).`
    : `Sales this week: ${inr(week)}, ${change >= 0 ? "up" : "down"} ${inr(change)} on a usual week. Biggest reason: ${biggest.label.toLowerCase()} (${signed(biggest.amount)}).`;
  const headlineHi = steady
    ? `इस हफ़्ते की बिक्री आम हफ़्ते जैसी है (${inr(week)})।`
    : `इस हफ़्ते की बिक्री ${inr(week)}, आम हफ़्ते से ${inr(change)} ${change >= 0 ? "ज़्यादा" : "कम"}। सबसे बड़ा कारण: ${biggest.labelHi} (${signed(biggest.amount)})।`;
  return { week: Math.round(week), usual: Math.round(usual), change: Math.round(change), changePct, drivers, headline, headlineHi };
}

/* ---------------------------- Value concentration ------------------------ */

export interface ValueConcentration {
  customers: number;
  /** Share of all sales from the top 20% of customers. */
  topShare: number;
  topCount: number;
  /** Of the top customers, how many are late or slipping now, and their ₹ a month. */
  topAtRisk: number;
  topAtRiskMonthly: number;
  topAtRiskNames: string[];
  text: string;
}

export function valueConcentration(customers: CustomerInsight[]): ValueConcentration | null {
  const paying = customers.filter((c) => c.totalSpent > 0).sort((a, b) => b.totalSpent - a.totalSpent);
  if (paying.length < 10) return null;
  const total = sum(paying.map((c) => c.totalSpent));
  const topCount = Math.max(1, Math.round(paying.length * 0.2));
  const top = paying.slice(0, topCount);
  const topShare = total > 0 ? sum(top.map((c) => c.totalSpent)) / total : 0;
  const risky = top.filter((c) => c.status === "overdue" || c.status === "slipping" || c.status === "lost");
  const topAtRiskMonthly = Math.round(sum(risky.map((c) => c.monthlyAtRisk)));
  return {
    customers: paying.length,
    topShare,
    topCount,
    topAtRisk: risky.length,
    topAtRiskMonthly,
    topAtRiskNames: risky.slice(0, 5).map((c) => c.customer.name),
    text:
      `Your top ${topCount} customers (20%) bring ${Math.round(topShare * 100)}% of your sales.` +
      (risky.length ? ` ${risky.length} of them are late right now, worth about ${inr(topAtRiskMonthly)} a month.` : " All of them are coming on time."),
  };
}

/* ---------------------------- New customer keeping ----------------------- */

export interface KeepingMonth {
  month: string;
  label: string;
  firstTimers: number;
  cameBack: number;
  rate: number;
}

export interface NewCustomerKeeping {
  months: KeepingMonth[];
  latest: KeepingMonth | null;
  average: number | null;
  trend: "better" | "worse" | "steady" | null;
  text: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Of the customers whose first visit was in a month, how many came back at
 * all. Only months that ended 45+ days ago count, so everyone had time.
 */
export function newCustomerKeeping(customers: CustomerInsight[], today: DateKey, monthsBack = 6): NewCustomerKeeping {
  const cutoff = addDaysToDateKey(today, -45);
  const byMonth = new Map<string, { firstTimers: number; cameBack: number }>();
  for (const c of customers) {
    if (!c.firstDate || c.occasions < 1) continue;
    // Only customers Accelio knows were new: an old regular's first bill here always "comes back".
    if ((c.tenure ?? "new") !== "new") continue;
    const month = c.firstDate.slice(0, 7);
    const [y, m] = month.split("-").map(Number);
    const monthEnd = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01` as DateKey;
    if (monthEnd > cutoff) continue;
    const e = byMonth.get(month) ?? { firstTimers: 0, cameBack: 0 };
    e.firstTimers++;
    if (c.occasions >= 2) e.cameBack++;
    byMonth.set(month, e);
  }
  const months: KeepingMonth[] = Array.from(byMonth.entries())
    .filter(([, e]) => e.firstTimers >= 3)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-monthsBack)
    .map(([month, e]) => ({ month, label: `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`, ...e, rate: e.cameBack / e.firstTimers }));
  if (months.length < 2) return { months, latest: months[months.length - 1] ?? null, average: null, trend: null, text: null };
  const latest = months[months.length - 1];
  const earlier = months.slice(0, -1);
  const average = sum(earlier.map((m) => m.cameBack)) / Math.max(1, sum(earlier.map((m) => m.firstTimers)));
  const delta = latest.rate - average;
  const trend = delta >= 0.08 ? "better" : delta <= -0.08 ? "worse" : "steady";
  const text =
    trend === "better"
      ? `Better at keeping new customers: ${Math.round(latest.rate * 100)}% of ${latest.label} first-timers came back, vs ${Math.round(average * 100)}% before.`
      : trend === "worse"
        ? `Fewer new customers are coming back: ${Math.round(latest.rate * 100)}% of ${latest.label} first-timers, vs ${Math.round(average * 100)}% before. A second-visit offer helps.`
        : `About ${Math.round(average * 100)}% of new customers come back for a second visit, steady month to month.`;
  return { months, latest, average, trend, text };
}

/* ------------------------------ Growth levers ---------------------------- */

export interface GrowthLever {
  key: "win_back" | "new_to_regular" | "add_on" | "quiet_day" | "bill_size";
  title: string;
  titleHi: string;
  /** Conservative ₹ a month this lever can add. */
  monthly: number;
  how: string;
  basis: string;
  href: string;
}

export interface LeverInput {
  today: DateKey;
  customers: CustomerInsight[];
  daily: DailyPoint[];
  pairs: ServicePair[];
  trends: ServiceTrend[];
  /** Price list: knowledge key -> lowest price. */
  prices: Map<string, number>;
  busy: BusyHours | null;
  /** Reminder uplift measured from the hold-back group (0..1), if known. */
  measuredUplift: number | null;
  /** New customers' return rate (salon signal), if known. */
  firstReturnRate: number | null;
}

export function growthLevers(input: LeverInput): { levers: GrowthLever[]; total: number } {
  const levers: GrowthLever[] = [];
  const last90 = input.daily.slice(-90);
  const days = Math.max(1, last90.length);
  const perMonth = (x: number) => (x / days) * 30;
  const visits90 = sum(last90.map((d) => d.visits));
  const sales90 = sum(last90.map((d) => d.sales));
  const bill = visits90 > 0 ? sales90 / visits90 : null;
  // Ideas sized "per month" need a month of the salon's own days; fewer would be a guess scaled up.
  const monthSeen = last90.length >= 30;

  /* 1. Bring back regulars who are late (same rule as the win-back offer; long-lost ones aren't counted). */
  const late = input.customers.filter(
    (c) => visitsKnown(c) >= 2 && (c.status === "slipping" || (c.status === "overdue" && c.cycle != null && (c.daysSince ?? 0) >= c.cycle.days * 1.6))
  );
  const lateMonthly = sum(late.map((c) => c.monthlyAtRisk));
  const recovery = input.measuredUplift != null ? Math.min(0.5, Math.max(0.1, input.measuredUplift * 1.5)) : 0.25;
  if (late.length >= 3 && lateMonthly > 0) {
    levers.push({
      key: "win_back",
      title: `Bring back ${late.length} late regulars`,
      titleHi: `${late.length} देर कर रहे regulars को वापस लाएँ`,
      monthly: Math.round(lateMonthly * recovery),
      how: "Reminders and a win-back offer, before they settle into another salon.",
      basis: `They used to bring ${inr(lateMonthly)} a month; about ${Math.round(recovery * 100)}% of that is realistic to win back${input.measuredUplift != null ? " (from your measured reminder effect)" : ""}.`,
      href: "/offers",
    });
  }

  /* 2. Turn more new customers into regulars. */
  // New customers a month, from days where Accelio can tell new from old (a month of them at least).
  const knownDays = last90.filter((d) => !d.warmup);
  const newPerMonth = knownDays.length >= 30 ? (sum(knownDays.map((d) => d.newCustomers)) / knownDays.length) * 30 : 0;
  const regValues = input.customers.filter((c) => c.segment === "regular" || c.segment === "gold").map((c) => c.expectedYearValue).filter((v) => v > 0);
  const regularYear = median(regValues);
  const rate = input.firstReturnRate;
  if (newPerMonth >= 3 && regularYear && rate != null && rate < 0.75) {
    const gain = Math.min(0.15, 0.75 - rate);
    const extraRegulars = newPerMonth * gain;
    levers.push({
      key: "new_to_regular",
      title: "Turn more first-timers into regulars",
      titleHi: "ज़्यादा नए customers को regular बनाएँ",
      monthly: Math.round(extraRegulars * (regularYear / 12)),
      how: "A second-visit offer and a reminder at the right time after the first visit.",
      basis: `About ${Math.round(newPerMonth)} new customers a month; ${Math.round(rate * 100)}% come back now. ${Math.round(gain * 100)} more in every 100 makes about ${extraRegulars.toFixed(1)} extra regulars a month, each worth about ${inr(regularYear)} a year (this keeps adding up every month).`,
      href: "/offers",
    });
  }

  /* 3. Add-ons that sell together. */
  const occ = new Map<string, number>();
  for (const t of input.trends) occ.set(t.key, t.last90);
  let bestAddOn: GrowthLever | null = null;
  for (const p of monthSeen ? input.pairs : []) {
    for (const [base, addOn, share] of [
      [p.from, p.to, p.share],
      [p.to, p.from, (occ.get(p.to) ?? 0) > 0 ? p.together / (occ.get(p.to) ?? 1) : 0],
    ] as [string, string, number][]) {
      const addPrice = input.prices.get(addOn);
      const basePrice = input.prices.get(base);
      const baseVisits = occ.get(base) ?? 0;
      if (!addPrice || (basePrice != null && addPrice > basePrice) || baseVisits < 15 || share < 0.12 || share > 0.85) continue;
      const take = 0.15;
      // trends count visits in the last 90 days: a third of that is a month.
      const monthly = (baseVisits / 3) * (1 - share) * take * addPrice;
      const label = (k: string) => input.trends.find((t) => t.key === k)?.label ?? k;
      if (!bestAddOn || monthly > bestAddOn.monthly) {
        bestAddOn = {
          key: "add_on",
          title: `Offer ${label(addOn)} with ${label(base)}`,
          titleHi: `${label(base)} के साथ ${label(addOn)}`,
          monthly: Math.round(monthly),
          how: "Staff suggest it at the counter, and an add-on offer to regulars due soon.",
          basis: `${Math.round(share * 100)}% of ${label(base)} visits already include ${label(addOn)} (₹${addPrice}). If 15 in every 100 of the rest add it: about ${inr(monthly)} a month.`,
          href: "/offers",
        };
      }
    }
  }
  if (bestAddOn && bestAddOn.monthly > 0) levers.push(bestAddOn);

  /* 4. Fill the quiet day. */
  const q = input.busy?.enough ? input.busy.quietestDay : null;
  if (q && q.vsAveragePct >= 20 && bill && monthSeen) {
    const avgDay = q.billsPerWeek / Math.max(0.01, 1 - q.vsAveragePct / 100);
    const gap = Math.max(0, avgDay - q.billsPerWeek);
    const monthly = gap * 0.3 * 4.3 * bill;
    const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][q.weekday];
    if (monthly > 0) {
      levers.push({
        key: "quiet_day",
        title: `Fill your quiet ${day}`,
        titleHi: "ख़ाली दिन भरें",
        monthly: Math.round(monthly),
        how: `A slow-day offer for customers due that week; give staff their day off on ${day} otherwise.`,
        basis: `${day} gets about ${gap.toFixed(1)} fewer bills than an average day. Filling 3 in 10 of those empty slots at your ₹${Math.round(bill)} bill: ${inr(monthly)} a month.`,
        href: "/offers",
      });
    }
  }

  /* 5. A slightly bigger bill. */
  if (bill && visits90 >= 60 && monthSeen) {
    const monthly = perMonth(visits90) * 20;
    levers.push({
      key: "bill_size",
      title: "₹20 more on the average bill",
      titleHi: "औसत बिल ₹20 ज़्यादा",
      monthly: Math.round(monthly),
      how: "One add-on suggestion per visit, or a small price review on services customers accepted before.",
      basis: `About ${Math.round(perMonth(visits90))} visits a month at ₹${Math.round(bill)} each; ₹20 more per visit is ${inr(monthly)} a month.`,
      href: "/insights",
    });
  }

  levers.sort((a, b) => b.monthly - a.monthly);
  return { levers, total: Math.round(sum(levers.map((l) => l.monthly))) };
}

/* -------------------------------- What-if -------------------------------- */

export interface SimBase {
  /** A usual month: sales, visits and new customers (from the last 90 days). */
  monthlySales: number;
  monthlyVisits: number;
  /** Null in the salon's first weeks, when a first bill can't be told from an old customer. */
  monthlyNew: number | null;
  averageBill: number;
  /** New customers who come back (0..1). */
  firstReturnRate: number;
  /** What a regular brings in a year. */
  regularYearValue: number;
}

export interface SimChange {
  extraReturningVisits: number;
  billChange: number;
  extraNewCustomers: number;
}

export interface SimResult {
  monthlySales: number;
  monthlyGain: number;
  yearlyGain: number;
  parts: { label: string; monthly: number }[];
}

export function simBase(daily: DailyPoint[], firstReturnRate: number | null, customers: CustomerInsight[]): SimBase | null {
  const last90 = daily.slice(-90);
  if (last90.length < 30) return null;
  const days = last90.length;
  const visits = sum(last90.map((d) => d.visits));
  const sales = sum(last90.map((d) => d.sales));
  if (visits < 10) return null;
  const knownNew = last90.filter((d) => !d.warmup);
  const regYear = median(customers.filter((c) => c.segment === "regular" || c.segment === "gold").map((c) => c.expectedYearValue).filter((v) => v > 0)) ?? (sales / visits) * 10;
  return {
    monthlySales: Math.round((sales / days) * 30),
    monthlyVisits: Math.round((visits / days) * 30),
    monthlyNew: knownNew.length >= 21 ? Math.round((sum(knownNew.map((d) => d.newCustomers)) / knownNew.length) * 30) : null,
    averageBill: Math.round(sales / visits),
    firstReturnRate: firstReturnRate ?? 0.4,
    regularYearValue: Math.round(regYear),
  };
}

/** What a month looks like with these changes (new customers also become regulars at today's rate). */
export function simulate(base: SimBase, change: SimChange): SimResult {
  const bill = Math.max(0, base.averageBill + change.billChange);
  const returning = change.extraReturningVisits * bill;
  const billPart = base.monthlyVisits * change.billChange;
  const newFirst = change.extraNewCustomers * bill;
  // Of the extra new customers, today's share become regulars; count their first month of value only.
  const newRegulars = change.extraNewCustomers * base.firstReturnRate * (base.regularYearValue / 12);
  const parts = [
    { label: "More regulars coming back", monthly: Math.round(returning) },
    { label: "Bigger average bill", monthly: Math.round(billPart) },
    { label: "More new customers (first visit)", monthly: Math.round(newFirst) },
    { label: "…who then become regulars", monthly: Math.round(newRegulars) },
  ].filter((p) => p.monthly !== 0);
  const monthlyGain = Math.round(sum(parts.map((p) => p.monthly)));
  return { monthlySales: base.monthlySales + monthlyGain, monthlyGain, yearlyGain: monthlyGain * 12, parts };
}
