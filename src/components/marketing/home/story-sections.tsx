import Link from "next/link";
import { ArrowRight, BellRing, IndianRupee, MessageCircle, ReceiptText } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { DemoVideo } from "./demo-video";
import { PhoneFrame } from "./phone-frame";
import { SalonPhoto } from "./salon-photo";

/* ------------------------------ Shops ------------------------------ */

const SHOPS = [
  {
    kind: "mens" as const,
    href: "/for/mens-salon",
    title: "Men's salons",
    line: "Haircut every 4 weeks, beard every 10 days. Accelio learns each customer's own cycle.",
  },
  {
    kind: "unisex" as const,
    href: "/for/unisex-salon",
    title: "Unisex salons",
    line: "One counter for everyone, sales per staff member, and a day-end report in one tap.",
  },
  {
    kind: "parlour" as const,
    href: "/for/beauty-parlour",
    title: "Beauty parlours",
    line: "Discreet reminders never name the service. Threading, waxing and facials stay private.",
  },
];

export function ShopsSection() {
  return (
    <section id="for-your-shop" className="scroll-mt-20 py-16 sm:py-20">
      <div className="container">
        <SectionHeading
          eyebrow="Who it's for"
          heading="Made for the neighbourhood shops of Kolkata"
          subheading="Men's salons, unisex salons and beauty parlours with 2–6 staff and a register full of regulars."
        />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SHOPS.map((shop) => (
            <Link prefetch={false} key={shop.kind} href={shop.href} className="group block overflow-hidden rounded-2xl border border-border bg-white shadow-card transition-shadow hover:shadow-lg">
              <SalonPhoto kind={shop.kind} alt={shop.title} />
              <div className="p-5">
                <p className="text-lg font-semibold">{shop.title}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">{shop.line}</p>
                <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 group-hover:underline">
                  See how it works for you <ArrowRight className="h-4 w-4" />
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- Register ---------------------------- */

const REGISTER_ROWS = [
  { name: "Ananya D.", service: "Hair spa", date: "3/10" },
  { name: "Rohit Sen", service: "Cut + beard", date: "5/10" },
  { name: "Priya G.", service: "Threading", date: "6/10" },
  { name: "Arjun B.", service: "Haircut", date: "8/10" },
  { name: "Moumita", service: "Facial", date: "9/10" },
];

const DUE = [
  { name: "Ananya Das", detail: "Hair spa · due 2 days ago", amount: "₹600" },
  { name: "Rohit Sen", detail: "Haircut + beard · due today", amount: "₹350" },
  { name: "Priya Ghosh", detail: "Due today · discreet", amount: "₹120" },
  { name: "Arjun Basu", detail: "Haircut · due tomorrow", amount: "₹250" },
];

export function RegisterSection() {
  return (
    <section className="border-y border-border/70 bg-amber-50/40 py-16 sm:py-20">
      <div className="container grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading
            align="left"
            eyebrow="The problem"
            heading="Your register already knows who stopped coming."
            subheading="A customer who came every month skips two months, and nobody notices. The register just turns a new page."
          />
          <p className="mt-4 max-w-xl text-muted-foreground">
            Accelio reads every bill, learns when each customer usually comes back for each service, and tells you who
            is due today, before they start going to the salon down the road.
          </p>
          <Link prefetch={false}
            href="/check"
            className="mt-6 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
          >
            Upload your customer list and see what it&apos;s losing (free, 2 minutes)
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-[0.9fr_1.1fr] sm:items-center">
          {/* Paper register */}
          <div className="relative -rotate-2 rounded-xl border border-amber-200 bg-[#fffdf5] p-4 shadow-lg" aria-hidden="true">
            <p className="mb-2 border-b-2 border-rose-300 pb-1 font-serif text-sm italic text-slate-600">Customer register · Oct</p>
            <ul className="space-y-0">
              {REGISTER_ROWS.map((row) => (
                <li
                  key={row.name}
                  className="flex justify-between border-b border-sky-200/80 py-1.5 font-serif text-[13px] italic text-slate-700"
                >
                  <span>{row.name}</span>
                  <span className="text-slate-500">{row.service}</span>
                  <span className="text-slate-400">{row.date}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-center font-serif text-xs italic text-slate-400">…and 40 more pages</p>
          </div>

          {/* Due today */}
          <div className="rounded-2xl border border-border bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Due today</p>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">11 · ₹6,400</span>
            </div>
            <ul className="space-y-2">
              {DUE.map((d) => (
                <li key={d.name} className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
                  <span>
                    <span className="block text-sm font-medium">{d.name}</span>
                    <span className="block text-xs text-muted-foreground">{d.detail}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{d.amount}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-center text-xs text-muted-foreground">Example names and amounts</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ Steps ------------------------------ */

const STEPS = [
  {
    icon: ReceiptText,
    title: "Bill at the counter",
    hi: "काउंटर पर बिल",
    text: "Phone number first: type 4 digits, tap the customer, tap their usual services. New customers need only a name.",
  },
  {
    icon: MessageCircle,
    title: "Bill on WhatsApp",
    hi: "WhatsApp पर बिल",
    text: "The customer gets their bill, stamps and cashback on WhatsApp, with a Yes / No button for reminders and offers.",
  },
  {
    icon: BellRing,
    title: "Reminder when due",
    hi: "समय पर रिमाइंडर",
    text: "Every morning you get the list of customers due today. One tap and Accelio reminds them, from your own number.",
  },
  {
    icon: IndianRupee,
    title: "See the money",
    hi: "कितना पैसा लौटा",
    text: "The Money back report shows who came back after a reminder and the ₹ they spent, compared fairly.",
  },
];

export function StepsSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-20">
      <div className="container">
        <SectionHeading
          eyebrow="How it works"
          heading="Bill. Remind. Get them back."
          subheading="Staff only ever do step 1. Accelio does the rest."
        />
        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative rounded-2xl border border-border bg-white p-5 shadow-card">
              <span className="absolute right-4 top-4 text-4xl font-bold text-muted/80" aria-hidden="true">
                {i + 1}
              </span>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <step.icon className="h-5 w-5" />
              </span>
              <p className="mt-4 font-semibold">{step.title}</p>
              <p className="text-xs text-muted-foreground">{step.hi}</p>
              <p className="mt-2 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* --------------------------- Video tour ---------------------------- */

const PHONES = [
  {
    scene: "customer-chat",
    title: "On your customer's phone",
    text: "Their bill arrives on WhatsApp. They tap Yes. When they're due, a friendly reminder, and they reply to book.",
  },
  {
    scene: "owner",
    title: "On your phone",
    text: "9 am: who's due today and what it's worth. Tap Send reminders. 8:30 pm: today's sales and who came back.",
  },
];

export function VideoTourSection() {
  return (
    <section className="overflow-hidden bg-slate-950 py-16 text-white sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-200">
            See it work
          </span>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Everything happens on WhatsApp</h2>
          <p className="mt-3 text-lg text-slate-300">
            No new app for your customers. No computer for you. Just the WhatsApp everyone already uses.
          </p>
        </div>
        <div className="mx-auto mt-12 grid max-w-4xl gap-12 sm:grid-cols-2">
          {PHONES.map((p) => (
            <figure key={p.scene} className="flex flex-col items-center text-center">
              <PhoneFrame className="w-full max-w-[280px] border-slate-700">
                <DemoVideo scene={p.scene} label={p.title} />
              </PhoneFrame>
              <figcaption className="mt-6 max-w-sm">
                <p className="text-lg font-semibold">{p.title}</p>
                <p className="mt-1.5 text-sm text-slate-300">{p.text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
