import Link from "next/link";
import { ArrowRight, BellRing, Check, CheckCheck, ChevronDown, IndianRupee, LineChart, Receipt, RotateCcw } from "lucide-react";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { ScrollProgress } from "@/components/marketing/scroll-progress";
import { StickyCta } from "@/components/marketing/sticky-cta";
import { DemoButton } from "@/components/marketing/demo-button";
import { InView } from "@/components/marketing/motion/in-view";
import { CountUp } from "@/components/marketing/motion/count-up";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Claim } from "@/lib/marketing/claims";

/** Stagger helper: the nth item of a group animates a little later. */
export const delay = (i: number, step = 90): React.CSSProperties => ({ ["--d" as string]: `${i * step}ms` });

/* ------------------------------ Page shell ------------------------------ */

/** Navbar, the page, the sticky "Start free" bar on phones, footer. */
export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-white">
      <ScrollProgress />
      <SiteNavbar />
      <main className="flex-1">{children}</main>
      <StickyCta />
      <SiteFooter />
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  accent,
  sub,
  hi,
  aside,
  points,
  primary = { href: "/signup", label: "Start billing free" },
  secondary,
}: {
  eyebrow: string;
  title: string;
  /** The part of the headline in colour. */
  accent?: string;
  sub: string;
  hi?: string;
  aside?: React.ReactNode;
  points?: string[];
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="relative overflow-hidden border-b border-border/70 bg-gradient-to-b from-amber-50/70 via-white to-white">
      <div className="bg-dot-grid absolute inset-0 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)]" aria-hidden="true" />
      <div className="glow-blob -left-24 -top-24 h-72 w-72 bg-amber-300" aria-hidden="true" />
      <div className={cn("container relative grid gap-10 py-12 sm:py-16 lg:py-20", aside ? "lg:grid-cols-[1.1fr_0.9fr] lg:items-center" : "")}>
        <div className={cn("animate-fade-in-up", aside ? "" : "mx-auto max-w-3xl text-center")}>
          <span className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-700">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {eyebrow}
          </span>
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.2rem]">
            {title}
            {accent && (
              <>
                {" "}
                <span className="bg-gradient-to-r from-brand-600 via-brand-500 to-rose-500 bg-clip-text text-transparent">{accent}</span>
              </>
            )}
          </h1>
          <p className={cn("mt-5 text-lg text-muted-foreground", aside ? "max-w-xl" : "mx-auto max-w-2xl")}>{sub}</p>
          {hi && (
            <p className={cn("mt-2 text-base text-muted-foreground", aside ? "max-w-xl" : "mx-auto max-w-2xl")} lang="hi">
              {hi}
            </p>
          )}
          <div className={cn("mt-8 flex flex-col gap-3 sm:flex-row sm:items-center", aside ? "" : "sm:justify-center")}>
            <Link prefetch={false} href={primary.href} className={buttonVariants({ size: "lg", className: "btn-shine min-h-12 shadow-lg shadow-brand-500/25" })}>
              {primary.label}
              <ArrowRight className="h-4 w-4" />
            </Link>
            {secondary ? (
              <Link prefetch={false} href={secondary.href} className={buttonVariants({ size: "lg", variant: "outline", className: "min-h-12" })}>
                {secondary.label}
              </Link>
            ) : (
              <DemoButton />
            )}
          </div>
          {points && (
            <ul className={cn("mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground", aside ? "" : "justify-center")}>
              {points.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-50">
                    <Check className="h-3.5 w-3.5 text-success-600" strokeWidth={3} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          )}
        </div>
        {aside && (
          <InView className="relative mx-auto w-full max-w-md">
            <div className="mv-up" style={delay(1, 120)}>
              {aside}
            </div>
          </InView>
        )}
      </div>
    </section>
  );
}

/** A titled band of a page. Everything inside animates when it scrolls into view. */
export function Band({
  id,
  eyebrow,
  title,
  sub,
  children,
  tone = "white",
  narrow = false,
}: {
  id?: string;
  eyebrow?: string;
  title?: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  tone?: "white" | "tint" | "amber" | "dark";
  narrow?: boolean;
}) {
  const tones = {
    white: "",
    tint: "border-y border-border/70 bg-muted/30",
    amber: "border-y border-border/70 bg-amber-50/40",
    dark: "bg-slate-950 text-white",
  } as const;
  return (
    <InView as="section" id={id} className={cn("scroll-mt-20 py-14 sm:py-20", tones[tone])}>
      <div className={cn("container", narrow ? "max-w-4xl" : "")}>
        {(title || eyebrow) && (
          <div className="mv-up mx-auto max-w-2xl text-center">
            {eyebrow && (
              <span
                className={cn(
                  "mb-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide",
                  tone === "dark" ? "border-white/20 bg-white/10 text-amber-200" : "border-brand-200 bg-brand-50 text-brand-700"
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", tone === "dark" ? "bg-amber-300" : "bg-brand-500")} />
                {eyebrow}
              </span>
            )}
            {title && <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>}
            {sub && <p className={cn("mt-3 text-lg", tone === "dark" ? "text-slate-300" : "text-muted-foreground")}>{sub}</p>}
          </div>
        )}
        <div className={title || eyebrow ? "mt-10 sm:mt-12" : ""}>{children}</div>
      </div>
    </InView>
  );
}

/* --------------------------------- Claims -------------------------------- */

/** One claim: the big line, the sentence, and how Accelio can say it. */
export function ClaimCard({ claim, index = 0, dark = false }: { claim: Claim; index?: number; dark?: boolean }) {
  return (
    <div className={cn("mv-up flex h-full flex-col rounded-2xl border p-5", dark ? "border-white/10 bg-white/5" : "border-border bg-white shadow-card")} style={delay(index)}>
      <p className={cn("text-2xl font-semibold tracking-tight sm:text-[1.7rem]", dark ? "text-amber-200" : "text-brand-700")}>
        {claim.count ? <CountUp to={claim.count.to} prefix={claim.count.prefix ?? ""} suffix={claim.count.suffix ?? ""} /> : claim.big}
      </p>
      <p className={cn("mt-2 font-medium", dark ? "text-white" : "")}>{claim.text}</p>
      {claim.hi && (
        <p className={cn("mt-1 text-sm", dark ? "text-slate-300" : "text-muted-foreground")} lang="hi">
          {claim.hi}
        </p>
      )}
      <details className={cn("group mt-auto pt-3 text-sm", dark ? "text-slate-300" : "text-muted-foreground")}>
        <summary className={cn("flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold", dark ? "text-amber-200" : "text-brand-700")}>
          How we can say this
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        </summary>
        <p className="pb-1">{claim.basis}</p>
      </details>
    </div>
  );
}

export function ClaimGrid({ claims, dark = false, columns = 3 }: { claims: Claim[]; dark?: boolean; columns?: 2 | 3 }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2", columns === 3 ? "lg:grid-cols-3" : "")}>
      {claims.map((c, i) => (
        <ClaimCard key={c.id} claim={c} index={i % 6} dark={dark} />
      ))}
    </div>
  );
}

/** A slow row of the short claims. The list is repeated once so the loop has no seam. */
export function ClaimMarquee({ claims }: { claims: Claim[] }) {
  const chips = claims.map((c) => c.big);
  return (
    <div className="marquee border-y border-border/70 bg-slate-950 py-4" aria-label="Accelio in short">
      <div className="marquee-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 gap-3" aria-hidden={copy === 1 ? "true" : undefined}>
            {chips.map((chip) => (
              <span key={chip} className="whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-medium text-amber-100">
                {chip}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------- The loop -------------------------------- */

export const LOOP_STEPS = [
  { icon: Receipt, title: "Bill", hi: "बिल", text: "Staff bill on any phone. The visit is saved.", tone: "bg-brand-50 text-brand-700" },
  { icon: LineChart, title: "Learn", hi: "सीखना", text: "Accelio learns each customer's gap, per service.", tone: "bg-sky-50 text-sky-700" },
  { icon: BellRing, title: "Remind", hi: "याद दिलाना", text: "When they are due, a WhatsApp reminder goes out.", tone: "bg-amber-50 text-amber-700" },
  { icon: RotateCcw, title: "Return", hi: "वापसी", text: "They come back and are billed again.", tone: "bg-rose-50 text-rose-600" },
  { icon: IndianRupee, title: "Proof", hi: "सबूत", text: "You see the ₹ reminders really brought back.", tone: "bg-success-50 text-success-600" },
] as const;

/**
 * The whole product as a loop. Each step lifts and lights up in turn
 * (CSS only), so the eye follows a bill all the way round to the money.
 */
export function LoopDiagram({ compact = false }: { compact?: boolean }) {
  return (
    <ol className={cn("relative grid gap-3", compact ? "grid-cols-1" : "sm:grid-cols-5")} aria-label="How Accelio works: bill, learn, remind, return, proof">
      {LOOP_STEPS.map((s, i) => (
        <li key={s.title} className="loop-step relative rounded-2xl border border-border bg-white p-4 shadow-card" style={{ ["--i" as string]: i }}>
          <div className="flex items-center gap-3 sm:block">
            <span className={cn("relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", s.tone)}>
              <s.icon className="h-5 w-5" />
            </span>
            <div className="sm:mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Step {i + 1}</p>
              <p className="text-lg font-semibold leading-tight">
                {s.title}{" "}
                <span className="text-sm font-normal text-muted-foreground" lang="hi">
                  · {s.hi}
                </span>
              </p>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
          {i < LOOP_STEPS.length - 1 && !compact && (
            <ArrowRight className="absolute -right-[1.15rem] top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 rounded-full bg-white text-brand-400 sm:block" aria-hidden="true" />
          )}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------ Explained step --------------------------- */

/** A numbered step with its explanation on one side and a picture on the other. */
export function Step({
  n,
  title,
  hi,
  children,
  visual,
  flip = false,
  facts,
  as: Heading = "h3",
}: {
  n: number;
  title: string;
  hi?: string;
  children: React.ReactNode;
  visual: React.ReactNode;
  flip?: boolean;
  facts?: string[];
  /** "h2" where the steps come straight after the page's headline, so no heading level is skipped. */
  as?: "h2" | "h3";
}) {
  return (
    <div className="grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-2 lg:gap-14">
      <InView className={flip ? "lg:order-2" : ""}>
        <div className={flip ? "mv-right" : "mv-left"}>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-lg font-semibold text-white">{n}</span>
          <Heading className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</Heading>
          {hi && (
            <p className="mt-1 text-muted-foreground" lang="hi">
              {hi}
            </p>
          )}
          <div className="mt-4 space-y-3 text-muted-foreground">{children}</div>
        </div>
        {facts && (
          <ul className="mt-5 space-y-2 text-sm">
            {facts.map((f, i) => (
              <li key={f} className="mv-up flex items-start gap-2.5" style={delay(i + 2)}>
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-50">
                  <Check className="h-3.5 w-3.5 text-success-600" strokeWidth={3} />
                </span>
                {f}
              </li>
            ))}
          </ul>
        )}
      </InView>
      {/* The picture waits until it is on screen itself (on a phone it sits below the text). */}
      <InView className={flip ? "lg:order-1" : ""}>
        <div className="mv-pop">{visual}</div>
      </InView>
    </div>
  );
}

/* ------------------------------ WhatsApp chat ---------------------------- */

export interface ChatLine {
  /** "note" is not a message: it says what Accelio recorded at that point. */
  from: "salon" | "customer" | "note";
  text: string;
  buttons?: string[];
  time?: string;
  /** Shows the button as tapped. */
  picked?: string;
}

/** A WhatsApp-style chat. Messages appear one after another when it scrolls into view. */
export function ChatMock({ title, lines, className, lang }: { title: string; lines: ChatLine[]; className?: string; lang?: string }) {
  return (
    <InView className={cn("mx-auto w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-[#efe7dd] shadow-xl", className)}>
      <div className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">{title.charAt(0)}</span>
        <div>
          <p className="text-sm font-semibold leading-tight">{title}</p>
          <p className="text-[11px] text-white/70">WhatsApp Business</p>
        </div>
      </div>
      <div className="space-y-2.5 p-3" lang={lang}>
        {lines.map((line, i) =>
          line.from === "note" ? (
            <p key={i} className="mv-up mx-auto w-fit max-w-[92%] rounded-lg bg-[#fff5c4] px-3 py-1.5 text-center text-xs font-medium text-slate-700 shadow-sm" style={delay(i, 420)} lang="en">
              {line.text}
            </p>
          ) : (
          <div key={i} className={cn("mv-up flex", line.from === "customer" ? "justify-end" : "justify-start")} style={delay(i, 420)}>
            <div className="max-w-[86%]">
              <div className={cn("rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 shadow-sm", line.from === "customer" ? "rounded-tr-sm bg-[#d9fdd3]" : "rounded-tl-sm bg-white")}>
                {line.text}
                <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                  {line.time ?? ""}
                  {line.from === "salon" && <CheckCheck className="h-3 w-3 text-sky-500" />}
                </span>
              </div>
              {line.buttons && (
                <div className="mt-1 grid gap-1">
                  {line.buttons.map((b) => (
                    <span
                      key={b}
                      className={cn(
                        "rounded-xl bg-white px-3 py-2 text-center text-sm font-medium shadow-sm",
                        line.picked === b ? "text-white ring-2 ring-emerald-500 [background:#128c7e]" : "text-[#128c7e]"
                      )}
                    >
                      {b}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          )
        )}
      </div>
    </InView>
  );
}

/* ---------------------------------- FAQ ---------------------------------- */

export function FaqList({ items }: { items: { q: string; a: React.ReactNode }[] }) {
  return (
    <div className="space-y-3">
      {items.map((f, i) => (
        <details key={f.q} className="mv-up group rounded-2xl border border-border bg-white px-5 shadow-soft" style={delay(i % 6, 60)}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold">
            {f.q}
            <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="pb-4 text-muted-foreground">{f.a}</div>
        </details>
      ))}
    </div>
  );
}

/* ---------------------------------- Links -------------------------------- */

/** A card that leads to another page of the site. A slim row on phones, a card from tablets up. */
export function PageLink({ href, title, text, icon: Icon, index = 0 }: { href: string; title: string; text: string; icon: React.ComponentType<{ className?: string }>; index?: number }) {
  return (
    <Link
      prefetch={false}
      href={href}
      className="mv-up group flex h-full items-center gap-4 rounded-2xl border border-border bg-white p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg sm:flex-col sm:items-start sm:gap-0 sm:p-5"
      style={delay(index)}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 transition-transform duration-200 group-hover:scale-110">
        <Icon className="h-5 w-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col sm:mt-4">
        <span className="font-semibold sm:text-lg">{title}</span>
        <span className="mt-0.5 flex-1 text-sm text-muted-foreground sm:mt-1">{text}</span>
        <span className="mt-4 hidden min-h-11 items-center gap-1 text-sm font-semibold text-brand-700 sm:inline-flex">
          Read more <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-brand-500 sm:hidden" aria-hidden="true" />
    </Link>
  );
}

/** The closing band on every page. */
export function CtaBand({ title = "Your regulars are worth remembering.", sub = "Set up the counter today. Your first bill takes a minute." }: { title?: string; sub?: string }) {
  return (
    <section className="py-14 sm:py-20">
      <div className="container">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-slate-900 px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <div className="glow-blob -right-10 -top-10 h-56 w-56 bg-rose-400" aria-hidden="true" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
            <p className="mt-3 text-lg text-brand-100">{sub}</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                prefetch={false}
                href="/signup"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-6 text-base font-semibold text-brand-700 shadow-lg transition-colors hover:bg-brand-50"
              >
                Start billing free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <DemoButton variant="light" />
            </div>
            <p className="mt-4 text-sm text-brand-100">Free billing counter. No card. Works on the phone you already have.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
