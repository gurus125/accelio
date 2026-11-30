import type { Metadata } from "next";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Reveal } from "@/components/marketing/reveal";
import { ScrollProgress } from "@/components/marketing/scroll-progress";
import { Hero } from "@/components/marketing/home/hero";
import { LosingSection } from "@/components/marketing/home/losing-section";
import { HowItWorksFilm } from "@/components/marketing/home/how-it-works-film";
import { RegisterSection, ShopsSection, StepsSection, VideoTourSection } from "@/components/marketing/home/story-sections";
import { FaqSection, FeaturesSection, FinalCta, PricingSection, ProofSection } from "@/components/marketing/home/value-sections";

const TITLE = "Accelio: free billing counter for salons and parlours that brings customers back";
const DESCRIPTION =
  "Bill a regular in about 10 seconds on any phone. Accelio sends the bill on WhatsApp, reminds each customer when they're due, and shows you the money it brought back. Made in Kolkata.";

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
        <Hero />
        <LosingSection />
        <Reveal><ShopsSection /></Reveal>
        <Reveal><RegisterSection /></Reveal>
        <Reveal><StepsSection /></Reveal>
        <HowItWorksFilm />
        <VideoTourSection />
        <Reveal><FeaturesSection /></Reveal>
        <Reveal><ProofSection /></Reveal>
        <Reveal><PricingSection /></Reveal>
        <FaqSection />
        <Reveal><FinalCta /></Reveal>
      </main>
      <SiteFooter />
    </div>
  );
}
