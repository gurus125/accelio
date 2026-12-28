import { BarChart3, BellRing, Brain, HelpCircle, Receipt, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { Band, ClaimMarquee, PageLink } from "@/components/marketing/blocks";
import { CLAIMS } from "@/lib/marketing/claims";

/** Homepage: the short claims in a moving row. */
export function ClaimsRow() {
  return <ClaimMarquee claims={CLAIMS} />;
}

/** Homepage: where to read more. One card per page of the website. */
export function ExploreSection() {
  return (
    <Band id="explore" tone="tint" eyebrow="Read more" title="Every part of Accelio, explained" sub="Short pages, worked examples, and the reason behind every claim.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <PageLink href="/how-it-works" icon={RotateCcw} title="How it works" text="Bill, learn, remind, return, proof: the whole loop, step by step." index={0} />
        <PageLink href="/features/billing-counter" icon={Receipt} title="The billing counter" text="A regular's bill in seconds, offline billing, UPI QR, GST invoices." index={1} />
        <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="WhatsApp reminders" text="Each customer on their own day, in your salon's language, with limits built in." index={2} />
        <PageLink href="/features/proof-of-money" icon={BarChart3} title="Proof of money" text="What reminders earned, measured against customers kept aside." index={3} />
        <PageLink href="/intelligence" icon={Brain} title="Accelio's mind" text="Who is due, where customers are lost, next week's forecast. Live examples." index={4} />
        <PageLink href="/smart-offers" icon={Sparkles} title="Smart offers" text="Which offer, to whom, at the smallest discount that still works." index={5} />
        <PageLink href="/why-accelio" icon={ShieldCheck} title="Why Accelio" text="Every claim we make, each with how we can say it." index={6} />
        <PageLink href="/faq" icon={HelpCircle} title="Questions and answers" text="Straight answers about billing, WhatsApp, proof, plans and privacy." index={7} />
      </div>
    </Band>
  );
}
