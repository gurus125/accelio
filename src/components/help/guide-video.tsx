"use client";

import * as React from "react";
import { Play } from "lucide-react";
import { HELP_LANGUAGES, HELP_LANGUAGE_LABELS, captionSrc, guideSeconds, posterSrc, videoSrc, type Guide, type HelpLanguage } from "@/lib/help/guides";

/**
 * A how-to video that's easy on mobile data: only the small poster loads
 * until someone taps play (nothing autoplays). Captions in English, Hindi
 * and Bengali; the viewer can switch with the video's CC button.
 */
export function GuideVideo({ guide, language = "en", autoPlay = false }: { guide: Guide; language?: HelpLanguage; autoPlay?: boolean }) {
  const [playing, setPlaying] = React.useState(autoPlay);
  return (
    <div className="relative mx-auto aspect-[390/800] w-full max-w-[260px] overflow-hidden rounded-[1.6rem] border-4 border-slate-900 bg-slate-100 shadow-lg">
      {playing ? (
        <video className="h-full w-full object-cover" controls autoPlay playsInline preload="none" poster={posterSrc(guide.id)} aria-label={guide.title[language]}>
          <source src={videoSrc(guide.id)} type="video/mp4" />
          {HELP_LANGUAGES.map((l) => (
            <track key={l} kind="captions" srcLang={l} label={HELP_LANGUAGE_LABELS[l]} src={captionSrc(guide.id, l)} default={l === language} />
          ))}
        </video>
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group relative h-full w-full" aria-label={`Play: ${guide.title[language]} (${guideSeconds(guide)} seconds)`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterSrc(guide.id)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/25">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 shadow-lg transition-transform group-hover:scale-105">
              <Play className="ml-1 h-7 w-7 fill-brand-600 text-brand-600" />
            </span>
            <span className="rounded-full bg-slate-900/80 px-3 py-1 text-xs font-semibold text-white">{guideSeconds(guide)} sec · tap to play</span>
          </span>
        </button>
      )}
    </div>
  );
}
