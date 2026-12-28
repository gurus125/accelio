import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Ban, Database, Download, Eye, FileLock2, Hand, KeyRound, Lock, MessageCircle, Receipt, Server, ShieldCheck, UserCheck } from "lucide-react";
import { Band, ChatMock, ClaimGrid, CtaBand, FaqList, PageHero, PageLink, PageShell, delay } from "@/components/marketing/blocks";
import { CompareTable } from "@/components/marketing/visuals";
import { CountUp } from "@/components/marketing/motion/count-up";
import { AUTOMATED_CHECKS, TEST_TIME_ZONES, claim, claimsFor } from "@/lib/marketing/claims";
import { faqsFor } from "@/lib/marketing/faqs";
import { exampleMessage } from "@/lib/marketing/examples";
import { RECOMMENDATION_CONTACT_COOLDOWN_DAYS } from "@/lib/recommendations/constants";
import { WIN_BACK_MAX_TRIES } from "@/lib/intelligence/win-back";
import { FEEDBACK_COOLDOWN_DAYS } from "@/lib/feedback/feedback";

export const metadata: Metadata = {
  title: "Trust and privacy: consent, limits and who sees your customers",
  description:
    "How Accelio treats your customers' numbers: reminders only with consent, STOP honoured at once, limits on how often anyone is messaged, each salon's data kept apart, staff roles, data stored primarily in India, and your list downloadable at any time.",
  alternates: { canonical: "/trust" },
  openGraph: { title: "Trust and privacy | Accelio", description: "Consent, limits, who sees what, and where your data is kept." },
};

const LIMITS = [
  { to: RECOMMENDATION_CONTACT_COOLDOWN_DAYS, unit: "days", title: "between reminders or offers", text: "to the same number, at the least." },
  { to: WIN_BACK_MAX_TRIES, unit: "tries", title: "for a regular who stopped", text: "then Accelio leaves them alone until they visit." },
  { to: FEEDBACK_COOLDOWN_DAYS, unit: "days", title: "between feedback requests", text: "to the same customer, at the least." },
];

const KEPT = [
  { icon: Database, title: "Each salon's data is kept apart", text: "The lock is in the database itself, on every table: a request from one salon cannot return another salon's customers or bills, whatever the screen asks for." },
  { icon: Server, title: "Stored primarily in India", text: "With our cloud providers in the Mumbai region where they offer it. The Privacy page lists each provider and what it handles." },
  { icon: KeyRound, title: "Payments go through Razorpay", text: "Plan payments are taken on Razorpay's own checkout. Accelio does not see or store your card details." },
  { icon: FileLock2, title: "Messages from WhatsApp are verified", text: "Accelio accepts a delivery from WhatsApp only when it carries WhatsApp's signature, so nobody else can post replies or opt-outs in a customer's name." },
  { icon: Eye, title: "Error reports carry no customer data", text: "If error reporting is switched on, it is set to collect no personal data." },
  { icon: Download, title: "Your list leaves with you", text: "Download your customer list as a spreadsheet file whenever you like. Stop paying and the counter, the customers and the history all stay." },
];

const NEVER = [
  "Sell personal data",
  "Market to your customers for ourselves",
  "Message a customer who said no or replied STOP",
  "Let a chatbot reply to your customers",
  "Give customers' phone numbers to an AI service",
  "Show one salon another salon's data",
];

export default function TrustPage() {
  const bill = exampleMessage("whatsapp_bill", "en");
  const reminder = exampleMessage("return_reminder", "en");
  return (
    <PageShell>
      <PageHero
        eyebrow="Trust and privacy"
        title="Your customers gave you their number."
        accent="Here is how Accelio treats it."
        sub="A salon lives on trust: the customer who gives her number expects a bill and a reminder, not a stream of offers. These are the rules Accelio is built on, and the places they are enforced."
        hi={claim("consent").hi}
        aside={<ChatMock title="Style Studio" lines={[{ from: "salon", text: reminder.text, time: "10:02 am" }, { from: "customer", text: "STOP", time: "10:05 am" }, { from: "note", text: "Saved in Accelio: opted out. No reminder or offer is sent to this number again." }]} />}
        points={["Consent before reminders", "STOP honoured at once", "Your list stays yours"]}
        primary={{ href: "/privacy", label: "Read the privacy policy" }}
        secondary={{ href: "/how-it-works", label: "How Accelio works" }}
      />

      <Band eyebrow="1 · Consent" title="Without a yes, no reminders" sub="The question is asked where the customer can answer it herself: on her own WhatsApp, on the bill.">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <ChatMock title="Style Studio" lines={[{ from: "salon", text: bill.text, buttons: bill.buttons, picked: bill.buttons[1], time: "6:42 pm" }, { from: "note", text: "Saved in Accelio: no reminders or offers. Bills still arrive." }]} />
          <ul className="space-y-3">
            {[
              [UserCheck, "Recorded with the customer", "Whether they agreed, when, and where it came from: the button on the WhatsApp bill, a message they sent you, your imported list, or entered by staff."],
              [Hand, "Checked before every send", "Reminders, offers and automations all pass the same check. There is no route around it."],
              [Ban, "STOP works in any message", "A customer who replies STOP or UNSUBSCRIBE is marked as opted out and never sent a reminder or offer again."],
              [Receipt, "Bills are not marketing", "A bill, and a reply to the customer's own message, may be sent without marketing consent, as WhatsApp allows."],
            ].map(([Icon, title, text], i) => {
              const I = Icon as React.ComponentType<{ className?: string }>;
              return (
                <li key={title as string} className="mv-up flex gap-3 rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i)}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600">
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

      <Band tone="tint" eyebrow="2 · Limits" title="How often anyone can be messaged" sub="Built into the product, the same for every salon.">
        <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-3">
          {LIMITS.map((l, i) => (
            <div key={l.title} className="mv-up rounded-2xl border border-border bg-white p-6 text-center shadow-card" style={delay(i)}>
              <p className="text-5xl font-semibold tracking-tight text-brand-700">
                <CountUp to={l.to} />
              </p>
              <p className="text-sm font-medium text-muted-foreground">{l.unit}</p>
              <p className="mt-3 font-semibold">{l.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{l.text}</p>
            </div>
          ))}
        </div>
        <p className="mv-up mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground" style={delay(4)}>
          There is also a limit on how many automated messages a salon can send in a day, and a parlour can switch on discreet reminders that never name the service.
        </p>
      </Band>

      <Band eyebrow="3 · Who sees what" title="Three roles, each with its own part" sub="Your counter staff need the billing screen. They do not need your sales, your customer list or your reports.">
        <CompareTable
          columns={["Counter staff", "Manager", "Owner"]}
          rows={[
            { label: "Bill customers", cells: [true, true, true] },
            { label: "Day report", cells: ["Without staff-wise sales", true, true] },
            { label: "Customer list", cells: [false, true, true] },
            { label: "Run reminders and offers", cells: [false, true, true] },
            { label: "Insights and money reports", cells: [false, false, true] },
            { label: "Money leaks per staff", cells: [false, false, true] },
            { label: "Settings, plan and payments", cells: [false, false, true] },
          ]}
        />
      </Band>

      <Band tone="tint" eyebrow="4 · Kept safe" title="Where your data is, and who can reach it">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {KEPT.map((k, i) => (
            <div key={k.title} className="mv-up rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i)}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <k.icon className="h-5 w-5" />
              </span>
              <p className="mt-4 font-semibold leading-snug">{k.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{k.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="dark" eyebrow="5 · What we don't do" title="Six things Accelio does not do">
        <ul className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2">
          {NEVER.map((n, i) => (
            <li key={n} className="mv-up flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-medium text-white" style={delay(i, 70)}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-500/20">
                <Ban className="h-4 w-4 text-rose-300" />
              </span>
              {n}
            </li>
          ))}
        </ul>
      </Band>

      <Band eyebrow="6 · Checked before release" title="The rules above are tested, not just written down" narrow>
        <div className="mv-up rounded-3xl border border-border bg-white p-8 text-center shadow-card">
          <p className="text-6xl font-semibold tracking-tight text-brand-700">
            <CountUp to={AUTOMATED_CHECKS} suffix="+" />
          </p>
          <p className="mt-2 text-lg font-semibold">automated checks, run in {TEST_TIME_ZONES} time zones</p>
          <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
            Consent and STOP, the message limits, who can see what, bill and GST arithmetic, the money-back sum and every part of Accelio&apos;s predictions are covered by tests that must all pass before a change is released. The number on this page is
            checked too: the test run fails if we claim more than really ran.
          </p>
        </div>
      </Band>

      <Band tone="tint" eyebrow="In short" title="What we say about trust, and why we can">
        <ClaimGrid claims={[...claimsFor("trust"), claim("no-spam"), claim("discreet")]} />
      </Band>

      <Band eyebrow="Your rights" title="India's data protection law, in plain words" narrow>
        <div className="mv-up rounded-2xl border border-border bg-white p-6 shadow-card">
          <p className="text-muted-foreground">
            Under the Digital Personal Data Protection Act, you and your customers can ask what personal data is held, have it corrected or erased, withdraw consent (for WhatsApp messages, by replying STOP), and have a complaint heard by our Grievance
            Officer. The details, the providers we use and how long data is kept are in the policy.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link prefetch={false} href="/privacy" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700">
              <Lock className="h-4 w-4" /> Privacy policy
            </Link>
            <Link prefetch={false} href="/terms" className="inline-flex min-h-11 items-center rounded-lg border border-border bg-white px-4 font-semibold hover:bg-muted">
              Terms
            </Link>
            <Link prefetch={false} href="/contact" className="inline-flex min-h-11 items-center rounded-lg border border-border bg-white px-4 font-semibold hover:bg-muted">
              Contact us
            </Link>
          </div>
        </div>
      </Band>

      <Band tone="tint" eyebrow="Questions" title="About data and privacy" narrow>
        <FaqList items={faqsFor("data")} />
      </Band>

      <Band eyebrow="Related" title="The same care, elsewhere">
        <div className="grid gap-4 sm:grid-cols-3">
          <PageLink href="/features/whatsapp-reminders" icon={MessageCircle} title="WhatsApp reminders" text="What customers receive, and when." index={0} />
          <PageLink href="/features/proof-of-money" icon={BadgeCheck} title="Proof of money" text="Numbers that say when they are not sure." index={1} />
          <PageLink href="/why-accelio" icon={ShieldCheck} title="Why Accelio" text="Every claim we make, with its reason." index={2} />
        </div>
      </Band>

      <CtaBand title="Treat your regulars the way they expect." sub="Start with the free counter. Consent and limits are on from the first bill." />
    </PageShell>
  );
}
