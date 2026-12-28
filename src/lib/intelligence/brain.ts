/**
 * Accelio's brief: the salon's best moves this week, ranked.
 *
 * Every part of Accelio Intelligence answers one question (who is due,
 * which offer pays, which staff's regulars are drifting, is the month on
 * target…). The brief puts them side by side and ranks them by expected
 * ₹ × urgency × how sure Accelio is, so the owner sees the few things
 * that matter most, in order, with the reason for each.
 *
 * Pure (no Supabase).
 */

import type { DateKey } from "@/lib/dates";
import type { BusinessInsight } from "./business";
import type { BusyHours } from "./busy-hours";
import type { TargetPace } from "./monthly";
import type { OfferPlanResult } from "@/lib/offers/planner";
import type { GrowthLever, SalesBridge } from "./levers";

export type BriefKind = "reminders" | "offer" | "staff" | "price" | "target" | "quiet_day" | "grow" | "data" | "sales" | "leak";
export type BriefUrgency = "today" | "this_week" | "soon";

export interface BriefAction {
  key: string;
  kind: BriefKind;
  title: string;
  titleHi: string;
  /** Estimated ₹ this action can bring (or protect) this month; null when it can't be priced honestly. */
  impact: number | null;
  urgency: BriefUrgency;
  effort: "1 tap" | "2 minutes" | "a few calls" | "a decision";
  confidence: "high" | "medium" | "low";
  why: string[];
  href: string;
  cta: string;
  /** Ranking score (internal, shown nowhere). */
  score: number;
}

export interface BrainBrief {
  /** One line for the top of the screen. */
  headline: string;
  headlineHi: string;
  /** Sum of the priced actions. */
  totalImpact: number;
  actions: BriefAction[];
  /** Good news and trends worth knowing (no action needed). */
  watch: string[];
}

export interface BrainInput {
  today: DateKey;
  insight: Pick<BusinessInsight, "customers" | "remindToday" | "expectedGainToday" | "upliftMeasured" | "staffLoyalty" | "serviceTrends" | "monthlyAtRisk" | "retentionScore"> &
    Partial<Pick<BusinessInsight, "leaks">>;
  offers: OfferPlanResult | null;
  target: TargetPace | null;
  busy: BusyHours | null;
  /** Why sales moved this week (owner only). */
  bridge?: SalesBridge | null;
  /** Where the next ₹ a month can come from (owner only). */
  levers?: GrowthLever[];
  /** Owner-only parts (money, staff) are left out for managers. */
  role?: "owner" | "manager";
  maxActions?: number;
}

const URGENCY_WEIGHT: Record<BriefUrgency, number> = { today: 1.5, this_week: 1.2, soon: 1 };
const CONFIDENCE_WEIGHT = { high: 1.15, medium: 1, low: 0.8 } as const;
/** Stand-in ₹ for actions that can't be priced, so they still rank sensibly. */
const UNPRICED: Record<BriefKind, number> = { reminders: 0, offer: 0, staff: 0, price: 900, target: 1200, quiet_day: 500, grow: 300, data: 1500, sales: 1000, leak: 800 };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_HI = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function scored(a: Omit<BriefAction, "score">): BriefAction {
  const value = a.impact ?? UNPRICED[a.kind];
  return { ...a, score: Math.round(value * URGENCY_WEIGHT[a.urgency] * CONFIDENCE_WEIGHT[a.confidence]) };
}

export function brainBrief(input: BrainInput): BrainBrief {
  const { insight, offers, target, busy } = input;
  const owner = (input.role ?? "owner") === "owner";
  const actions: BriefAction[] = [];
  const watch: string[] = [];

  /* Not enough history yet: the one thing to do is bill every customer by phone. */
  const withVisits = insight.customers.filter((c) => c.occasions > 0).length;
  if (offers && !offers.enoughData) {
    actions.push(
      scored({
        key: "data",
        kind: "data",
        title: "Bill every customer with their phone number",
        titleHi: "हर customer का बिल उनके फ़ोन नंबर से बनाएँ",
        impact: null,
        urgency: "today",
        effort: "2 minutes",
        confidence: "high",
        why: [
          `Accelio knows ${withVisits} customers so far. From ${15} it starts finding offers and reminders that pay.`,
          "Every bill with a phone number teaches it each customer's rhythm.",
        ],
        href: "/counter",
        cta: "Open the counter",
      })
    );
  }

  /* 1. Today's reminders. */
  if (insight.remindToday.length > 0 && insight.expectedGainToday > 0) {
    const n = insight.remindToday.length;
    actions.push(
      scored({
        key: "reminders",
        kind: "reminders",
        title: `Remind ${n} customer${n === 1 ? "" : "s"} who are due now`,
        titleHi: `${n} customers को आज रिमाइंडर भेजें`,
        impact: Math.round(insight.expectedGainToday),
        urgency: "today",
        effort: "1 tap",
        confidence: insight.upliftMeasured ? "high" : "medium",
        why: [
          `They're at the point in their own rhythm where a reminder works best; waiting makes it less likely they come.`,
          insight.upliftMeasured
            ? "The ₹ uses your own measured reminder effect (hold-back group)."
            : "The ₹ uses a careful starting estimate until your hold-back group measures your own.",
        ],
        href: "/opportunities",
        cta: "See who's due",
      })
    );
  }

  /* 2. The best smart offers. */
  for (const plan of (offers?.plans ?? []).slice(0, 3)) {
    const timeBound = plan.type === "slow_day" || plan.type === "festival";
    actions.push(
      scored({
        key: `offer:${plan.key}`,
        kind: "offer",
        title: plan.title,
        titleHi: plan.titleHi,
        impact: plan.expected.net,
        urgency: timeBound || plan.type === "win_back" || plan.type === "second_visit" ? "this_week" : "soon",
        effort: "1 tap",
        confidence: plan.confidence,
        why: [
          `${plan.audience}. Offer: ${plan.offerTextEn}.`,
          `About ${plan.expected.extraVisits} extra visits; ${inr(plan.expected.net)} after the discount (${inr(plan.expected.low)}–${inr(plan.expected.high)}).`,
          ...plan.why.slice(0, 1),
        ],
        href: `/offers#${encodeURIComponent(plan.key)}`,
        cta: "Prepare offer",
      })
    );
  }

  /* 2b. A place where customers are clearly being lost (owner only: it can name a staff member). */
  if (owner) {
    const leak = (insight.leaks?.leaks ?? []).find((l) => l.strength === "clear");
    if (leak) {
      actions.push(
        scored({
          key: `leak:${leak.key}`,
          kind: "leak",
          title: leak.headline,
          titleHi: leak.headlineHi,
          // Not money to win this week: these customers are already late or gone. The ₹ is in the text.
          impact: null,
          urgency: "this_week",
          effort: "a few calls",
          confidence: "medium",
          why: [leak.detail, leak.advice],
          href: "/insights",
          cta: "See where",
        })
      );
    } else {
      const watch1 = (insight.leaks?.leaks ?? [])[0];
      if (watch1) watch.push(`Worth watching: ${watch1.headline.charAt(0).toLowerCase()}${watch1.headline.slice(1)} (about ${watch1.excess} more than usual; could still be chance).`);
    }
  }

  /* 3. Staff whose regulars are drifting (owner only). */
  if (owner) {
    for (const s of insight.staffLoyalty.filter((x) => x.atRisk && x.loyalCustomers.length >= 3).slice(0, 2)) {
      actions.push(
        scored({
          key: `staff:${s.staff}`,
          kind: "staff",
          title: `Look after ${s.staff}'s ${s.loyalCustomers.length} regulars`,
          titleHi: `${s.staff} के ${s.loyalCustomers.length} regular customers का ध्यान रखें`,
          impact: Math.round(s.monthlyValue),
          urgency: s.awayDays >= 14 || s.inactive ? "today" : "this_week",
          effort: "a few calls",
          confidence: "medium",
          why: [
            s.inactive
              ? `${s.staff} is marked inactive, and these customers almost always see ${s.staff}.`
              : `${s.staff} hasn't served anyone for ${s.awayDays} days, and these customers almost always see ${s.staff}.`,
            `Together they bring about ${inr(s.monthlyValue)} a month. Tell them who will look after them now: ${s.loyalCustomers
              .slice(0, 3)
              .map((c) => c.name)
              .join(", ")}${s.loyalCustomers.length > 3 ? "…" : ""}.`,
          ],
          href: "/insights",
          cta: "See the list",
        })
      );
    }
  }

  /* 4. Price changes customers didn't accept (owner only). */
  if (owner) {
    for (const p of (offers?.priceAdvice ?? []).filter((x) => x.kind === "visits_fell").slice(0, 1)) {
      actions.push(
        scored({
          key: `price:${p.service}`,
          kind: "price",
          title: `${p.service}: fewer visits since the price went up`,
          titleHi: `${p.service}: दाम बढ़ने के बाद visits कम`,
          impact: null,
          urgency: "soon",
          effort: "a decision",
          confidence: "medium",
          why: [p.text],
          href: "/insights",
          cta: "See service insights",
        })
      );
    }
    for (const p of (offers?.priceAdvice ?? []).filter((x) => x.kind === "accepted").slice(0, 1)) watch.push(p.text);
  }

  /* 5. Monthly target. */
  if (owner && target && target.status === "behind" && target.remaining > 0) {
    const offerCover = (offers?.plans ?? []).slice(0, 3).reduce((s, p) => s + Math.max(0, p.expected.net), 0) + Math.max(0, insight.expectedGainToday);
    actions.push(
      scored({
        key: "target",
        kind: "target",
        title: `${inr(target.remaining)} to go for this month's target`,
        titleHi: `इस महीने के target के लिए ${inr(target.remaining)} बाक़ी`,
        impact: null,
        urgency: target.daysLeft <= 7 ? "today" : "this_week",
        effort: "a decision",
        confidence: "high",
        why: [
          `You need about ${inr(target.perDay)} a day for the ${target.daysLeft} day${target.daysLeft === 1 ? "" : "s"} left; a steady pace would be at ${inr(target.expectedByNow)} by now (you're at ${inr(target.done)}).`,
          offerCover > 0
            ? `Today's reminders and the top offers above could bring about ${inr(offerCover)} of it.`
            : "Reminders and offers start helping once there are customers due.",
        ],
        href: "/offers",
        cta: "See the offers",
      })
    );
  } else if (target && (target.status === "ahead" || target.status === "reached")) {
    watch.push(target.status === "reached" ? `This month's target is reached (${inr(target.done)}).` : `Ahead of this month's target: ${inr(target.done)} so far.`);
  }

  /* 6. Quiet day (only when there's no slow-day offer covering it). */
  if (owner && busy?.enough && busy.quietestDay && !(offers?.plans ?? []).some((p) => p.type === "slow_day")) {
    const d = busy.quietestDay;
    if (d.vsAveragePct >= 20) {
      actions.push(
        scored({
          key: `quiet:${d.weekday}`,
          kind: "quiet_day",
          title: `${WEEKDAYS[d.weekday]} is your quietest day`,
          titleHi: `${WEEKDAYS_HI[d.weekday]} सबसे ख़ाली दिन है`,
          impact: null,
          urgency: "soon",
          effort: "a decision",
          confidence: "high",
          why: [
            `${Math.round(d.vsAveragePct)}% fewer bills than your average day (${d.billsPerWeek.toFixed(1)} a week).`,
            "Give staff their weekly off on this day, or run a slow-day offer for it.",
          ],
          href: "/insights",
          cta: "See busy hours",
        })
      );
    }
  }

  /* 7. Sales this week, and why (owner only). */
  if (owner && input.bridge && input.bridge.changePct != null) {
    const b = input.bridge;
    const pct = Math.round(b.changePct! * 100);
    const down = b.drivers.filter((d) => d.amount < 0);
    if (pct <= -10) {
      const main = down[0] ?? b.drivers[0];
      actions.push(
        scored({
          key: "sales",
          kind: "sales",
          title: `Sales down ${inr(-b.change)} this week (${pct}%)`,
          titleHi: `इस हफ़्ते बिक्री ${inr(-b.change)} कम (${pct}%)`,
          impact: null,
          urgency: "this_week",
          effort: "a decision",
          confidence: "high",
          why: [
            `${inr(b.week)} vs ${inr(b.usual)} in a usual week.`,
            ...down.map((d) => `${d.label}: ${inr(d.amount)} (${d.detail}).`),
            ...(main.fix ? [`Best fix: ${main.fix.text.toLowerCase()}.`] : []),
          ],
          href: main.fix?.href ?? "/insights",
          cta: main.fix ? main.fix.text : "See why",
        })
      );
    } else if (pct >= 10) {
      const up = b.drivers.filter((d) => d.amount > 0)[0];
      watch.push(`Sales up ${pct}% this week (${inr(b.week)})${up ? `, mostly from ${up.label.toLowerCase()}` : ""}.`);
    }
  }
  if (owner && input.levers && input.levers.length > 0) {
    const l = input.levers[0];
    watch.push(`Biggest growth lever: ${l.title.charAt(0).toLowerCase()}${l.title.slice(1)}, about ${inr(l.monthly)} a month.`);
  }

  /* Trends worth knowing. */
  for (const t of insight.serviceTrends.filter((x) => x.trend === "growing" && (x.change ?? 0) >= 0.25 && x.last90 >= 10).slice(0, 2)) {
    watch.push(`${t.label} is growing: ${t.last90} visits in 90 days, up ${Math.round((t.change ?? 0) * 100)}%. Keep time and stock for it.`);
  }
  if (insight.retentionScore != null) {
    watch.push(`${Math.round(insight.retentionScore * 100)}% of your repeat customers are still coming (retention).`);
  }

  actions.sort((a, b) => b.score - a.score);
  const top = actions.slice(0, input.maxActions ?? 6);
  const totalImpact = top.reduce((s, a) => s + Math.max(0, a.impact ?? 0), 0);
  const first = top[0];
  const headline = !first
    ? "Nothing urgent. Your customers are coming on their own rhythm."
    : totalImpact > 0
      ? `About ${inr(totalImpact)} to win this week (estimated). Start with: ${first.title}.`
      : `Start with: ${first.title}.`;
  const headlineHi = !first
    ? "कुछ ज़रूरी नहीं। customers अपने समय पर आ रहे हैं।"
    : totalImpact > 0
      ? `इस हफ़्ते लगभग ${inr(totalImpact)} की कमाई का मौक़ा (अनुमान)। शुरुआत: ${first.titleHi}`
      : `शुरुआत: ${first.titleHi}`;
  return { headline, headlineHi, totalImpact, actions: top, watch };
}
