import Link from "next/link";
import { ArrowRight, BellRing, Check, MapPin, Stamp } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DemoVideo } from "./demo-video";
import { PhoneFrame } from "./phone-frame";
import { DemoButton } from "@/components/marketing/demo-button";

const POINTS = ["Free billing, no card needed", "Any Android phone, even offline", "English, हिन्दी, বাংলা"];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border/70 bg-gradient-to-b from-amber-50/70 via-white to-white">
      <div className="bg-dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)]" aria-hidden="true" />
      <div className="glow-blob -left-24 -top-24 h-72 w-72 bg-amber-300" aria-hidden="true" />
      <div className="glow-blob -right-16 top-40 h-64 w-64 bg-brand-300" style={{ animationDelay: "-4s" }} aria-hidden="true" />

      <div className="container relative grid gap-12 py-12 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-20">
        <div className="animate-fade-in-up">
          <span className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white/80 px-3 py-1 text-xs font-semibold text-amber-800">
            <MapPin className="h-3.5 w-3.5" />
            Accelerate your business · made in Kolkata for salons & parlours
          </span>
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
            The free billing counter that{" "}
            <span className="bg-gradient-to-r from-brand-600 via-brand-500 to-rose-500 bg-clip-text text-transparent">
              brings your customers back.
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Bill a regular in a few seconds on any phone. Accelio sends the bill on WhatsApp, reminds each customer
            when they&apos;re due, and shows you the money it brought back.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link prefetch={false} href="/signup" className={buttonVariants({ size: "lg", className: "btn-shine min-h-12 shadow-lg shadow-brand-500/25" })}>
              Start billing free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <DemoButton />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Or first{" "}
            <Link prefetch={false} href="#losing" className="font-semibold text-brand-700 underline-offset-4 hover:underline">
              see how much you&apos;re losing
            </Link>
            .
          </p>
          <ul className="mt-7 grid gap-2 text-sm text-muted-foreground sm:grid-cols-3 sm:gap-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-2 leading-6">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-50">
                  <Check className="h-3.5 w-3.5 text-success-600" strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full max-w-[240px] animate-fade-in-up sm:max-w-[320px]" style={{ animationDelay: "120ms" }}>
          <PhoneFrame>
            <DemoVideo scene="bill" label="A repeat customer's bill made in about 10 seconds" eager />
          </PhoneFrame>

          <FloatingCard className="-left-44 top-[30%] hidden lg:flex" delay="0s">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d8fdd2]">
              <Check className="h-4 w-4 text-emerald-700" strokeWidth={3} />
            </span>
            <span>
              <span className="block text-xs font-semibold">WhatsApp bill sent</span>
              <span className="block text-xs text-muted-foreground">with a Yes / No for offers</span>
            </span>
          </FloatingCard>
          <FloatingCard className="-right-20 top-[52%] hidden lg:flex" delay="-1.2s">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100">
              <Stamp className="h-4 w-4 text-amber-700" />
            </span>
            <span>
              <span className="block text-xs font-semibold">5 of 6 stamps</span>
              <span className="block text-xs text-muted-foreground">next visit 20% off</span>
            </span>
          </FloatingCard>
          <FloatingCard className="-left-40 bottom-12 hidden lg:flex" delay="-2.1s">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100">
              <BellRing className="h-4 w-4 text-brand-700" />
            </span>
            <span>
              <span className="block text-xs font-semibold">11 customers due today</span>
              <span className="block text-xs text-muted-foreground">about ₹6,400</span>
            </span>
          </FloatingCard>
        </div>
      </div>
    </section>
  );
}

function FloatingCard({ className, delay, children }: { className: string; delay: string; children: React.ReactNode }) {
  return (
    <div
      className={`absolute z-20 animate-float items-center gap-2.5 rounded-2xl border border-border bg-white/95 px-3 py-2.5 shadow-xl backdrop-blur ${className}`}
      style={{ animationDelay: delay }}
      aria-hidden="true"
    >
      {children}
    </div>
  );
}
