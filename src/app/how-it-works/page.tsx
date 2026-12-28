import type { Metadata } from "next";
import { BarChart3, BellRing, Brain, Receipt, ShieldCheck, Sparkles } from "lucide-react";
import { Band, ChatMock, ClaimGrid, CtaBand, FaqList, LoopDiagram, PageHero, PageLink, PageShell, Step, delay } from "@/components/marketing/blocks";
import { BillTimeline, DueList, HoldbackDots, MoneyBackSum, RhythmChart } from "@/components/marketing/visuals";
import { claim } from "@/lib/marketing/claims";
import { faqsFor } from "@/lib/marketing/faqs";
import { EXAMPLE_MONEY_BACK_COUNTS, exampleDueToday, exampleMessage, exampleMoneyBack, exampleRhythm } from "@/lib/marketing/examples";
import { sampleSalon } from "@/lib/offers/sample-salon";
import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { DEFAULT_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { WARMUP_DAYS, WARMUP_DAYS_LONG } from "@/lib/intelligence/history";
import { DAYS_FOR_REAL_NUMBER } from "@/lib/proof/real-number";

export const metadata: Metadata = {
  title: "How Accelio works: from one bill to a customer who came back",
  description:
    "Bill on any phone, Accelio learns each customer's rhythm, reminds them on WhatsApp when they are due, and shows the ₹ those reminders really brought back. Every step explained, with worked examples.",
  alternates: { canonical: "/how-it-works" },
  openGraph: { title: "How Accelio works | Accelio", description: "Bill. Learn. Remind. Return. Proof. The whole loop, explained step by step." },
};

const TIMELINE = [
  { when: "Day 1", title: "You bill. Accelio remembers.", text: "Billing and the day-end report work from the first bill. Bring your old register and Accelio shows who is overdue the same day." },
  { when: "Week 1", title: "Reminders can start", text: "Until it knows your customers, Accelio uses the usual gap for each service (a haircut about every 4 weeks). The WhatsApp bill asks each customer if they want reminders." },
  { when: `Day ${DAYS_FOR_REAL_NUMBER}`, title: "Your own “₹ you're losing” number", text: "Two weeks of bills are enough to show what late regulars are costing you. With a register file it shows on day one." },
  { when: "Week 5", title: "This week against your usual week", text: "Comparisons start only when there are enough of your own weeks to compare with. Until then you see the date, not a guess." },
  { when: `Day ${WARMUP_DAYS} to ${WARMUP_DAYS_LONG}`, title: "Accelio knows who is new", text: `In the first weeks most “first bills” are old customers. After ${WARMUP_DAYS} days (${WARMUP_DAYS_LONG} in a parlour or unisex salon) Insights counts a first bill as a new customer, and second-visit nudges begin.` },
  { when: "Month 2 on", title: "Proof, in ₹", text: "Once enough reminded customers and customers kept aside have had time to return, the money-back report shows what reminders earned." },
];

export default function HowItWorksPage() {
  const salon = sampleSalon();
  const rhythm = exampleRhythm(salon);
  const due = exampleDueToday(salon);
  const reminder = exampleMessage("return_reminder", "en", "standard", { customer_first_name: rhythm.name.split(" ")[0], service: rhythm.service.toLowerCase() });
  const bill = exampleMessage("whatsapp_bill", "en");
  const digest = exampleMessage("owner_daily_digest", "en");
  const evening = exampleMessage("owner_evening_summary", "en");
  const money = exampleMoneyBack();
  return (
    <PageShell>
      <PageHero
        eyebrow="How it works"
        title="One bill starts it."
        accent="A returning customer finishes it."
        sub="Your staff bill the customer. Accelio does the remembering: who came, for what, and when they should be back. When they are due it reminds them on WhatsApp, and then shows you the money that brought in."
        hi="बिल बनाइए। बाक़ी Accelio याद रखेगा, याद दिलाएगा, और पैसा गिनकर दिखाएगा।"
        points={["Free billing counter", "Works on the phone you have", "No app for your customers"]}
        secondary={{ href: "/features", label: "See every feature" }}
      />

      <Band eyebrow="The loop" title="Bill. Learn. Remind. Return. Proof." sub="Five steps that repeat for every customer, on their own. Watch them light up in order.">
        <LoopDiagram />
      </Band>

      <section className="container">
        <Step
          n={1}
          title={`Bill the customer in about ${BILL_TARGET_SECONDS.repeat} seconds`}
          hi="फ़ोन नंबर के 4 अंक, रोज़ वाली सर्विस, सेव।"
          visual={<BillTimeline />}
          facts={[claim("bill-regular").text, claim("bill-new").text, claim("offline").text, claim("no-double-bills").text]}
        >
          <p>
            Staff type four digits of the customer&apos;s phone number. They tap the name, and the card opens with the last visit and the usual services, each one tap. Choose cash, UPI or card, and save.
          </p>
          <p>That bill is the only entry anyone makes. Accelio does the remembering from here.</p>
        </Step>

        <Step
          n={2}
          flip
          title="Accelio learns each customer's rhythm"
          hi="हर ग्राहक का अपना समय, हर सर्विस के लिए।"
          visual={<RhythmChart example={rhythm} />}
          facts={["A separate rhythm for each service: a beard trim comes round faster than a haircut.", "The expected range shifts for their usual weekday, salary week and the season.", "It starts from the usual gap for the service and relies mostly on their own from the fourth visit."]}
        >
          <p>
            Every visit is a dot on that customer&apos;s line. The gaps between the dots are their rhythm. {rhythm.name.split(" ")[0]} here comes every {rhythm.usualGap} days, so Accelio knows the days he should be back, not a date picked
            for everyone.
          </p>
          <p>The picture on this page is not a drawing: it is a customer of our sample salon, worked out by the same code the app runs.</p>
        </Step>

        <Step
          n={3}
          title="When they are due, a WhatsApp reminder goes out"
          hi="समय होने पर WhatsApp पर एक छोटा, विनम्र संदेश।"
          visual={<ChatMock title="Style Studio" lines={[{ from: "salon", text: reminder.text, time: "10:02 am" }, { from: "customer", text: "Kal 6 baje aa sakta hoon?", time: "10:15 am" }, { from: "salon", text: "Ji bilkul, kal 6 baje. Dhanyavaad!", time: "10:16 am" }]} />}
          facts={[claim("consent").text, claim("no-spam").text, claim("languages").text]}
        >
          <p>
            The message is short and in your salon&apos;s name. It asks the customer to reply to book, and their reply is saved on their page in Accelio. The wording shown here is the real message Accelio sends, filled with example names.
          </p>
          <p>You stay in charge: on mornings when someone is due, Accelio tells you on WhatsApp how many customers are due, and you tap Send reminders.</p>
        </Step>

        <Step
          n={4}
          flip
          title="They come back, and are billed again"
          hi="ग्राहक लौटता है, बिल बनता है, चक्र फिर शुरू।"
          visual={<DueList rows={due} />}
          facts={["Once enough customers are measured, a group that returns just as often without a reminder stops getting them.", "A regular who stopped gets up to 3 reminders: a plain one, then one with a small offer, then a last message. After that Accelio's reminders stop.", "A new customer gets a nudge timed for their second visit."]}
        >
          <p>
            Accelio keeps a list of who to remind today, in order of what each visit is worth and how likely a message is to help. The list on this page is from our sample salon, with the reasons the app gives.
          </p>
          <p>When the customer walks in, the next bill closes the loop and resets their clock.</p>
        </Step>

        <Step
          n={5}
          title="You see the money reminders really brought"
          hi="पैसा अंदाज़े से नहीं, नाप कर।"
          visual={<MoneyBackSum counts={EXAMPLE_MONEY_BACK_COUNTS} estimate={money} />}
          facts={[claim("holdback").text, claim("estimate-labelled").text]}
        >
          <p>
            Some customers would have come back without a reminder. To count only the ones the reminder brought, Accelio keeps about {DEFAULT_HOLDOUT_PERCENT}% of due customers aside, picked at random, and compares the two groups.
          </p>
          <HoldbackDots />
        </Step>
      </section>

      <Band tone="tint" eyebrow="Your side of it" title="Two WhatsApp messages a day keep you in charge" sub="No dashboard to remember to open. The owner's update comes to the owner's phone.">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <p className="mv-up mb-3 text-center text-sm font-semibold text-muted-foreground">Morning · सुबह</p>
            <ChatMock title="Accelio" lines={[{ from: "salon", text: digest.text, buttons: digest.buttons, picked: digest.buttons[0], time: "9:00 am" }, { from: "salon", text: "✅ Reminders sent to 12 customers.", time: "9:10 am" }]} />
          </div>
          <div>
            <p className="mv-up mb-3 text-center text-sm font-semibold text-muted-foreground">Evening · शाम</p>
            <ChatMock title="Accelio" lines={[{ from: "salon", text: evening.text, time: "9:30 pm" }]} />
            <p className="mv-up mx-auto mt-4 max-w-sm text-center text-sm text-muted-foreground" style={delay(3)}>
              On the 1st of each month a short monthly report follows, with the money reminders brought back.
            </p>
          </div>
        </div>
      </Band>

      <Band eyebrow="What the customer sees" title="A bill on WhatsApp, and one question" sub="No app to install, no card to carry. The bill is also where the customer says yes or no to reminders." narrow>
        <ChatMock title="Style Studio" lines={[{ from: "salon", text: bill.text, buttons: bill.buttons, picked: bill.buttons[0], time: "6:42 pm" }, { from: "note", text: "Saved in Accelio: reminders and offers allowed, with today's date" }]} />
      </Band>

      <Band tone="amber" eyebrow="From day one" title="What Accelio knows, and when" sub="A new salon's numbers are thin at first. Accelio tells you what it can already say and the date the rest will be ready.">
        <ol className="relative mx-auto max-w-3xl space-y-4 before:absolute before:bottom-2 before:left-[1.15rem] before:top-2 before:w-px before:bg-brand-200">
          {TIMELINE.map((t, i) => (
            <li key={t.when} className="mv-up relative flex gap-4" style={delay(i)}>
              <span className="relative z-10 mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{i + 1}</span>
              <div className="flex-1 rounded-2xl border border-border bg-white p-4 shadow-card">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{t.when}</p>
                <p className="mt-0.5 font-semibold">{t.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Band>

      <Band eyebrow="In short" title="What we promise, and how we can say it" sub="Every line below can be opened to see what it rests on.">
        <ClaimGrid claims={[claim("free-counter"), claim("own-rhythm"), claim("consent"), claim("holdback"), claim("says-not-yet"), claim("your-data")]} />
      </Band>

      <Band tone="tint" eyebrow="Go deeper" title="Each part, explained">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <PageLink href="/features/billing-counter" icon={Receipt} title="The billing counter" text="The 8-second bill, offline billing, UPI QR, split payment, GST invoices, day-end report." index={0} />
          <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="WhatsApp reminders" text="Who gets a message, when, in which language, and the limits that keep it polite." index={1} />
          <PageLink href="/features/proof-of-money" icon={BarChart3} title="Proof of money" text="How keeping a few customers aside turns a guess into a measured number." index={2} />
          <PageLink href="/intelligence" icon={Brain} title="Accelio's mind" text="What it works out from your bills, with live examples from a sample salon." index={3} />
          <PageLink href="/smart-offers" icon={Sparkles} title="Smart offers" text="Which offer, to whom, at the smallest discount that still works." index={4} />
          <PageLink href="/trust" icon={ShieldCheck} title="Trust and privacy" text="Consent, STOP, limits, who sees what, and where data is kept." index={5} />
        </div>
      </Band>

      <Band eyebrow="Questions" title="Before you start" narrow>
        <FaqList items={faqsFor("start")} />
      </Band>

      <CtaBand title="Start with one bill." sub="The counter is free. Set it up today and bill your next customer on it." />
    </PageShell>
  );
}
