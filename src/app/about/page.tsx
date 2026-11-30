import Link from "next/link";
import { ArrowRight, HeartHandshake, IndianRupee, MapPin, ShieldCheck } from "lucide-react";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { buttonVariants } from "@/components/ui/button";
import { SITE } from "@/lib/site-config";

export const metadata = {
  title: "About — Accelio",
  description: "Accelio is a free billing counter for salons and beauty parlours that brings customers back on WhatsApp. Made in Kolkata.",
};

const BELIEFS = [
  {
    icon: HeartHandshake,
    title: "Regulars are the business",
    text: "A neighbourhood salon lives on people who come back every few weeks. When one quietly stops coming, nobody notices until the month's sales are down.",
  },
  {
    icon: IndianRupee,
    title: "Show the money, honestly",
    text: "Every month a share of due customers is deliberately not reminded, so the ₹ Accelio shows is measured, not guessed. And it's always labelled as an estimate.",
  },
  {
    icon: ShieldCheck,
    title: "Consent first",
    text: "Only customers who said yes get reminders, anyone can reply STOP, and each salon's customer list stays its own.",
  },
];

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteNavbar />
      <main className="flex-1">
        <section className="border-b border-border/70 bg-gradient-to-b from-amber-50/70 to-white">
          <div className="container max-w-3xl py-14 sm:py-20">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3 py-1 text-xs font-semibold text-amber-800">
              <MapPin className="h-3.5 w-3.5" /> Made in {SITE.city}
            </span>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Built for the salon down your street.</h1>
            <p className="mt-5 text-lg text-muted-foreground">
              Accelio is a free billing counter for men&apos;s salons, unisex salons and beauty parlours. Staff bill on any
              phone in seconds. Accelio remembers every customer, reminds them on WhatsApp when they&apos;re due, and shows
              the owner the money that came back.
            </p>
            <p className="mt-4 text-lg text-muted-foreground">
              We started in {SITE.city} because that&apos;s where the paper registers are: shops with 2–6 staff, a few
              hundred regulars, and no time for complicated software.
            </p>
          </div>
        </section>

        <section className="container max-w-4xl py-14">
          <div className="grid gap-5 sm:grid-cols-3">
            {BELIEFS.map((b) => (
              <div key={b.title} className="rounded-2xl border border-border p-5 shadow-card">
                <b.icon className="h-6 w-6 text-brand-600" />
                <p className="mt-3 font-semibold">{b.title}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">{b.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="container max-w-3xl pb-16">
          <div className="rounded-3xl bg-slate-950 px-6 py-10 text-center text-white sm:px-10">
            <h2 className="text-2xl font-semibold">Want to see it in your salon?</h2>
            <p className="mt-2 text-slate-300">Start free, or check what your customer list is losing in 2 minutes.</p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link prefetch={false} href="/signup" className={buttonVariants({ size: "lg", className: "min-h-12" })}>
                Start billing free <ArrowRight className="h-4 w-4" />
              </Link>
              <Link prefetch={false} href="/contact" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/30 px-6 text-sm font-semibold text-white hover:bg-white/10">
                Talk to us
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
