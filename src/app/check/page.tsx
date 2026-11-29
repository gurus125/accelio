import type { Metadata } from "next";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { LosingCheck } from "@/components/proof/losing-check";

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
        <p className="mt-2 text-sm text-muted-foreground">
          Free for salons and parlours. Upload your customer list — Excel or CSV with a last-visit date — and see the ₹ walking away
          every month. Your file never leaves your device. / अपनी ग्राहक सूची डालें और देखें हर महीने कितना नुकसान हो रहा है।
        </p>
        <div className="mt-8">
          <LosingCheck />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
