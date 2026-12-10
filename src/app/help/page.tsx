import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Printer } from "lucide-react";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { GuideVideo } from "@/components/help/guide-video";
import { GUIDES, HELP_LANGUAGES, HELP_LANGUAGE_LABELS, guideSeconds, type HelpLanguage } from "@/lib/help/guides";
import { FAQ } from "@/lib/help/faq";
import { supportWhatsAppLink } from "@/lib/help/support";

export const metadata: Metadata = {
  title: "Help and how-to videos — Accelio",
  description: "Short how-to videos and answers for Accelio, in English, Hindi and Bengali.",
};

const HEAD: Record<HelpLanguage, { title: string; sub: string; videos: string; faq: string; stuck: string; card: string }> = {
  en: { title: "Help", sub: "Short videos (30–40 seconds) and quick answers.", videos: "How-to videos", faq: "Questions", stuck: "Stuck? WhatsApp us", card: "Print the counter card" },
  hi: { title: "मदद", sub: "छोटे वीडियो (30–40 सेकंड) और जल्दी जवाब।", videos: "कैसे करें: वीडियो", faq: "सवाल-जवाब", stuck: "अटके? WhatsApp करें", card: "काउंटर कार्ड प्रिंट करें" },
  bn: { title: "সাহায্য", sub: "ছোট ভিডিও (৩০–৪০ সেকেন্ড) আর দ্রুত উত্তর।", videos: "কীভাবে করবেন: ভিডিও", faq: "প্রশ্ন-উত্তর", stuck: "আটকে গেছেন? WhatsApp করুন", card: "কাউন্টার কার্ড প্রিন্ট করুন" },
};

/** /help: every how-to video with written steps, and short Q&A, in English, हिन्दी and বাংলা. */
export default async function HelpPage(props: { searchParams: Promise<{ lang?: string }> }) {
  const searchParams = await props.searchParams;
  const lang = (HELP_LANGUAGES.find((l) => l === searchParams.lang) ?? "en") as HelpLanguage;
  const h = HEAD[lang];
  const whatsapp = supportWhatsAppLink("Hi Accelio, I need help with: ");
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <SiteNavbar />
      <main className="container flex-1 py-8 sm:py-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{h.title}</h1>
            <p className="mt-1 text-muted-foreground">{h.sub}</p>
          </div>
          <nav className="flex gap-2" aria-label="Language">
            {HELP_LANGUAGES.map((l) => (
              <Link prefetch={false}
                key={l}
                href={l === "en" ? "/help" : `/help?lang=${l}`}
                aria-current={l === lang ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${l === lang ? "border-brand-600 bg-brand-600 text-white" : "border-border bg-white"}`}
              >
                {HELP_LANGUAGE_LABELS[l]}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 font-semibold text-white">
              <MessageCircle className="h-5 w-5" /> {h.stuck}
            </a>
          )}
          <Link prefetch={false} href="/help/counter-card" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-white px-5 font-semibold">
            <Printer className="h-5 w-5" /> {h.card}
          </Link>
        </div>

        <h2 className="mt-10 text-xl font-semibold">{h.videos}</h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDES.map((g) => (
            <article key={g.id} id={g.id} className="scroll-mt-20 rounded-2xl border border-border bg-white p-4">
              <GuideVideo guide={g} language={lang} />
              <h3 className="mt-4 font-semibold">
                {g.title[lang]} <span className="text-sm font-normal text-muted-foreground">· {guideSeconds(g)}s</span>
              </h3>
              <p className="mt-0.5 text-sm text-muted-foreground">{g.summary[lang]}</p>
              <details className="mt-2 text-sm">
                <summary className="flex min-h-10 cursor-pointer items-center font-medium text-brand-700">Steps</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  {g.steps.map((s, i) => (
                    <li key={i}>{s.caption[lang]}</li>
                  ))}
                </ol>
              </details>
            </article>
          ))}
        </div>

        <h2 className="mt-12 text-xl font-semibold">{h.faq}</h2>
        <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-white">
          {FAQ.map((f) => (
            <details key={f.q.en} className="group p-4">
              <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-3 font-medium">{f.q[lang]}</summary>
              <p className="mt-2 text-sm text-muted-foreground">{f.a[lang]}</p>
            </details>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
