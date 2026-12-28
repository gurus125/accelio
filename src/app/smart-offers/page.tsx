import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  CalendarClock,
  CalendarHeart,
  Check,
  Crown,
  FlaskConical,
  Gift,
  HeartHandshake,
  Layers,
  LineChart,
  Package,
  Receipt,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { DemoButton } from "@/components/marketing/demo-button";
import { buttonVariants } from "@/components/ui/button";
import { BriefCard } from "@/components/offers/brief-card";
import { WhatsappBubble } from "@/components/whatsapp-bubble";
import { formatINR } from "@/lib/utils";
import { sampleSalon } from "@/lib/offers/sample-salon";
import { OFFER_TYPE_LABELS, offerMessagePreview, planOffers, type OfferPlan, type OfferType } from "@/lib/offers/planner";
import { brainBrief } from "@/lib/intelligence/brain";

export const metadata: Metadata = {
  title: "Smart offers for salons and parlours: the right offer, to the right customer",
  description:
    "Accelio studies your salon's bills, customers, prices and quiet days, then tells you which offer to run, to whom, at the smallest discount that still works, and proves what it earned.",
  openGraph: {
    title: "Smart offers that pay for themselves | Accelio",
    description: "Which offer, to whom, at what discount, and what it really earned. Built for Indian salons and beauty parlours.",
  },
};

const STUDIES = [
  { icon: RotateCcw, title: "Every customer's rhythm", text: "How often each person comes, for which service, and who is late." },
  { icon: Receipt, title: "Your bills and prices", text: "Average bill per customer, your price list, what changed after a price rise." },
  { icon: CalendarClock, title: "Busy and quiet hours", text: "Which days and hours have empty chairs." },
  { icon: Layers, title: "Services bought together", text: "Who takes a beard trim with a haircut, or a cleanup with a facial, and who never tried it." },
  { icon: TrendingDown, title: "Services growing or fading", text: "A service selling less than before is spotted early." },
  { icon: Users, title: "Customer groups", text: "Gold regulars, new customers, big spenders, deal-seekers, those slipping away." },
  { icon: CalendarHeart, title: "Festivals and seasons", text: "Puja, Diwali, Eid, weddings: offers start in time, not on the day." },
  { icon: FlaskConical, title: "What worked before", text: "Every past offer compared with customers kept aside: Accelio learns your salon." },
];

const TYPE_ICON: Record<OfferType, React.ComponentType<{ className?: string }>> = {
  win_back: RotateCcw,
  second_visit: UserPlus,
  slow_day: CalendarClock,
  cross_sell: Layers,
  revive_service: TrendingDown,
  festival: CalendarHeart,
  gold_thanks: Crown,
  prepaid_pack: Package,
};
const TYPE_EXAMPLE: Record<OfferType, { en: string; hi: string }> = {
  win_back: { en: "15% off your next visit, till 27 Dec", hi: "आपकी अगली विज़िट पर 15% छूट" },
  second_visit: { en: "10% off your second visit if you come by 20 Dec", hi: "दोबारा आएँ तो 10% छूट" },
  slow_day: { en: "15% off every service this Tuesday, 12 pm–4 pm", hi: "इस मंगलवार 12–4 बजे सभी सर्विस पर 15% छूट" },
  cross_sell: { en: "Beard trim at 30% off with your next haircut", hi: "अगली कटिंग के साथ दाढ़ी पर 30% छूट" },
  revive_service: { en: "10% off facial, till 3 Jan", hi: "फ़ेशियल पर 10% छूट" },
  festival: { en: "Puja special: facial + hair spa for ₹1,290 (save ₹210)", hi: "पूजा स्पेशल: फ़ेशियल + हेयर स्पा ₹1,290 में" },
  gold_thanks: { en: "A free head massage on us. Thank you for being a regular!", hi: "अगली विज़िट पर हेड मसाज मुफ़्त, धन्यवाद!" },
  prepaid_pack: { en: "Pay for 4 haircuts, get 5. Ask at the counter", hi: "4 कटिंग का पैसा दें, 5 पाएँ" },
};
const TYPES = Object.keys(TYPE_EXAMPLE) as OfferType[];

/** A non-interactive offer card for the website (no browser JavaScript). */
function OfferExample({ plan }: { plan: OfferPlan }) {
  const e = plan.expected;
  const Icon = TYPE_ICON[plan.type];
  return (
    <div className="rounded-2xl border border-border bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
            <Icon className="h-3.5 w-3.5" /> {OFFER_TYPE_LABELS[plan.type].en}
          </p>
          <h3 className="mt-1 text-lg font-bold leading-snug">{plan.title}</h3>
          <p className="text-sm text-muted-foreground">{plan.audience}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-2xl font-extrabold text-success-600">{formatINR(e.net)}</p>
          <p className="text-[11px] text-muted-foreground">est. after discount</p>
        </div>
      </div>
      <WhatsappBubble className="mt-4" message={offerMessagePreview(plan.offerText, "en", "Ravi's Salon", plan.sampleNames[0]?.split(" ")[0] ?? "Amit")} />
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-muted/50 p-2">
          <dt className="text-xs text-muted-foreground">Extra visits it causes</dt>
          <dd className="font-semibold">≈ {e.extraVisits}</dd>
        </div>
        <div className="rounded-lg bg-muted/50 p-2">
          <dt className="text-xs text-muted-foreground">Extra sales</dt>
          <dd className="font-semibold">{formatINR(e.extraSales)}</dd>
        </div>
        <div className="rounded-lg bg-muted/50 p-2">
          <dt className="text-xs text-muted-foreground">Discount to people coming anyway</dt>
          <dd className="font-semibold text-danger-600">−{formatINR(e.discountCost)}</dd>
        </div>
        <div className="rounded-lg bg-muted/50 p-2">
          <dt className="text-xs text-muted-foreground">WhatsApp messages</dt>
          <dd className="font-semibold text-danger-600">−{formatINR(e.messageCost)}</dd>
        </div>
      </dl>
      <ul className="mt-4 space-y-1.5 text-sm">
        {plan.why.slice(0, 2).map((w) => (
          <li key={w} className="flex gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
            <span>{w}</span>
          </li>
        ))}
        {plan.guardrails.slice(0, 1).map((g) => (
          <li key={g} className="flex gap-2 text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <span>{g}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Website page about Accelio's smart offer system, with a live example from the real engine. */
export default function SmartOffersPage() {
  // A made-up salon run through the real engine at build time.
  const sample = sampleSalon(new Date("2026-12-13T06:30:00Z"));
  const plan = planOffers({
    today: sample.today,
    salonType: "unisex",
    salonName: "Ravi's Salon",
    customers: sample.insight.customers,
    services: sample.services,
    pairs: sample.insight.pairs,
    trends: sample.insight.serviceTrends,
    weekdays: sample.insight.weekdays,
    moments: [],
    learning: null,
    measuredUplift: null,
    pastResults: [],
    holdoutPercent: 20,
    discreet: false,
    language: "en",
  });
  const brief = brainBrief({ today: sample.today, insight: sample.insight, offers: plan, target: null, busy: null, maxActions: 4 });
  const examples = plan.plans.slice(0, 3);
  const top = plan.plans[0];

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteNavbar />
      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-border/70 bg-gradient-to-b from-brand-50/70 to-white">
          <div className="container py-12 sm:py-20">
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-semibold text-brand-700 shadow-sm">
              <Sparkles className="h-4 w-4" /> Accelio Smart Offers
            </p>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Offers that pay for themselves. The right offer, to the right customer, at the right time.
            </h1>
            <p className="mt-3 max-w-2xl text-lg font-medium text-foreground/80" lang="hi">
              सही ऑफ़र, सही customer को, सही समय पर — और सबूत कि उससे कितनी कमाई हुई।
            </p>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
              Accelio studies your salon&apos;s own bills: every customer&apos;s rhythm, your prices, your quiet days, what sells together. Then it tells you which
              offer to run, to whom, at the smallest discount that still works, and shows what it really earned.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link prefetch={false} href="/signup" className={buttonVariants({ size: "lg", className: "min-h-12" })}>
                Start free <ArrowRight className="h-4 w-4" />
              </Link>
              <DemoButton />
            </div>
          </div>
        </section>

        {/* The problem */}
        <section className="container grid gap-8 py-14 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Most salon offers quietly lose money</h2>
            <p className="mt-3 text-muted-foreground">
              &quot;20% off for everyone&quot; feels generous. But most of the discount goes to regulars who were coming this week anyway, and to people who now
              only come when there&apos;s an offer. And nobody can tell if it actually worked.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-danger-50 bg-danger-50/40 p-5">
              <p className="font-semibold">The usual offer</p>
              <ul className="mt-3 space-y-2 text-sm">
                {["Same discount for everyone", "Discount given to people coming anyway", "Big discounts out of habit", "Sent to everyone, often", "No idea what it earned"].map((t) => (
                  <li key={t} className="flex gap-2">
                    <X className="mt-0.5 h-4 w-4 shrink-0 text-danger-600" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-success-50 bg-success-50/50 p-5">
              <p className="font-semibold">An Accelio smart offer</p>
              <ul className="mt-3 space-y-2 text-sm">
                {[
                  "The offer each group actually needs",
                  "People coming anyway are left out",
                  "The smallest discount that still works",
                  "At most one offer per customer at a time",
                  "₹ measured against customers kept aside",
                ].map((t) => (
                  <li key={t} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* What it studies */}
        <section className="border-y border-border/70 bg-muted/30">
          <div className="container py-14">
            <h2 className="text-2xl font-semibold tracking-tight">What Accelio studies before it suggests anything</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">Your own data, from the bills you make at the Accelio counter. Nothing is guessed from other salons.</p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STUDIES.map((s) => (
                <div key={s.title} className="rounded-2xl border border-border bg-white p-5">
                  <s.icon className="h-6 w-6 text-brand-600" />
                  <p className="mt-3 font-semibold">{s.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Offer types */}
        <section className="container py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Eight kinds of offer, each for the right people</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Accelio checks every one of them for your salon every day, and only recommends the ones that pay.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TYPES.map((t) => {
              const Icon = TYPE_ICON[t];
              return (
                <div key={t} className="flex flex-col rounded-2xl border border-border p-5">
                  <Icon className="h-6 w-6 text-brand-600" />
                  <p className="mt-3 font-semibold">{OFFER_TYPE_LABELS[t].en}</p>
                  <p className="text-sm text-muted-foreground" lang="hi">
                    {OFFER_TYPE_LABELS[t].hi}
                  </p>
                  <p className="mt-2 text-sm">{OFFER_TYPE_LABELS[t].hint}</p>
                  <p className="mt-auto pt-3 text-xs italic text-muted-foreground">&quot;{TYPE_EXAMPLE[t].en}&quot;</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Live example */}
        <section className="border-y border-border/70 bg-gradient-to-b from-white to-brand-50/50">
          <div className="container py-14">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">See it think</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">What Accelio would tell a sample salon this week</h2>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              A made-up unisex salon with {sample.insight.customers.length} customers and 10 months of bills, run through the real Accelio engine. Your salon gets its
              own plan from its own bills.
            </p>
            <div className="mt-8 grid gap-6 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <BriefCard brief={brief} sample />
              </div>
              <div className="space-y-6 lg:col-span-3">
                {examples.map((p) => (
                  <OfferExample key={p.key} plan={p} />
                ))}
              </div>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Sample data. Names and numbers are made up; the reasoning is exactly what the app does.</p>
          </div>
        </section>

        {/* The maths */}
        <section className="container grid gap-10 py-14 lg:grid-cols-2">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Scale className="h-6 w-6 text-brand-600" /> Honest ₹, after the discount
            </h2>
            <p className="mt-3 text-muted-foreground">An offer only earns from visits it causes. So every number Accelio shows is:</p>
            <div className="mt-4 rounded-2xl border border-border bg-muted/30 p-5 font-medium">
              <p>Extra visits the offer brings × their bill (after discount)</p>
              <p className="text-danger-600">− discount given to customers who&apos;d have come anyway</p>
              <p className="text-danger-600">− WhatsApp message cost</p>
              <p className="mt-2 border-t border-border pt-2 text-success-600">= what the offer really earns</p>
            </div>
            {top && (
              <p className="mt-3 text-sm text-muted-foreground">
                In the sample above, &quot;{top.title}&quot; gives {top.expected.extraVisits} extra visits worth {formatINR(top.expected.extraSales)}, costs{" "}
                {formatINR(top.expected.discountCost)} in discount to people coming anyway and {formatINR(top.expected.messageCost)} in messages: about{" "}
                {formatINR(top.expected.net)} earned.
              </p>
            )}
            <p className="mt-3 text-muted-foreground">
              Accelio tries every discount size and picks the <strong>smallest one that still works</strong>. If no discount pays, it says so, and recommends nothing.
            </p>
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <LineChart className="h-6 w-6 text-brand-600" /> Proof, and a mind that learns
            </h2>
            <p className="mt-3 text-muted-foreground">
              Every offer keeps a share of its customers aside, not messaged. After the offer ends, Accelio compares the two groups: how many came back, and the ₹.
              That difference is what the offer itself earned.
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {[
                "An offer that worked is suggested with more confidence next time.",
                "An offer with no effect is suggested less, or not at all.",
                "Discount sizes are tuned to what your customers actually respond to.",
                "Best day and hour to send are learned from when your customers reply.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Control */}
        <section className="border-t border-border/70 bg-muted/30">
          <div className="container grid gap-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: HeartHandshake, title: "You approve every send", text: "Accelio prepares the WhatsApp offer and the list. Nothing goes out until you review it." },
              { icon: ShieldCheck, title: "Only customers who agreed", text: "WhatsApp only to customers who said yes. Anyone can reply STOP." },
              { icon: BadgePercent, title: "One offer at a time", text: "No customer gets a pile of offers. Recently messaged customers are left alone." },
              { icon: Gift, title: "Your best customers aren't discounted", text: "Gold regulars get a thank-you gift instead: you keep them and your price." },
            ].map((c) => (
              <div key={c.title} className="rounded-2xl border border-border bg-white p-5">
                <c.icon className="h-6 w-6 text-brand-600" />
                <p className="mt-3 font-semibold">{c.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{c.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="container py-14 text-center">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Bill free. Let Accelio find the offers that pay.</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            The billing counter is free forever and Accelio starts learning from your first bill. Smart offers are sent on the Starter and Growth plans.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link prefetch={false} href="/signup" className={buttonVariants({ size: "lg", className: "min-h-12" })}>
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link prefetch={false} href="/pricing" className={buttonVariants({ size: "lg", variant: "outline", className: "min-h-12" })}>
              See plans
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
