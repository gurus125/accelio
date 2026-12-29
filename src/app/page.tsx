import type { Metadata } from "next";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Reveal } from "@/components/marketing/reveal";
import { ScrollProgress } from "@/components/marketing/scroll-progress";
import { Hero } from "@/components/marketing/home/hero";
import { LosingSection } from "@/components/marketing/home/losing-section";
import { HowItWorksFilm } from "@/components/marketing/home/how-it-works-film";
import { ShopsSection } from "@/components/marketing/home/story-sections";
import { FaqSection, FinalCta, PricingSection, ProofSection } from "@/components/marketing/home/value-sections";
import { CompareSection, FactsBand, PillarsSection } from "@/components/marketing/home/overview-sections";
import { FeatureTabs } from "@/components/marketing/home/feature-tabs";
import { StickyCta } from "@/components/marketing/sticky-cta";
import { StoriesSection } from "@/components/marketing/home/stories-section";
import { ClaimsRow, ExploreSection } from "@/components/marketing/home/explore-section";

const TITLE = "Accelio: accelerate your business. The free billing counter for salons and parlours that brings customers back";
const DESCRIPTION =
  "Bill a regular in a few seconds on any phone. Accelio sends the bill on WhatsApp, reminds each customer when they're due, and shows you the money it brought back. Made in Kolkata.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    images: [{ url: "/marketing/posters/bill.jpg", width: 640, height: 1312, alt: "Accelio billing counter on a phone" }],
  },
};

/**
 * Public homepage for salons and beauty parlours. Sections live in
 * src/components/marketing/home. The phone videos are recorded from
 * /studio scenes (npm run record:marketing); shop photos go in
 * public/marketing/photos (see the README there).
 */
export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-white">
      <ScrollProgress />
      <SiteNavbar />
      <main>
        {/* 1. What it is, in one screen */}
        <Hero />
        <FactsBand />
        <ClaimsRow />
        {/* 2. How it works, in three steps, then each part in detail */}
        <Reveal><PillarsSection /></Reveal>
        <FeatureTabs />
        <HowItWorksFilm />
        {/* 3. Who it's for, and why it beats the register */}
        <Reveal><ShopsSection /></Reveal>
        <Reveal><CompareSection /></Reveal>
        {/* 4. Your number, the proof, the price */}
        <LosingSection />
        <Reveal><ProofSection /></Reveal>
        <StoriesSection />
        <Reveal><PricingSection /></Reveal>
        {/* 5. Every part explained on its own page */}
        <ExploreSection />
        <FaqSection />
        <Reveal><FinalCta /></Reveal>
      </main>
      <StickyCta />
      <SiteFooter />
    </div>
  );
}
