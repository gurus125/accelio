import type { Metadata } from "next";
import {
  Activity,
  BarChart3,
  BellRing,
  Brain,
  CalendarClock,
  CalendarRange,
  CircleDollarSign,
  Droplets,
  Eye,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Layers,
  MessageCircleQuestion,
  Receipt,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { Band, ClaimGrid, CtaBand, PageHero, PageLink, PageShell, Step, delay } from "@/components/marketing/blocks";
import { DueList, ExampleFrame, RhythmChart } from "@/components/marketing/visuals";
import { LeaksCard } from "@/components/insights/leaks-card";
import { ForecastCard } from "@/components/insights/owner-cards";
import { MaturityCard } from "@/components/insights/maturity-card";
import { BriefCard } from "@/components/offers/brief-card";
import { claimsFor } from "@/lib/marketing/claims";
import { exampleDueToday, exampleForecastCheck, exampleLeaks, exampleMaturity, exampleRhythm } from "@/lib/marketing/examples";
import { sampleSalon } from "@/lib/offers/sample-salon";
import { planOffers } from "@/lib/offers/planner";
import { brainBrief } from "@/lib/intelligence/brain";
import { SUGGESTED_QUESTIONS, answerQuestion } from "@/lib/intelligence/ask";
import { runBacktest } from "@/lib/intelligence/backtest";

export const metadata: Metadata = {
  title: "Accelio's mind: what it works out from your salon's bills",
  description:
    "Who is due, who is slipping away, where customers are being lost, how busy next week will be, and what to do about it. Live examples from a sample salon, worked out by the same code the app runs. No chatbot: arithmetic you can check.",
  alternates: { canonical: "/intelligence" },
  openGraph: { title: "Accelio's mind | Accelio", description: "What Accelio works out from your bills, with live examples and the reasons behind every number." },
};

const FROM_A_BILL = [
  { icon: UserCheck, title: "Who", text: "The phone number: one customer, one history." },
  { icon: Scissors, title: "What", text: "Each service, matched to what it is (a beard trim is not a haircut)." },
  { icon: CalendarClock, title: "When", text: "Date, hour and weekday, in your salon's time." },
  { icon: CircleDollarSign, title: "How much", text: "The bill, the discount, how it was paid." },
  { icon: Users, title: "Who served", text: "The staff member on each line." },
];

const WORKS_OUT = [
  { icon: RotateCcw, title: "Each customer's rhythm", text: "Their own gap for each service, and the days they are likely to come next." },
  { icon: Activity, title: "Early warning signs", text: "Longer gaps, smaller bills, a low rating, a favourite staff member who left." },
  { icon: Users, title: "Groups, in salon words", text: "Gold regular, slipping away, came once, comes for offers, big spender who comes rarely, from your register." },
  { icon: CircleDollarSign, title: "What each customer is worth", text: "From their own bills; with no bill yet, from your register and price list. The basis is shown." },
  { icon: HeartPulse, title: "Weekly health and what changed", text: "One score, and the reason it moved." },
  { icon: TrendingUp, title: "Why sales moved", text: "Returning visits, new customers or average bill: the exact split, in ₹." },
  { icon: CalendarRange, title: "Next 7 and 30 days", text: "Customers and ₹ expected each day, and how many staff that needs." },
  { icon: BarChart3, title: "Busy hours and your quiet day", text: "Slots to fill, and the best day for staff off." },
  { icon: Layers, title: "Services bought together", text: "Who takes a beard trim with a haircut, and who never tried it." },
  { icon: Scissors, title: "Services growing or fading", text: "And what happened after a price change." },
  { icon: Target, title: "Growth ideas sized in ₹", text: "What one more visit a year from regulars is worth, with what-if sliders." },
  { icon: ShieldCheck, title: "A fair staff scorecard", text: "Who customers come back to, compared like with like." },
];

export default function IntelligencePage() {
  const salon = sampleSalon();
  const rhythm = exampleRhythm(salon);
  const due = exampleDueToday(salon);
  const leaks = exampleLeaks();
  const check = exampleForecastCheck();
  const knows = exampleMaturity();
  const plan = planOffers({
    today: salon.today,
    salonType: "unisex",
    salonName: "Ravi's Salon",
    customers: salon.insight.customers,
    services: salon.services,
    pairs: salon.insight.pairs,
    trends: salon.insight.serviceTrends,
    weekdays: salon.insight.weekdays,
    moments: [],
    learning: null,
    measuredUplift: null,
    pastResults: [],
    holdoutPercent: 20,
    discreet: false,
    language: "en",
  });
  const brief = brainBrief({ today: salon.today, insight: salon.insight, offers: plan, target: null, busy: null, maxActions: 3 });
  const questions = ["How much money is at risk?", "Who are my best customers?", "How busy will next week be?"].map((q) => ({ q, a: answerQuestion(q, salon.insight, salon.today) }));
  // The forecast story in numbers, from the checks themselves (oldest three against newest three).
  const misses = check.track.checks.map((c) => Math.abs(c.miss));
  const avg = (list: number[]) => Math.round((list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)) * 100);
  const earlyMiss = avg(misses.slice(-3));
  const lateMiss = avg(misses.slice(0, 3));
  const lean = check.track.ownLean ?? 0;
  const otherSalonLeaks = salon.insight.leaks;
  const accuracy = runBacktest({ customers: salon.customers, visits: salon.visits, ctx: { now: salon.now, timeZone: "Asia/Kolkata", salonType: "unisex" } });
  return (
    <PageShell>
      <PageHero
        eyebrow="Accelio Intelligence"
        title="Your bills already know"
        accent="who is about to stop coming."
        sub="Every bill says who came, for what, when, with whom and for how much. Accelio reads all of them, every night, and tells you what a careful owner would notice with unlimited time: who is due, who is slipping, where customers are being lost, and what to do this week."
        hi="आपके बिल बता देते हैं कि कौन ग्राहक छूटने वाला है। Accelio उन्हें पढ़ता है।"
        aside={<BriefCard brief={brief} sample />}
        points={["Worked out from your own bills", "A reason on every number", "No chatbot"]}
        secondary={{ href: "/how-it-works", label: "How Accelio works" }}
      />

      <Band eyebrow="Where it starts" title="Five facts on every bill" sub="Nothing extra to enter. The bill your staff already make is the whole input.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FROM_A_BILL.map((f, i) => (
            <div key={f.title} className="mv-pop rounded-2xl border border-border bg-white p-4 text-center shadow-card" style={delay(i, 120)}>
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <f.icon className="h-5 w-5" />
              </span>
              <p className="mt-3 font-semibold">{f.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="tint" eyebrow="Live examples" title="Not screenshots. The real workings." sub="Everything in the frames below was worked out, when this page was built, by the same code that runs in the app. The salons are made up; the analysis is not.">
        <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-white p-4 text-center text-sm text-muted-foreground shadow-soft">
          <Eye className="mx-auto mb-1 h-5 w-5 text-brand-600" />
          Sample salon: {salon.customers.length} customers, {salon.visits.length.toLocaleString("en-IN")} visits over about ten months. Different salon, different answers: that is the point.
        </div>
      </Band>

      <section className="container">
        <Step
          n={1}
          title="It knows when each customer should be back"
          hi="कौन ग्राहक कब लौटना चाहिए।"
          visual={<RhythmChart example={rhythm} />}
          facts={["A separate rhythm for each service.", "A range of days, not one date: people are not clocks.", "Shifted for their usual weekday, salary week and the season."]}
        >
          <p>
            {rhythm.name.split(" ")[0]} has come {rhythm.visits.length} times at gaps of {rhythm.visits.filter((v) => v.gap != null).map((v) => v.gap).join(", ")} days. Accelio expects the next visit {rhythm.nextLabel.replace("Likely ", "around ")}, and will only call
            him late after that.
          </p>
          {accuracy.enoughData && accuracy.dateHitRate != null && (
            <p>
              Tested on this sample salon by hiding its last {accuracy.horizonDays} days: of {accuracy.returned} customers who returned, {Math.round(accuracy.dateHitRate * 100)}% came within {accuracy.toleranceDays} days of the date Accelio had
              predicted. Your salon gets the same test every night, on your own customers, and the result is shown on your Insights page.
            </p>
          )}
        </Step>

        <Step
          n={2}
          flip
          title="It tells you who to remind today, and why"
          hi="आज किसे याद दिलाना है, और क्यों।"
          visual={<DueList rows={due} />}
          facts={["Ranked by what the visit is worth and how much a reminder is likely to help.", "People who would come anyway are left off the list.", "Every name comes with its reason."]}
        >
          <p>This is the top of the sample salon&apos;s list this morning. No name is on it because of a rule like “30 days since last visit”: each is late by their own rhythm.</p>
        </Step>

        <Step
          n={3}
          title="It finds where customers are being lost"
          hi="ग्राहक कहाँ छूट रहे हैं।"
          visual={
            <ExampleFrame label="The card from the app · made-up salon">
              <LeaksCard report={leaks} />
            </ExampleFrame>
          }
          facts={["After one staff member, one service, the busiest days, or a discount.", "Compared with similar customers, so a new stylist is not blamed for getting the hardest customers.", "“Clear” only when the gap is too big to be chance. Otherwise “Worth watching”."]}
        >
          <p>
            We built a salon with one hidden pattern: new customers who first come on its packed Sundays return less. We did not tell Accelio. It found it, sized it in ₹, and said how sure it is.
          </p>
          {otherSalonLeaks?.enough && otherSalonLeaks.leaks.length === 0 && <p>On our other sample salon, which has no such pattern, the same check says: “{otherSalonLeaks.note.split(":")[0]}.” Saying nothing is also an answer.</p>}
        </Step>

        <Step
          n={4}
          flip
          title="It forecasts next week, then checks itself"
          hi="अगले हफ़्ते का अंदाज़ा, और पिछले अंदाज़े की जाँच।"
          visual={
            <ExampleFrame label="The card from the app · simulated salon">
              <ForecastCard forecast={check.forecast} track={check.track} />
            </ExampleFrame>
          }
          facts={["Each morning's forecast is kept and compared with who really came.", "If it leans the same way for weeks, it corrects itself, part of the way.", "You see how close it was, good weeks and bad."]}
        >
          <p>
            We ran a simulated salon of {check.customers} customers through {check.weeks} weeks, the way the app runs: make a forecast, keep it, check it a week later. The first three forecasts were off by {earlyMiss}% on average
            {check.track.correction !== 1 ? `, all too ${lean > 0 ? "low" : "high"}. Accelio noticed and ${lean > 0 ? "raised" : "lowered"} the ones after; the latest three were off by ${lateMiss}%.` : `; the latest three by ${lateMiss}%.`}
          </p>
          <p>We could have shown only the good weeks. The card shows them as they came, because your card will too.</p>
        </Step>

        <Step
          n={5}
          title="When it doesn't know yet, it says so"
          hi={"जब तक पता नहीं, Accelio अंदाज़ा नहीं लगाता।"}
          visual={
            <ExampleFrame label="The card from the app · a salon on day 10">
              <MaturityCard maturity={knows} />
            </ExampleFrame>
          }
          facts={["Each thing Accelio can tell you has a date it becomes ready.", "A first bill in the first weeks is usually an old customer, so nobody is called “new” too early.", "Reminders still work from day one, from your register and the usual gap for each service."]}
        >
          <p>Ten days of bills cannot tell you whether this week was good. Most software shows a number anyway. Accelio shows the date it will have enough of your own days to say.</p>
        </Step>
      </section>

      <Band tone="tint" eyebrow="Ask it" title="Plain questions, answered from your bills" sub="A question box on the Insights page. These three answers are from the sample salon.">
        <div className="grid gap-4 lg:grid-cols-3">
          {questions.map(({ q, a }, i) => (
            <div key={q} className="mv-up flex flex-col rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i)}>
              <p className="flex items-start gap-2 font-semibold">
                <MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> {q}
              </p>
              <p className="mt-3 text-sm">{a.text}</p>
              {a.items.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                  {a.items.slice(0, 3).map((item) => (
                    <li key={item.label}>
                      <span className="font-medium text-foreground">{item.label}</span>
                      {item.detail ? ` · ${item.detail}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
        <div className="mv-up mt-6 flex flex-wrap justify-center gap-2" style={delay(4)}>
          {SUGGESTED_QUESTIONS.map((q) => (
            <span key={q} className="rounded-full border border-border bg-white px-3 py-1.5 text-sm text-muted-foreground">
              {q}
            </span>
          ))}
        </div>
      </Band>

      <Band eyebrow="The rest of it" title="What else it works out, every night">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKS_OUT.map((w, i) => (
            <div key={w.title} className="mv-up rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i % 8, 70)}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <w.icon className="h-5 w-5" />
              </span>
              <p className="mt-3 font-semibold leading-snug">{w.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{w.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="dark" eyebrow="How it thinks" title="Arithmetic you can check, not a black box">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: HelpCircle, title: "A “why” on every number", text: "Open any figure to see the visits, the comparison and the assumptions behind it." },
            { icon: GraduationCap, title: "It learns your salon", text: "Which message, language, weekday and discount work for your customers, from your own results." },
            { icon: Brain, title: "No chatbot", text: "Nothing talks to your customers on its own. Messages are fixed wordings you can read first." },
          ].map((x, i) => (
            <div key={x.title} className="mv-up rounded-2xl border border-white/10 bg-white/5 p-5" style={delay(i)}>
              <x.icon className="h-6 w-6 text-amber-200" />
              <p className="mt-3 text-lg font-semibold text-white">{x.title}</p>
              <p className="mt-1 text-sm text-slate-300">{x.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="In short" title="What we say about Accelio's mind, and why we can">
        <ClaimGrid claims={claimsFor("intelligence")} columns={3} />
      </Band>

      <Band tone="tint" eyebrow="Then it acts" title="Knowing is half. The other half:">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PageLink href="/smart-offers" icon={Sparkles} title="Smart offers" text="Which offer, to whom, at the smallest discount that works." index={0} />
          <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="WhatsApp reminders" text="The due list, turned into polite messages." index={1} />
          <PageLink href="/features/proof-of-money" icon={Droplets} title="Proof of money" text="What all of this earned, measured." index={2} />
          <PageLink href="/features/billing-counter" icon={Receipt} title="The billing counter" text="Where the facts come from." index={3} />
        </div>
      </Band>

      <CtaBand title="Let your bills start talking." sub="The counter is free. Accelio starts learning with your first bill." />
    </PageShell>
  );
}
