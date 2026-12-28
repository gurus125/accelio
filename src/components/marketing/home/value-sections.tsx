import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  CalendarDays,
  EyeOff,
  FileSpreadsheet,
  Languages,
  NotebookPen,
  ShieldCheck,
  Stamp,
  Users,
  Wallet,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SectionHeading } from "@/components/marketing/section-heading";
import { DemoButton } from "@/components/marketing/demo-button";
import { PLANS, formatPlanPrice } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

/* ----------------------------- Features ---------------------------- */

const FEATURES = [
  { icon: Wallet, title: "Wallet cashback", text: "Set ₹ back per visit with an expiry. Used at the next bill, with a reminder before it expires." },
  { icon: Stamp, title: "Stamp card", text: "\"6th visit 20% off\". Progress is shown on every WhatsApp bill." },
  { icon: NotebookPen, title: "Customer notes", text: "Colour shade, allergies, preferred staff. Right on the customer card at billing." },
  { icon: BarChart3, title: "Day-end report", text: "Total sales, cash vs UPI vs card, sales per staff, top services, new vs returning." },
  { icon: CalendarDays, title: "Fill my slow day", text: "Pick a quiet Tuesday and send an offer to customers who are due anyway." },
  { icon: EyeOff, title: "Discreet mode", text: "For parlours: reminders never name the service. \"Time for your next visit\" is enough." },
  { icon: ShieldCheck, title: "Consent first", text: "Only customers who said yes get reminders. Anyone can reply STOP, and it's honoured." },
  { icon: Languages, title: "Hindi & English", text: "Counter labels in both. Customer messages in English, Hindi or Hinglish." },
  { icon: FileSpreadsheet, title: "Bring your list", text: "Import customers from Excel or CSV and Accelio flags who is already overdue." },
];

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-20 py-16 sm:py-20">
      <div className="container">
        <SectionHeading
          eyebrow="Features"
          heading="Small things regulars notice"
          subheading="Everything a busy counter needs, nothing it doesn't."
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-4 rounded-2xl border border-border bg-white p-5 shadow-card">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <f.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold">{f.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ Proof ------------------------------ */

export function ProofSection() {
  return (
    <section className="border-y border-border/70 bg-gradient-to-b from-brand-50/50 to-white py-16 sm:py-20">
      <div className="container grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading
            align="left"
            eyebrow="Proof, not promises"
            heading="See the money Accelio brought back"
            subheading="Every month, about 1 in 5 customers who are due are kept back on purpose and get no reminder. Comparing the two groups shows what the reminders really did."
          />
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "Return rate of reminded customers vs. customers kept back",
              "Customers who came back and what they spent",
              "₹ recovered, always labelled as an estimate",
              "You choose the share kept back, or switch it off",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-50">
                  <Check className="h-3.5 w-3.5 text-success-600" strokeWidth={3} />
                </span>
                {line}
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Money back · last 90 days</p>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Estimated</span>
          </div>
          <div className="mt-5 space-y-4">
            <RateBar label="Reminded" sub="148 customers" rate={41} className="bg-brand-500" />
            <RateBar label="Kept back" sub="37 customers" rate={22} className="bg-slate-400" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-xs text-muted-foreground">Came back after a reminder</p>
              <p className="mt-1 text-xl font-semibold">61</p>
            </div>
            <div className="rounded-xl bg-success-50 p-3">
              <p className="text-xs text-success-600">Estimated ₹ recovered</p>
              <p className="mt-1 text-xl font-semibold text-success-600">₹14,300</p>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-muted-foreground">Example numbers. Your report uses your own bills.</p>
        </div>
      </div>
    </section>
  );
}

function RateBar({ label, sub, rate, className }: { label: string; sub: string; rate: number; className: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-end justify-between text-sm">
        <span>
          <span className="font-medium">{label}</span> <span className="text-xs text-muted-foreground">· {sub}</span>
        </span>
        <span className="font-semibold tabular-nums">{rate}% came back</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", className)} style={{ width: `${rate}%` }} />
      </div>
    </div>
  );
}

/* ----------------------------- Pricing ----------------------------- */

const free = PLANS.free;
const starter = PLANS.starter;
const growth = PLANS.growth;

function count(n: number): string {
  return n.toLocaleString("en-IN");
}

/** "Up to 500 customers", or "Unlimited customers" when the plan has no cap. */
function customers(max: number | null): string {
  return max === null ? "Unlimited customers" : `Up to ${count(max)} customers`;
}

const TIERS = [
  {
    plan: free,
    price: "₹0",
    period: "forever",
    pitch: "The billing counter",
    lines: [
      "Bill on any phone, phone number first",
      "Customer history, notes and usual services",
      "Day-end report: cash, UPI, card, staff",
      customers(free.limits.maxCustomers),
      free.limits.maxWhatsappMessagesPerMonth > 0
        ? `${count(free.limits.maxWhatsappMessagesPerMonth)} WhatsApp messages / month`
        : "Share bills from your own WhatsApp",
    ],
    cta: "Start free",
    highlight: false,
  },
  {
    plan: starter,
    price: formatPlanPrice(starter),
    period: "/ month",
    pitch: "Bring customers back",
    lines: [
      "Everything in Free",
      "WhatsApp bills with a Yes / No for offers",
      "Return reminders when each customer is due",
      "Morning and evening WhatsApp for the owner",
      "Money back report",
      `${customers(starter.limits.maxCustomers)} · ${count(starter.limits.maxWhatsappMessagesPerMonth)} WhatsApp messages included, top up any time`,
    ],
    cta: `Choose ${starter.name}`,
    highlight: true,
  },
  {
    plan: growth,
    price: formatPlanPrice(growth),
    period: "/ month",
    pitch: "Grow your regulars",
    lines: [
      `Everything in ${starter.name}`,
      "Wallet cashback and stamp card",
      "Fill my slow day and festival offers",
      `${growth.limits.maxStaff} staff accounts`,
      `${customers(growth.limits.maxCustomers)} · ${count(growth.limits.maxWhatsappMessagesPerMonth)} WhatsApp messages included, top up any time`,
    ],
    cta: `Choose ${growth.name}`,
    highlight: false,
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className="scroll-mt-20 py-16 sm:py-20">
      <div className="container">
        <SectionHeading
          eyebrow="Pricing"
          heading="Start free. Pay when it pays."
          subheading="No card to start. Upgrade when you want reminders, and cancel any time."
        />
        <div className="mx-auto mt-12 grid max-w-5xl gap-5 lg:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.plan.id}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-white p-6 shadow-card",
                tier.highlight ? "border-brand-500 shadow-xl ring-1 ring-brand-500" : "border-border"
              )}
            >
              {tier.highlight && (
                <span className="absolute -top-3 left-6 rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white">
                  Recommended
                </span>
              )}
              <p className="text-sm font-semibold text-muted-foreground">{tier.plan.name}</p>
              <p className="mt-1 text-lg font-semibold">{tier.pitch}</p>
              <p className="mt-4">
                <span className="text-4xl font-semibold tracking-tight">{tier.price}</span>{" "}
                <span className="text-sm text-muted-foreground">{tier.period}</span>
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                {tier.lines.map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" strokeWidth={3} />
                    {line}
                  </li>
                ))}
              </ul>
              <Link prefetch={false}
                href="/signup"
                className={buttonVariants({
                  variant: tier.highlight ? "default" : "secondary",
                  className: "mt-6 min-h-11 w-full",
                })}
              >
                {tier.cta}
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link prefetch={false} href="/pricing" className="font-medium text-brand-700 hover:text-brand-800">
            See every limit on the pricing page
          </Link>
        </p>
      </div>
    </section>
  );
}

/* ------------------------------- FAQ ------------------------------- */

const FAQS = [
  {
    q: "Is billing really free?",
    a: `Yes. The Free plan has no time limit and needs no card. It includes the billing counter and the day-end report (${customers(free.limits.maxCustomers).toLowerCase()}).`,
  },
  {
    q: "Do I need a computer?",
    a: "No. Accelio runs in the browser on any Android phone or tablet. The counter screen is built for one-hand use, with big buttons.",
  },
  {
    q: "My staff don't type much English.",
    a: "They mostly type phone digits. Labels are in Hindi and English, and a regular's usual services are one tap each.",
  },
  {
    q: "Will my customers get spammed?",
    a: "No. Only customers who tapped Yes (or agreed at the counter) get reminders and offers, at most what you set per day. Anyone can reply STOP and Accelio stops messaging them.",
  },
  {
    q: "Do messages come from my own WhatsApp number?",
    a: "Yes, from your salon's WhatsApp Business number, connected to Accelio. We help you set it up; Meta's approval usually takes a few days. Billing works fully in the meantime.",
  },
  {
    q: "Can I bring my existing customer list?",
    a: "Yes. Import an Excel or CSV file with names, phone numbers and last visits. Accelio immediately shows who is overdue.",
  },
  {
    q: "Does Accelio make GST invoices?",
    a: "Yes, on the paid plans. Add your GSTIN once in Settings and every bill gets a numbered GST invoice (CGST + SGST) you can print or send on WhatsApp, plus a monthly report for your CA. Composition-scheme salons get a bill of supply. The free plan gives a simple receipt.",
  },
  {
    q: "Who can see my customers' data?",
    a: "Only you and the staff you add. Each salon's data is kept separate at the database level, and we never sell or share your customer list.",
  },
];

export function FaqSection() {
  return (
    <section className="border-t border-border/70 bg-muted/30 py-16 sm:py-20">
      <div className="container max-w-3xl">
        <SectionHeading eyebrow="Questions" heading="Owners usually ask" />
        <div className="mt-10 space-y-3">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-xl border border-border bg-white px-5 shadow-soft open:shadow-card">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <p className="pb-4 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-6 text-center">
          <Link prefetch={false} href="/faq" className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-700 hover:underline">
            All questions and answers <ArrowRight className="h-4 w-4" />
          </Link>
        </p>
      </div>
    </section>
  );
}

/* ---------------------------- Final CTA ---------------------------- */

export function FinalCta() {
  return (
    <section className="py-16 sm:py-20">
      <div className="container">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-slate-900 px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <div className="glow-blob -right-10 -top-10 h-56 w-56 bg-rose-400" aria-hidden="true" />
          <div className="relative mx-auto max-w-2xl">
            <Users className="mx-auto h-10 w-10 text-amber-200" />
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Your regulars are worth remembering.</h2>
            <p className="mt-3 text-lg text-brand-100">Set up the counter today. Your first bill takes a minute.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link prefetch={false}
                href="/signup"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-6 text-base font-semibold text-brand-700 shadow-lg transition-colors hover:bg-brand-50"
              >
                Start billing free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <DemoButton variant="light" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
