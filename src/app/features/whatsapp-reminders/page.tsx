import type { Metadata } from "next";
import { BarChart3, BellRing, Brain, EyeOff, Hand, MessageCircle, Receipt, ShieldCheck, Sparkles, Star, UserCheck } from "lucide-react";
import { Band, ChatMock, ClaimGrid, CtaBand, FaqList, PageHero, PageLink, PageShell, Step, delay } from "@/components/marketing/blocks";
import { DueList, RhythmChart } from "@/components/marketing/visuals";
import { CountUp } from "@/components/marketing/motion/count-up";
import { claim, claimsFor, MESSAGE_LANGUAGES } from "@/lib/marketing/claims";
import { faqsFor } from "@/lib/marketing/faqs";
import { exampleDueToday, exampleMessage, exampleRhythm } from "@/lib/marketing/examples";
import { sampleSalon } from "@/lib/offers/sample-salon";
import { RECOMMENDATION_CONTACT_COOLDOWN_DAYS } from "@/lib/recommendations/constants";
import { FEEDBACK_COOLDOWN_DAYS, reviewLinkText } from "@/lib/feedback/feedback";
import { WIN_BACK_MAX_TRIES } from "@/lib/intelligence/win-back";
import { PLANS, formatPlanPrice } from "@/lib/billing/plans";
import { FREE_MONTH_DAYS } from "@/lib/billing/free-month";
import { TEMPLATE_LANGUAGES, TEMPLATE_LANGUAGE_LABELS } from "@/lib/templates/catalog";

export const metadata: Metadata = {
  title: "WhatsApp reminders for salons: each customer, when they are due",
  description:
    "Accelio reminds each customer on WhatsApp when they are due by their own rhythm, in English, Hindi, Hinglish or Bengali, only if they said yes, and not to a number messaged in the last 7 days. With discreet wording for beauty parlours.",
  alternates: { canonical: "/features/whatsapp-reminders" },
  openGraph: { title: "WhatsApp reminders | Accelio", description: "The right customer, on the right day, in their language, and never too often." },
};

const LIMITS = [
  { icon: UserCheck, big: "Only if they said yes", text: "By tapping Yes on the bill, messaging you, or telling your staff. No yes, no reminders." },
  { icon: Hand, big: `1 in ${RECOMMENDATION_CONTACT_COOLDOWN_DAYS} days`, text: "Accelio's own reminders never go to a number messaged in the last 7 days. Campaigns you send yourself are separate." },
  { icon: BellRing, big: `${WIN_BACK_MAX_TRIES} tries, then stop`, text: "For a regular who stopped coming. After the third reminder, Accelio's reminders stop until they visit." },
  { icon: ShieldCheck, big: "STOP means stop", text: "A customer who replies STOP gets no more reminders or offers, unless they opt in again." },
];

const LADDER = [
  { day: "When they are late", title: "A friendly reminder", text: "The normal reminder. Many regulars only needed the nudge." },
  { day: "14 or more days later", title: "A small offer", text: "A small offer, 10% to begin with. It goes out with that morning's reminders when you tap Send." },
  { day: "21 or more days after that", title: "A last message", text: "Says it is the last one. Then Accelio stops until they visit again." },
];

export default function WhatsappRemindersPage() {
  const salon = sampleSalon();
  const rhythm = exampleRhythm(salon);
  const due = exampleDueToday(salon);
  const bill = exampleMessage("whatsapp_bill", "en");
  const standard = exampleMessage("return_reminder", "en", "standard", { service: "facial" });
  const discreet = exampleMessage("return_reminder", "en", "discreet");
  const digest = exampleMessage("owner_daily_digest", "en");
  const review = exampleMessage("review_request", "en");
  return (
    <PageShell>
      <PageHero
        eyebrow="WhatsApp reminders"
        title="The right customer, on the right day,"
        accent="and never too often."
        sub="A haircut customer is due in four weeks; a threading customer in under three. Accelio keeps each customer's own clock for each service and reminds them on WhatsApp when it runs out. Only customers who said yes, and never to a number Accelio messaged in the last week."
        hi={claim("own-rhythm").hi}
        aside={<ChatMock title="Style Studio" lines={[{ from: "salon", text: exampleMessage("return_reminder", "en").text, time: "10:02 am" }, { from: "customer", text: "Sunday morning works?", time: "10:20 am" }, { from: "salon", text: "Yes, Sunday 11 am. See you!", time: "10:21 am" }]} />}
        points={["Sent from your salon's number", `${TEMPLATE_LANGUAGES.length} languages`, "Replies saved in Accelio"]}
        secondary={{ href: "/how-it-works", label: "How Accelio works" }}
      />

      <section className="container">
        <Step
          as="h2"
          n={1}
          title="Consent comes first, on the bill itself"
          hi={claim("consent").hi}
          visual={<ChatMock title="Style Studio" lines={[{ from: "salon", text: bill.text, buttons: bill.buttons, picked: bill.buttons[0], time: "6:42 pm" }]} />}
          facts={["The answer, the date and how it was given are saved with the customer.", "Bills and replies to a customer's own message need no marketing consent; reminders and offers do.", "A QR at the counter lets walk-ins join on WhatsApp themselves."]}
        >
          <p>After a bill, the customer gets it on WhatsApp with one question: do you want reminders and offers? One tap, Yes or No. That tap is the permission, and every later message checks it.</p>
        </Step>

        <Step
          as="h2"
          n={2}
          flip
          title="Each customer has their own clock"
          hi="हर सर्विस का अपना समय।"
          visual={<RhythmChart example={rhythm} />}
          facts={["Learnt from the gaps between their own visits, per service.", "A reminder for someone just due waits up to 3 days for the day before their usual weekday.", "New to Accelio? It starts from the usual gap for that service."]}
        >
          <p>
            A reminder on a fixed date for everyone reaches most people on the wrong day. Accelio measures the gaps between each customer&apos;s visits, so the message arrives when that person is actually due.
          </p>
        </Step>

        <Step
          as="h2"
          n={3}
          title="You approve with one tap each morning"
          hi="सुबह एक टैप, और रिमाइंडर चले जाते हैं।"
          visual={<ChatMock title="Accelio" lines={[{ from: "salon", text: digest.text, buttons: digest.buttons, picked: digest.buttons[0], time: "9:00 am" }, { from: "salon", text: "✅ Reminders sent to 12 customers.", time: "9:10 am" }]} />}
          facts={["How many are due today and what their visits are worth, on your WhatsApp.", "Send reminders, or Not today.", "Nothing goes out to customers until you tap."]}
        >
          <p>You do not open an app to run reminders. The morning message comes to the owner&apos;s phone with the number of customers due and what they are worth. Tap once.</p>
        </Step>

        <Step
          as="h2"
          n={4}
          flip
          title="Accelio picks who is worth a message"
          hi="किसे संदेश भेजना फ़ायदेमंद है, यह Accelio चुनता है।"
          visual={<DueList rows={due} />}
          facts={["Ranked by what the visit is worth and how much a reminder helps.", "Once enough customers are measured, a group that returns just as often without a reminder stops getting them.", "When your month's messages run short, the best ones go first."]}
        >
          <p>Messages cost money, so they should go where they bring someone back. Accelio ranks the due list and tells you which reminders are worth sending.</p>
        </Step>
      </section>

      <Band tone="tint" eyebrow="Languages" title={`The same reminder in ${MESSAGE_LANGUAGES.length} languages`} sub="These are the real messages Accelio sends, with example names. You choose the language for your salon.">
        <div className="grid gap-4 md:grid-cols-2">
          {TEMPLATE_LANGUAGES.map((lang, i) => (
            <div key={lang} className="mv-up rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i)}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-700">{TEMPLATE_LANGUAGE_LABELS[lang]}</p>
              <p className="rounded-2xl rounded-tl-sm bg-[#e7fce3] px-4 py-3 text-sm leading-relaxed text-slate-800" lang={lang === "hinglish" ? "hi-Latn" : lang}>
                {exampleMessage("return_reminder", lang).text}
              </p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="For parlours" title="Discreet reminders never name the service" sub="A customer's family may see her phone. With discreet mode on, the reminder says it is time for a visit, and nothing about what for.">
        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
          <div className="mv-left rounded-2xl border border-border bg-white p-4 shadow-card">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Standard</p>
            <p className="rounded-2xl rounded-tl-sm bg-[#e7fce3] px-4 py-3 text-sm leading-relaxed text-slate-800">{standard.text}</p>
          </div>
          <div className="mv-right rounded-2xl border-2 border-brand-300 bg-white p-4 shadow-card">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
              <EyeOff className="h-3.5 w-3.5" /> Discreet
            </p>
            <p className="rounded-2xl rounded-tl-sm bg-[#e7fce3] px-4 py-3 text-sm leading-relaxed text-slate-800">{discreet.text}</p>
          </div>
        </div>
      </Band>

      <Band tone="dark" eyebrow="The limits" title="Polite by construction" sub="These are built into the product. They are how a salon keeps its WhatsApp welcome.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LIMITS.map((l, i) => (
            <div key={l.big} className="mv-up rounded-2xl border border-white/10 bg-white/5 p-5" style={delay(i)}>
              <l.icon className="h-6 w-6 text-amber-200" />
              <p className="mt-3 text-xl font-semibold text-white">{l.big}</p>
              <p className="mt-1 text-sm text-slate-300">{l.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="Regulars who stopped" title={`A ladder of ${WIN_BACK_MAX_TRIES} tries, measured like everything else`} sub="A lost regular is worth more than one reminder, and less than being pestered.">
        <ol className="mx-auto grid max-w-4xl gap-4 md:grid-cols-3">
          {LADDER.map((s, i) => (
            <li key={s.title} className="mv-up relative rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i, 160)}>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">{i + 1}</span>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-brand-700">{s.day}</p>
              <p className="font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="mv-up mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground" style={delay(4)}>
          Customers kept aside get none of Accelio&apos;s three reminders, so the money-back report can compare the two groups.
        </p>
      </Band>

      <Band tone="tint" eyebrow="After the visit" title="Feedback first, then a Google review">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <ChatMock title="Style Studio" lines={[{ from: "salon", text: review.text, time: "7:10 pm" }, { from: "customer", text: "5", time: "7:14 pm" }, { from: "salon", text: reviewLinkText("en", "Style Studio", "g.page/r/your-salon/review"), time: "7:14 pm" }]} />
          <ul className="space-y-3">
            {[
              [Star, "Customers who agreed are asked", `When switched on: a few hours after the bill, a rating from 1 to 5 by replying to one message. Not more than once in ${FEEDBACK_COOLDOWN_DAYS} days.`],
              [MessageCircle, "Happy customers get your Google review link", "It goes only to those who rated you 4 or 5 (you can set the bar)."],
              [ShieldCheck, "Low ratings come to you first", "Low ratings are flagged in the app (and on WhatsApp when it can be delivered), and Accelio groups the comments into reasons: waiting time, price, staff behaviour, the result, cleanliness."],
            ].map(([Icon, title, text], i) => {
              const I = Icon as React.ComponentType<{ className?: string }>;
              return (
                <li key={title as string} className="mv-up flex gap-3 rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i)}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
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

      <Band eyebrow="What it costs" title="Messages are included" sub="No per-message bill to work out at the end of the month.">
        <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-3">
          {[
            { big: PLANS.starter.limits.maxWhatsappMessagesPerMonth, label: `${PLANS.starter.name} · ${formatPlanPrice(PLANS.starter)} a month`, text: "WhatsApp messages included" },
            { big: PLANS.growth.limits.maxWhatsappMessagesPerMonth, label: `${PLANS.growth.name} · ${formatPlanPrice(PLANS.growth)} a month`, text: "WhatsApp messages included" },
            { big: FREE_MONTH_DAYS, label: "Free month of reminders", text: "days, from your first reminder" },
          ].map((p, i) => (
            <div key={p.label} className="mv-up rounded-2xl border border-border bg-white p-5 text-center shadow-card" style={delay(i)}>
              <p className="text-4xl font-semibold tracking-tight text-brand-700">
                <CountUp to={p.big} />
              </p>
              <p className="text-sm text-muted-foreground">{p.text}</p>
              <p className="mt-2 text-sm font-semibold">{p.label}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="tint" eyebrow="In short" title="What we say about reminders, and why we can">
        <ClaimGrid claims={[...claimsFor("whatsapp"), claim("consent"), claim("official-whatsapp")]} />
      </Band>

      <Band eyebrow="Next" title="A reminder is only worth sending if you can see what it earned">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PageLink href="/features/proof-of-money" icon={BarChart3} title="Proof of money" text="Reminded customers against customers kept aside." index={0} />
          <PageLink href="/smart-offers" icon={Sparkles} title="Smart offers" text="When a reminder is not enough: the right offer, to the right people." index={1} />
          <PageLink href="/intelligence" icon={Brain} title="Accelio's mind" text="How it knows who is due and who would come anyway." index={2} />
          <PageLink href="/features/billing-counter" icon={Receipt} title="The billing counter" text="Where every reminder starts: one bill." index={3} />
        </div>
      </Band>

      <Band tone="tint" eyebrow="Questions" title="About WhatsApp" narrow>
        <FaqList items={faqsFor("whatsapp")} />
      </Band>

      <CtaBand title="Stop losing regulars to forgetting." sub={`Start with the free counter. Try reminders free for ${FREE_MONTH_DAYS} days when you are ready.`} />
    </PageShell>
  );
}
