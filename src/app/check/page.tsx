import type { Metadata } from "next";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { LosingCheck } from "@/components/proof/losing-check";
import { QuickCalculator } from "@/components/proof/quick-calculator";
import { ExampleStory } from "@/components/proof/example-story";

export const metadata: Metadata = {
  title: "How much are lapsed customers costing your salon? — Accelio",
  description: "Free check: upload your customer list and see how much money regulars who stopped coming back cost you every month.",
};

/** Milestone 6 — public, free "₹ you're losing" check (no sign-up). */
export default function CheckPage() {
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <SiteNavbar />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">How much are you losing to customers who stopped coming?</h1>
        <p className="mt-2 text-sm text-muted-foreground">Free for salons and parlours. Tap three answers: no signup, no file.</p>
        <div className="mt-6 rounded-2xl border border-border bg-white p-4 sm:p-6">
          <QuickCalculator />
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-white p-4 sm:p-6">
          <ExampleStory />
        </div>

        <h2 id="exact" className="mt-12 scroll-mt-20 text-xl font-semibold tracking-tight">Exact check from your customer list</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Have an Excel or CSV with a last-visit date? Upload it for your real number. Your file never leaves your device.
        </p>
        <div className="mt-6">
          <LosingCheck />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
