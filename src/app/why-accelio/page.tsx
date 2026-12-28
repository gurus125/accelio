import type { Metadata } from "next";
import { BadgeIndianRupee, BarChart3, Brain, Check, Clock, Languages, Receipt, ShieldCheck, Smartphone, Sparkles, X } from "lucide-react";
import { Band, ClaimGrid, ClaimMarquee, CtaBand, LoopDiagram, PageHero, PageLink, PageShell, delay } from "@/components/marketing/blocks";
import { CompareTable } from "@/components/marketing/visuals";
import { CountUp } from "@/components/marketing/motion/count-up";
import { CLAIMS, claim, type ClaimArea } from "@/lib/marketing/claims";
import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { DEFAULT_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { TEMPLATE_LANGUAGES } from "@/lib/templates/catalog";
import { PLANS, formatPlanPrice } from "@/lib/billing/plans";

export const metadata: Metadata = {
  title: "Why Accelio: built for independent salons and beauty parlours",
  description:
    "What makes Accelio different from a paper register or a billing-only app: a free counter, reminders on each customer's own rhythm, money measured against customers kept aside, and numbers that say when they are not sure. Every claim with its reason.",
  alternates: { canonical: "/why-accelio" },
  openGraph: { title: "Why Accelio | Accelio", description: "Every claim we make, and how we can say it." },
};

const DIFFERENT = [
  { icon: BadgeIndianRupee, title: "A free counter, not a free trial", text: "Billing has no time limit and no customer limit. You pay for WhatsApp sent by Accelio, GST invoices and separate staff logins.", claimId: "free-counter" },
  { icon: Clock, title: "Each customer's own day", text: "Not one blast to everyone on the 1st. A message when that person is due, for that service.", claimId: "own-rhythm" },
  { icon: BarChart3, title: "Money that is measured", text: `About ${DEFAULT_HOLDOUT_PERCENT}% of due customers are kept aside so the rest can be compared with them. Only the difference counts.`, claimId: "holdback" },
  { icon: Brain, title: "It says when it doesn't know", text: "A new salon's numbers are thin. Comparisons wait, with the date they will be ready.", claimId: "says-not-yet" },
  { icon: Smartphone, title: "Made for the phone you have", text: "Cheap Android, slow data, one hand. And it keeps billing when the internet stops.", claimId: "any-phone" },
  { icon: Languages, title: "Your customers' language", text: `Messages in ${TEMPLATE_LANGUAGES.length} languages, Hindi or Bengali labels on screen, and discreet wording for parlours.`, claimId: "languages" },
];

const WONT = [
  ["Spam your customers", "Reminders only to customers who said yes, never to a number Accelio messaged in the last week, three reminders for a lost regular, then stop."],
  ["Show a number it can't back", "The money-back ₹ is labelled estimated, with the sum, and carries a warning when the groups are small."],
  ["Let a chatbot talk to your customers", "Reminders use fixed, approved wordings. Replies are saved in Accelio for you to answer."],
  ["Sell or use your customer list", "Your list is yours. We don't sell personal data or market to your customers."],
  ["Lock you in", "Download your customer list any time. Move to Free and nothing is deleted."],
  ["Pretend to be everything", "No appointment calendar, stock or payroll. Billing, bringing customers back, proof."],
];

const AREAS: { area: ClaimArea; title: string }[] = [
  { area: "counter", title: "The counter" },
  { area: "whatsapp", title: "WhatsApp" },
  { area: "proof", title: "Proof" },
  { area: "intelligence", title: "Accelio's mind" },
  { area: "trust", title: "Trust" },
  { area: "price", title: "Price" },
];

export default function WhyAccelioPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="Why Accelio"
        title="Built for one kind of shop:"
        accent="yours."
        sub="An independent salon or beauty parlour with a few staff, a few hundred regulars and a paper register. Not a chain, not a restaurant. Everything in Accelio was decided for that counter."
        hi="छोटे सैलून और ब्यूटी पार्लर के लिए बना, उनकी ज़रूरत के हिसाब से।"
        points={[`Built for a ${BILL_TARGET_SECONDS.repeat}-second bill`, "Free counter, unlimited customers", "Money measured, not guessed"]}
        secondary={{ href: "/how-it-works", label: "How Accelio works" }}
      />
      <ClaimMarquee claims={CLAIMS} />

      <Band eyebrow="The idea" title="A register remembers the bill. Accelio remembers the customer." sub="The same few seconds at the counter. What happens afterwards is the difference.">
        <LoopDiagram />
      </Band>

      <Band tone="tint" eyebrow="Six differences" title="What Accelio is built around">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DIFFERENT.map((d, i) => (
            <div key={d.title} className="mv-up flex h-full flex-col rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i)}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <d.icon className="h-5 w-5" />
              </span>
              <p className="mt-4 text-lg font-semibold leading-snug">{d.title}</p>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">{d.text}</p>
              <p className="mt-3 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">How we can say this: </span>
                {claim(d.claimId).basis}
              </p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="Side by side" title="Register, billing-only app, Accelio" sub="“Billing-only” means software that makes bills and reports and stops there.">
        <CompareTable
          columns={["Paper register", "Billing-only app", "Accelio"]}
          rows={[
            { label: "Record the bill", cells: [true, true, true] },
            { label: "Day's totals without adding up", cells: [false, true, true] },
            { label: "Knows each customer's own rhythm", cells: [false, false, true] },
            { label: "Reminds them on WhatsApp when due", cells: [false, false, "Paid plans"] },
            { label: "Asks the customer's permission first", cells: [false, false, "Paid plans"] },
            { label: "Shows what reminders earned, against customers kept aside", cells: [false, false, "Paid plans"] },
            { label: "Waits for enough of your own days before comparing", cells: [false, false, true] },
            { label: "Keeps billing when the internet drops", cells: [true, "Varies", true] },
            { label: "Cost of the billing part", cells: ["A register and a pen", "Varies", "₹0"] },
          ]}
        />
      </Band>

      <Band tone="dark" eyebrow="Just as important" title="What Accelio will not do">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WONT.map(([title, text], i) => (
            <div key={title} className="mv-up rounded-2xl border border-white/10 bg-white/5 p-5" style={delay(i)}>
              <p className="flex items-center gap-2 text-lg font-semibold text-white">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-500/20">
                  <X className="h-4 w-4 text-rose-300" strokeWidth={3} />
                </span>
                {title}
              </p>
              <p className="mt-2 text-sm text-slate-300">{text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="Is it for you?" title="Who Accelio is for, and who it is not for" narrow>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="mv-left rounded-2xl border-2 border-success-500/40 bg-success-50/40 p-6">
            <p className="text-lg font-semibold text-success-600">A good fit</p>
            <ul className="mt-3 space-y-2 text-sm">
              {["Men's salons, unisex salons and shop-based beauty parlours", "2 to 6 staff and a few hundred regulars", "A paper register today, or billing software with no reminders", "An owner who wants to see the money, not a dashboard"].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" strokeWidth={3} /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="mv-right rounded-2xl border border-border bg-white p-6">
            <p className="text-lg font-semibold">Not the right tool</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {["Chains with many branches under one account", "Businesses that need an appointment calendar, stock or payroll in the same software", "Restaurants, clinics and other trades (not yet)"].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" strokeWidth={3} /> {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Band>

      <Band tone="amber" eyebrow="What it costs" title="Three plans, one of them free">
        <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-3">
          {[
            { to: 0, label: PLANS.free.name, text: "The billing counter, with no time limit" },
            { to: PLANS.starter.priceInPaise / 100, label: PLANS.starter.name, text: `a month · ${PLANS.starter.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")} WhatsApp messages` },
            { to: PLANS.growth.priceInPaise / 100, label: PLANS.growth.name, text: `a month · ${PLANS.growth.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")} WhatsApp messages` },
          ].map((p, i) => (
            <div key={p.label} className="mv-up rounded-2xl border border-border bg-white p-6 text-center shadow-card" style={delay(i)}>
              <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">{p.label}</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight">
                <CountUp to={p.to} prefix="₹" />
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
            </div>
          ))}
        </div>
        <p className="mv-up mt-6 text-center text-sm text-muted-foreground" style={delay(4)}>
          {formatPlanPrice(PLANS.starter)} a month is the price of about {Math.round(PLANS.starter.priceInPaise / 100 / 250)} haircuts at ₹250.{" "}
          <a href="/pricing" className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
            See what each plan includes →
          </a>
        </p>
      </Band>

      <Band eyebrow="Every claim, with its reason" title={`${CLAIMS.length} things we say about Accelio`} sub="No big numbers to quote and no borrowed praise: only what the product does. Open any line to see what it rests on.">
        <div className="space-y-10">
          {AREAS.map((a) => (
            <div key={a.area}>
              <h3 className="mv-up mb-4 text-xl font-semibold tracking-tight">{a.title}</h3>
              <ClaimGrid claims={CLAIMS.filter((c) => c.area === a.area)} />
            </div>
          ))}
        </div>
      </Band>

      <Band tone="tint" eyebrow="See for yourself" title="Don't take our word for it">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PageLink href="/intelligence" icon={Brain} title="Live examples" text="A sample salon run through the real code." index={0} />
          <PageLink href="/check" icon={Receipt} title="Free ₹ check" text="What late regulars cost your salon. No sign-up." index={1} />
          <PageLink href="/trust" icon={ShieldCheck} title="Trust and privacy" text="Consent, limits, who sees what." index={2} />
          <PageLink href="/smart-offers" icon={Sparkles} title="Smart offers" text="A real offer plan for a sample salon." index={3} />
        </div>
      </Band>

      <CtaBand title="The counter is free. Try it on your next customer." sub="If it is not faster than your register, you have lost a few minutes." />
    </PageShell>
  );
}
