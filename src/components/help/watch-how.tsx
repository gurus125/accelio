"use client";

import * as React from "react";
import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { getGuide, guideSeconds, type GuideId } from "@/lib/help/guides";
import { useScreenLanguage } from "@/components/i18n/screen-language";
import { GuideVideo } from "./guide-video";

/** "▶ Watch how (30s)": opens the screen's how-to video with written steps. */
export function WatchHow({ guide: id, className = "" }: { guide: GuideId; className?: string }) {
  const [open, setOpen] = React.useState(false);
  const screenLanguage = useScreenLanguage();
  const language = screenLanguage === "en" ? "en" : screenLanguage;
  const guide = getGuide(id);
  if (!guide) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 text-sm font-medium text-brand-700 hover:bg-brand-100 ${className}`}
      >
        <PlayCircle className="h-4 w-4" /> Watch how ({guideSeconds(guide)}s)
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={guide.title.en} description={guide.summary.en}>
        <div className="space-y-4">
          <GuideVideo guide={guide} language={language} autoPlay />
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            {guide.steps.map((s, i) => (
              <li key={i}>
                {s.caption.en}
                {language !== "en" && <span className="block text-muted-foreground">{s.caption[language]}</span>}
              </li>
            ))}
          </ol>
          <Link href="/help" className="inline-flex min-h-10 items-center text-sm font-medium text-brand-700 underline">
            All how-to videos
          </Link>
        </div>
      </Modal>
    </>
  );
}
