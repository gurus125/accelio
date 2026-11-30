import Link from "next/link";
import { GuideVideo } from "@/components/help/guide-video";
import { getGuide, guideSeconds, type Guide } from "@/lib/help/guides";

/** Homepage: the whole loop in one short film, captions in English/Hindi/Bengali (works on mute). */
export function HowItWorksFilm() {
  const guide = getGuide("how-it-works") as Guide;
  return (
    <section id="film" className="scroll-mt-20 border-b border-border/70 bg-amber-50/40 py-14 sm:py-20">
      <div className="container grid items-center gap-10 md:grid-cols-[1fr_auto]">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight">How Accelio works, in {guideSeconds(guide)} seconds</h2>
          <ol className="mt-5 space-y-3 text-muted-foreground">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">{i + 1}</span>
                <span className="pt-0.5">{s.caption.en}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm">
            Captions in English, हिन्दी and বাংলা (tap CC). More short videos in{" "}
            <Link prefetch={false} href="/help" className="font-medium text-brand-700 underline">
              Help
            </Link>
            .
          </p>
        </div>
        <div className="w-[240px] justify-self-center">
          <GuideVideo guide={guide} />
        </div>
      </div>
    </section>
  );
}
