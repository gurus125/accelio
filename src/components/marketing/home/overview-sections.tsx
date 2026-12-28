import Link from "next/link";
import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { BellRing, Check, IndianRupee, PlayCircle, Receipt, X } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";

/* --------------------------- Quick facts --------------------------- */

/** Plain facts about the product (no made-up customer numbers). */
const FACTS = [
  { big: "₹0", small: "billing counter, forever" },
  { big: `${BILL_TARGET_SECONDS.repeat} s`, small: "the target for a regular's bill" },
  { big: "Offline", small: "keeps billing without internet" },
  { big: "WhatsApp", small: "bills, reminders and your daily update" },
  { big: "3 languages", small: "English · हिन्दी · বাংলা" },
];

export function FactsBand() {
  return (
    <section aria-label="Accelio in numbers" className="border-b border-border/70 bg-slate-950 text-white">
      <div className="container grid grid-cols-2 gap-x-4 gap-y-5 py-7 sm:grid-cols-3 lg:grid-cols-5">
        {FACTS.map((f, i) => (
          <div key={f.big} className={i === FACTS.length - 1 ? "col-span-2 sm:col-span-1" : undefined}>
            <p className="text-2xl font-semibold tracking-tight text-amber-200 sm:text-3xl">{f.big}</p>
            <p className="mt-0.5 text-sm leading-5 text-slate-300">{f.small}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------- What it does (3) ------------------------ */

const PILLARS = [
  {
    icon: Receipt,
    step: "1",
    title: "Bill",
    hi: "बिल बनाइए",
    text: "Staff bill on any phone: type the number, tap the usual services, save. Every bill remembers who came, what they had and what they paid. Free.",
    tone: "bg-brand-50 text-brand-700",
  },
  {
    icon: BellRing,
    step: "2",
    title: "Remind",
    hi: "याद दिलाइए",
    text: "Accelio learns how often each customer comes for each service. When someone is due, they get a friendly WhatsApp, and you approve it with one tap.",
    tone: "bg-amber-50 text-amber-700",
  },
  {
    icon: IndianRupee,
    step: "3",
    title: "See the money",
    hi: "पैसा वापस देखिए",
    text: "A few due customers are not reminded, on purpose. Comparing the two groups shows the ₹ your reminders really brought back, not a guess.",
    tone: "bg-success-50 text-success-600",
  },
];

export function PillarsSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-20">
      <div className="container">
        <SectionHeading
          eyebrow="What Accelio does"
          heading="Bill. Remind. See the money."
          subheading="Your staff only do step 1, at the counter, like they do today. Accelio does the rest on WhatsApp."
        />
        <ol className="relative mt-12 grid gap-5 lg:grid-cols-3">
          {PILLARS.map((p) => (
            <li key={p.title} className="relative rounded-2xl border border-border bg-white p-6 shadow-card">
              <div className="flex items-center gap-3">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${p.tone}`}>
                  <p.icon className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Step {p.step}</p>
                  <p className="text-xl font-semibold">
                    {p.title} <span className="text-sm font-normal text-muted-foreground">· {p.hi}</span>
                  </p>
                </div>
              </div>
              <p className="mt-4 text-muted-foreground">{p.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-center">
          <Link prefetch={false} href="#film" className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-700 hover:underline">
            <PlayCircle className="h-5 w-5" /> Watch it in 35 seconds
          </Link>
        </p>
      </div>
    </section>
  );
}

/* ---------------------- Paper register vs Accelio ------------------ */

const ROWS: { q: string; paper: string; accelio: string }[] = [
  { q: "Who should come in today?", paper: "Nobody knows", accelio: "A list on your WhatsApp every morning" },
  { q: "A regular stops coming", paper: "Noticed months later, if ever", accelio: "Spotted early and reminded" },
  { q: "The customer's bill", paper: "Handwritten, or none", accelio: "On WhatsApp, with their stamps and cashback" },
  { q: "Cash vs UPI at closing", paper: "Count and guess", accelio: "Day report in one tap" },
  { q: "Did the offer work?", paper: "No idea", accelio: "₹ brought back, compared fairly" },
  { q: "Internet goes down", paper: "Paper still works", accelio: "Accelio keeps billing too" },
];

export function CompareSection() {
  return (
    <section className="border-y border-border/70 bg-amber-50/40 py-16 sm:py-20">
      <div className="container max-w-4xl">
        <SectionHeading
          eyebrow="Why switch"
          heading="Your register keeps names. Accelio keeps customers."
          subheading="Same counter, same staff. The difference shows up in who comes back."
        />
        {/* Phones: one card per question. Bigger screens: a table. */}
        <div className="mt-10 hidden overflow-hidden rounded-2xl border border-border bg-white shadow-card sm:block">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-sm">
                <th className="px-5 py-3 font-medium text-muted-foreground" />
                <th className="px-5 py-3 font-semibold">Paper register</th>
                <th className="px-5 py-3 font-semibold text-brand-700">Accelio</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.q} className="border-b border-border last:border-0">
                  <td className="px-5 py-3.5 font-medium">{r.q}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">
                    <span className="inline-flex items-start gap-2">
                      <X className="mt-0.5 h-4 w-4 shrink-0 text-danger-500" /> {r.paper}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" strokeWidth={3} /> {r.accelio}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-8 space-y-3 sm:hidden">
          {ROWS.map((r) => (
            <li key={r.q} className="rounded-2xl border border-border bg-white p-4 shadow-soft">
              <p className="font-semibold">{r.q}</p>
              <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                <X className="mt-0.5 h-4 w-4 shrink-0 text-danger-500" /> Register: {r.paper}
              </p>
              <p className="mt-1 flex items-start gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-600" strokeWidth={3} /> Accelio: {r.accelio}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
