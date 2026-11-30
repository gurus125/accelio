import Link from "next/link";
import { QuickCalculator } from "@/components/proof/quick-calculator";
import { ExampleStory } from "@/components/proof/example-story";

/** Homepage: "How much are you losing?" in 30 seconds, then the example salon. */
export function LosingSection() {
  return (
    <section id="losing" className="scroll-mt-20 border-b border-border/70 bg-white py-14 sm:py-20">
      <div className="container grid gap-10 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-rose-600">30 seconds · no signup · no file</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight">How much is your salon losing?</h2>
          <p className="mt-2 text-muted-foreground">
            Regulars rarely say goodbye. They just stop coming. Tap three answers to see roughly what that costs you.
          </p>
          <div className="mt-6 rounded-2xl border border-border bg-white p-4 shadow-soft sm:p-6">
            <QuickCalculator compact />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Have your customer list in Excel?{" "}
            <Link prefetch={false} href="/check#exact" className="font-medium text-brand-700 underline">
              Get the exact number
            </Link>
            .
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-muted/30 p-4 sm:p-6">
          <ExampleStory />
        </div>
      </div>
    </section>
  );
}
