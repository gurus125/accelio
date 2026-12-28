import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, BellRing, Brain, Receipt } from "lucide-react";
import { Band, CtaBand, FaqList, PageHero, PageLink, PageShell, delay } from "@/components/marketing/blocks";
import { DemoButton } from "@/components/marketing/demo-button";
import { ALL_FAQS, FAQ_GROUPS, faqJsonLd } from "@/lib/marketing/faqs";

export const metadata: Metadata = {
  title: "Questions salon owners ask about Accelio",
  description:
    "Is billing really free? What if the internet stops? Will my customers be spammed? How do you know a reminder worked? Straight answers about the billing counter, WhatsApp reminders, proof, plans and privacy.",
  alternates: { canonical: "/faq" },
  openGraph: { title: "Questions and answers | Accelio", description: "Straight answers about billing, WhatsApp, proof, plans and privacy." },
};

export default function FaqPage() {
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(ALL_FAQS) }} />
      <PageHero
        eyebrow="Questions"
        title="Straight answers"
        accent={`to ${ALL_FAQS.length} questions.`}
        sub="What owners ask before they start, answered by what the product does today. If your question is not here, ask us on WhatsApp."
        hi="शुरू करने से पहले जो सवाल मालिक पूछते हैं, उनके सीधे जवाब।"
      />

      <section className="border-b border-border/70 bg-white py-5">
        <nav className="container flex flex-wrap justify-center gap-2" aria-label="Question groups">
          {FAQ_GROUPS.map((g) => (
            <Link key={g.id} prefetch={false} href={`#${g.id}`} className="inline-flex min-h-11 items-center rounded-full border border-border bg-white px-4 text-sm font-medium text-muted-foreground transition-colors hover:border-brand-300 hover:text-foreground">
              {g.title} <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{g.items.length}</span>
            </Link>
          ))}
        </nav>
      </section>

      {FAQ_GROUPS.map((g, i) => (
        <Band
          key={g.id}
          id={g.id}
          tone={i % 2 === 0 ? "white" : "tint"}
          title={
            <>
              {g.title}{" "}
              <span className="text-xl font-normal text-muted-foreground" lang="hi">
                · {g.hi}
              </span>
            </>
          }
          narrow
        >
          <FaqList items={g.items} />
        </Band>
      ))}

      <Band eyebrow="Still not sure?" title="Ask us, or read on">
        <div className="mv-up mb-8 flex justify-center" style={delay(0)}>
          <DemoButton label="Ask on WhatsApp" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PageLink href="/how-it-works" icon={Receipt} title="How it works" text="The whole loop, step by step." index={0} />
          <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="WhatsApp reminders" text="Who gets a message, and the limits." index={1} />
          <PageLink href="/features/proof-of-money" icon={BarChart3} title="Proof of money" text="How the ₹ are measured." index={2} />
          <PageLink href="/intelligence" icon={Brain} title="Accelio's mind" text="Live examples of what it works out." index={3} />
        </div>
      </Band>

      <CtaBand />
    </PageShell>
  );
}
