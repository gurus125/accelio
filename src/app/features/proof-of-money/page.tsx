import type { Metadata } from "next";
import { BadgeCheck, BellRing, Brain, CalendarCheck, FileBarChart, HelpCircle, Receipt, Scale, Sparkles, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import { Band, ChatMock, ClaimGrid, CtaBand, FaqList, PageHero, PageLink, PageShell, Step, delay } from "@/components/marketing/blocks";
import { HoldbackDots, MoneyBackSum } from "@/components/marketing/visuals";
import { claim, claimsFor } from "@/lib/marketing/claims";
import { faqsFor } from "@/lib/marketing/faqs";
import { EXAMPLE_MONEY_BACK_COUNTS, exampleMessage, exampleMoneyBack } from "@/lib/marketing/examples";
import { DEFAULT_HOLDOUT_PERCENT, MAX_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { MIN_GROUP_SIZE_FOR_CONFIDENCE, estimateMoneyBack } from "@/lib/proof/money-back";
import { formatINR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Proof of money: what your WhatsApp reminders really earned",
  description:
    "Accelio keeps a small random group of due customers aside, compares them with the customers it reminded, and counts only the difference as money brought back. Every ₹ is labelled estimated, with the sum shown.",
  alternates: { canonical: "/features/proof-of-money" },
  openGraph: { title: "Proof of money | Accelio", description: "Measured against customers kept aside, not guessed. The sum is on the page." },
};

const VERDICTS = [
  { icon: ThumbsUp, tone: "bg-success-50 text-success-600", title: "Worked", text: "More came back than among customers kept aside, and chance is an unlikely explanation (about 9 in 10); it left money after the discount." },
  { icon: HelpCircle, tone: "bg-amber-50 text-amber-700", title: "Promising, not proven", text: "It looks better, but the groups are too small to be sure. Accelio counts it for less when planning the next offer." },
  { icon: ThumbsDown, tone: "bg-rose-50 text-rose-600", title: "Cost more than it earned", text: "The discount to people who would have come anyway was bigger than what the extra visits brought." },
];

export default function ProofOfMoneyPage() {
  const money = exampleMoneyBack();
  const naive = EXAMPLE_MONEY_BACK_COUNTS.messaged_return_amount;
  // The same month with too few customers kept aside: the report says it can't be sure.
  const thin = estimateMoneyBack({ ...EXAMPLE_MONEY_BACK_COUNTS, messaged_count: 32, messaged_returned: 15, messaged_return_amount: 15 * 340, held_back_count: 8, held_back_returned: 2, held_back_return_amount: 660 });
  const monthly = exampleMessage("owner_monthly_report", "en", "standard", { sales_amount: "1,84,300", recovered_text: `about ${formatINR(money.recoveredAmount ?? 0)} brought back (estimated)` });
  return (
    <PageShell>
      <PageHero
        eyebrow="Proof of money"
        title="Not “customers came back”."
        accent="Customers came back because of the reminder."
        sub="Some of your customers would have returned without any message. Counting them as “recovered” makes every reminder tool look good. Accelio counts only the ones the reminder brought, and shows you the sum."
        hi={claim("holdback").hi}
        aside={<MoneyBackSum counts={EXAMPLE_MONEY_BACK_COUNTS} estimate={money} />}
        points={["Measured against customers kept aside", "Labelled “estimated”", "The sum is always shown"]}
        secondary={{ href: "/how-it-works", label: "How Accelio works" }}
      />

      <Band eyebrow="The problem" title="The easy number is the wrong number" sub="Here is the same example month counted two ways." narrow>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="mv-left rounded-2xl border border-border bg-white p-6 shadow-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">The easy way</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-400 line-through decoration-rose-400">{formatINR(naive)}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Add up the bills of every reminded customer who returned: {EXAMPLE_MONEY_BACK_COUNTS.messaged_returned} of them. It counts the regulars who were coming anyway.
            </p>
          </div>
          <div className="mv-right rounded-2xl border-2 border-success-500/50 bg-success-50/50 p-6 shadow-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-success-600">Accelio&apos;s way</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-success-600">{formatINR(money.recoveredAmount ?? 0)}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Count only the {Math.round(money.recoveredCustomers ?? 0)} customers who came because they were reminded. Smaller, and true.
            </p>
          </div>
        </div>
      </Band>

      <section className="container">
        <Step
          n={1}
          title={`About 1 in ${Math.round(100 / DEFAULT_HOLDOUT_PERCENT)} due customers is kept aside`}
          hi="कुछ ग्राहकों को जान-बूझकर संदेश नहीं भेजा जाता।"
          visual={
            <div className="rounded-3xl border border-border bg-white p-5 shadow-xl">
              <p className="mb-4 text-sm font-semibold">20 customers due this week</p>
              <HoldbackDots total={20} />
            </div>
          }
          facts={[`${DEFAULT_HOLDOUT_PERCENT}% by default. On the Money back report you can choose 0, 10, 20 or 30%.`, "Picked at random, so the two groups are alike in every other way.", "The same customer stays in the same group for that absence, and Accelio's own reminders never reach them. Campaigns and messages you send by hand are not blocked."]}
        >
          <p>
            When a customer becomes due, Accelio puts them in one of two groups by chance. Most are reminded. A few are not, on purpose. Nobody chooses who: that is what makes the comparison fair.
          </p>
        </Step>

        <Step
          n={2}
          flip
          title="Both groups are watched the same way"
          hi="दोनों समूहों की वापसी गिनी जाती है।"
          visual={
            <div className="grid gap-3">
              {[
                { icon: BellRing, label: "Reminded", n: EXAMPLE_MONEY_BACK_COUNTS.messaged_count, back: EXAMPLE_MONEY_BACK_COUNTS.messaged_returned, tone: "border-emerald-300 bg-emerald-50/60" },
                { icon: Users, label: "Kept aside", n: EXAMPLE_MONEY_BACK_COUNTS.held_back_count, back: EXAMPLE_MONEY_BACK_COUNTS.held_back_returned, tone: "border-slate-300 bg-slate-50" },
              ].map((g, i) => (
                <div key={g.label} className={`mv-up flex items-center gap-4 rounded-2xl border p-5 ${g.tone}`} style={delay(i, 200)}>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
                    <g.icon className="h-6 w-6 text-slate-700" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">{g.label}</p>
                    <p className="text-xl font-semibold">
                      {g.back} of {g.n} came back
                    </p>
                  </div>
                  <p className="ml-auto text-3xl font-semibold tabular-nums">{Math.round((g.back / g.n) * 100)}%</p>
                </div>
              ))}
            </div>
          }
          facts={["A return is a visit recorded at your counter, not a click or a “seen”.", "The same number of days is given to both groups to come back.", "What each returning customer spent is taken from their bill."]}
        >
          <p>From then on Accelio simply waits and counts bills. Who came back, and what they spent, in each group.</p>
        </Step>

        <Step
          n={3}
          title="Only the difference is counted"
          hi="सिर्फ़ फ़र्क़ ही कमाई है।"
          visual={<MoneyBackSum counts={EXAMPLE_MONEY_BACK_COUNTS} estimate={money} />}
          facts={["The kept-aside group shows who would have come anyway.", "The gap between the two is what the reminders did.", "Every step of the sum is on the report."]}
        >
          <p>If 30 in 100 come back without a reminder and 46 in 100 come back with one, the reminder brought 16. Not 46. Accelio multiplies those extra customers by what they spent, and labels the result estimated.</p>
        </Step>
      </section>

      <Band tone="amber" eyebrow="When it can't tell" title="Accelio says “too few to be sure”" sub={`A comparison of two small groups can be luck. Until both have ${MIN_GROUP_SIZE_FOR_CONFIDENCE} customers, the report marks the number as low confidence.`} narrow>
        <div className="mv-up mx-auto max-w-xl rounded-2xl border border-amber-300 bg-white p-5 shadow-card">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
            <Scale className="h-4 w-4" /> Example: a salon&apos;s first weeks of reminders
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Reminded: 15 of 32 came back ({Math.round((thin.messagedRate ?? 0) * 100)}%). Kept aside: 2 of 8 ({Math.round((thin.heldBackRate ?? 0) * 100)}%).
          </p>
          <p className="mt-2 text-lg font-semibold">
            About {formatINR(thin.recoveredAmount ?? 0)} (estimated) <span className="rounded-full bg-amber-50 px-2 py-0.5 align-middle text-xs font-semibold text-amber-800">{thin.confidence === "low" ? "Low confidence: small groups" : "OK"}</span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Two of eight is too few people to lean on. The number firms up as more customers pass through both groups.</p>
        </div>
      </Band>

      <Band eyebrow="Offers too" title="An offer is judged after its discount" sub="Sales during an offer prove nothing: the question is what it left you after the discount and the messages, against customers who got no offer.">
        <div className="grid gap-4 md:grid-cols-3">
          {VERDICTS.map((v, i) => (
            <div key={v.title} className="mv-up rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i)}>
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${v.tone}`}>
                <v.icon className="h-5 w-5" />
              </span>
              <p className="mt-4 text-lg font-semibold">{v.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{v.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="tint" eyebrow="Where you see it" title="The proof comes to you">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <ChatMock title="Accelio" lines={[{ from: "salon", text: monthly.text, time: "1st of the month, 9:00 am" }]} />
          <ul className="space-y-3">
            {[
              [FileBarChart, "Money-back report", "Both groups, the return rates and the sum, for the last 30 days, 90 days or year. Insights adds the result per customer group, so you see where reminders help most."],
              [CalendarCheck, "Monthly proof report", "One printable page for any month, and a WhatsApp summary on the 1st."],
              [BadgeCheck, "Every evening", "The owner's evening update gives the day's visits and sales. The measured figure is in this report."],
            ].map(([Icon, title, text], i) => {
              const I = Icon as React.ComponentType<{ className?: string }>;
              return (
                <li key={title as string} className="mv-up flex gap-3 rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i)}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <I className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block font-semibold">{title as string}</span>
                    <span className="block text-sm text-muted-foreground">{text as string}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </Band>

      <Band eyebrow="In short" title="What we say about proof, and why we can">
        <ClaimGrid claims={[...claimsFor("proof"), claim("says-not-yet"), claim("why-on-every-number"), claim("checks-itself")]} />
      </Band>

      <Band tone="tint" eyebrow="Related" title="What the proof is measuring">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="WhatsApp reminders" text="The messages whose effect is being measured." index={0} />
          <PageLink href="/smart-offers" icon={Sparkles} title="Smart offers" text="Offers planned and judged the same honest way." index={1} />
          <PageLink href="/intelligence" icon={Brain} title="Accelio's mind" text="The same care with every other number it shows." index={2} />
          <PageLink href="/check" icon={Receipt} title="Free ₹ check" text="Estimate what late regulars cost you now. No sign-up." index={3} />
        </div>
      </Band>

      <Band eyebrow="Questions" title="About the numbers" narrow>
        <FaqList items={faqsFor("proof")} />
      </Band>

      <CtaBand title="See what your regulars are worth." sub="Start with the free counter. The proof comes with the reminders." />
    </PageShell>
  );
}
