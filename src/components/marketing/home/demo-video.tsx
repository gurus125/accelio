"use client";

import * as React from "react";
import { Play } from "lucide-react";

/**
 * A looping, muted demo video recorded from the /studio scenes
 * (public/marketing/videos). It only downloads and plays while on screen,
 * and doesn't autoplay for people who prefer reduced motion (they get the
 * poster and a play button). `eager` is for the hero video.
 */
export function DemoVideo({ scene, label, eager = false }: { scene: string; label: string; eager?: boolean }) {
  const ref = React.useRef<HTMLVideoElement>(null);
  const [showPlay, setShowPlay] = React.useState(false);

  React.useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduced) {
      setShowPlay(true);
      return;
    }
    const tryPlay = () => {
      video.play().catch(() => setShowPlay(true));
    };
    if (typeof IntersectionObserver === "undefined") {
      tryPlay();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) tryPlay();
        else video.pause();
      },
      { threshold: 0.25 }
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="relative h-full w-full">
      <video
        ref={ref}
        className="h-full w-full object-cover"
        poster={`/marketing/posters/${scene}.jpg`}
        muted
        loop
        playsInline
        preload={eager ? "metadata" : "none"}
        aria-label={label}
        onPlay={() => setShowPlay(false)}
      >
        <source src={`/marketing/videos/${scene}.mp4`} type="video/mp4" />
      </video>
      {showPlay && (
        <button
          type="button"
          onClick={() => ref.current?.play().catch(() => undefined)}
          className="absolute inset-0 flex items-center justify-center bg-slate-900/10"
          aria-label={`Play: ${label}`}
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 shadow-lg">
            <Play className="ml-1 h-7 w-7 text-brand-600" />
          </span>
        </button>
      )}
    </div>
  );
}
