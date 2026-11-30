import { Quote } from "lucide-react";
import { SectionHeading } from "@/components/marketing/section-heading";
import { STORIES } from "@/lib/marketing/stories";

/** Real salon stories (src/lib/marketing/stories.ts). Shows nothing until there is one. */
export function StoriesSection() {
  if (STORIES.length === 0) return null;
  return (
    <section className="py-16 sm:py-20">
      <div className="container">
        <SectionHeading eyebrow="Salons using Accelio" heading="In their own words" />
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {STORIES.map((s) => (
            <figure key={s.salon} className="flex flex-col rounded-2xl border border-border bg-white p-6 shadow-card">
              <Quote className="h-6 w-6 text-brand-300" />
              <blockquote className="mt-3 flex-1 text-muted-foreground">&ldquo;{s.quote}&rdquo;</blockquote>
              <p className="mt-4 rounded-xl bg-success-50 px-3 py-2 text-sm font-semibold text-success-600">{s.result}</p>
              <figcaption className="mt-4 text-sm">
                <span className="font-semibold">{s.owner}</span>, {s.salon} · {s.kind}, {s.area}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
