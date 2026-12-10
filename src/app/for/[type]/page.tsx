import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, X } from "lucide-react";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SalonPhoto } from "@/components/marketing/home/salon-photo";
import { DemoButton } from "@/components/marketing/demo-button";
import { SEGMENTS, getSegment, segmentRhythm } from "@/lib/marketing/segments";
import { buttonVariants } from "@/components/ui/button";

export function generateStaticParams() {
  return SEGMENTS.map((s) => ({ type: s.slug }));
}

export async function generateMetadata(props: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const params = await props.params;
  const s = getSegment(params.type);
  if (!s) return {};
  return { title: s.title, description: s.description, openGraph: { title: s.title, description: s.description } };
}

/** One page per kind of shop: men's salons, unisex salons, beauty parlours. */
export default async function SegmentPage(props: { params: Promise<{ type: string }> }) {
  const params = await props.params;
  const s = getSegment(params.type);
  if (!s) notFound();
  const rhythm = segmentRhythm(s);
  const others = SEGMENTS.filter((o) => o.slug !== s.slug);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <SiteNavbar />
      <main className="flex-1">
        <section className="border-b border-border/70 bg-gradient-to-b from-amber-50/60 to-white">
          <div className="container grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">
                Accelio for {s.name} · {s.hi}
              </p>
              <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">The free billing counter that brings your regulars back.</h1>
              <p className="mt-4 text-lg text-muted-foreground">{s.heroLine}</p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link prefetch={false} href="/signup" className={buttonVariants({ size: "lg", className: "min-h-12" })}>
                  Start billing free <ArrowRight className="h-4 w-4" />
                </Link>
                <DemoButton />
              </div>
            </div>
            <div className="overflow-hidden rounded-3xl border border-border shadow-card">
              <SalonPhoto kind={s.photo} alt={s.name} priority />
            </div>
          </div>
        </section>

        <section className="container grid gap-10 py-14 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Sounds familiar?</h2>
            <ul className="mt-5 space-y-3">
              {s.pains.map((p) => (
                <li key={p} className="flex gap-3 text-muted-foreground">
                  <X className="mt-1 h-4 w-4 shrink-0 text-danger-500" /> {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-muted/30 p-5">
            <h2 className="text-lg font-semibold">How often your customers usually come back</h2>
            <p className="mt-1 text-sm text-muted-foreground">Starting points. Accelio then learns each customer&apos;s own rhythm from their bills.</p>
            <ul className="mt-4 divide-y divide-border">
              {rhythm.map((r) => (
                <li key={r.name} className="flex justify-between py-2 text-sm">
                  <span>{r.name}</span>
                  <span className="font-medium">every {r.days} days</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-y border-border/70 bg-brand-50/30 py-14">
          <div className="container">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Made for {s.name.toLowerCase()}</h2>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {s.highlights.map((h) => (
                <div key={h.title} className="rounded-2xl border border-border bg-white p-5 shadow-card">
                  <p className="flex items-center gap-2 font-semibold">
                    <Check className="h-4 w-4 text-success-600" strokeWidth={3} /> {h.title}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">{h.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-8">
              <Link prefetch={false} href="/#features" className="font-semibold text-brand-700 hover:underline">
                See everything Accelio does →
              </Link>
            </p>
          </div>
        </section>

        <section className="container max-w-3xl py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Questions</h2>
          <div className="mt-6 space-y-3">
            {s.faqs.map((f) => (
              <details key={f.q} className="group rounded-xl border border-border bg-white px-5 shadow-soft">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <p className="pb-4 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="container pb-16">
          <div className="rounded-3xl bg-gradient-to-br from-brand-600 to-slate-900 px-6 py-10 text-center text-white sm:px-12">
            <h2 className="text-2xl font-semibold sm:text-3xl">Try it at your counter today. Billing is free.</h2>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link prefetch={false} href="/signup" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-6 font-semibold text-brand-700">
                Start billing free <ArrowRight className="h-4 w-4" />
              </Link>
              <DemoButton variant="light" />
            </div>
            <p className="mt-6 text-sm text-brand-100">
              Also for{" "}
              {others.map((o, i) => (
                <span key={o.slug}>
                  {i > 0 && " and "}
                  <Link prefetch={false} href={`/for/${o.slug}`} className="underline">
                    {o.name.toLowerCase()}
                  </Link>
                </span>
              ))}
              .
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
