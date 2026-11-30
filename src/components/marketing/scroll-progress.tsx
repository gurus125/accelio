"use client";

import * as React from "react";

/**
 * A slim gradient bar pinned under the sticky navbar that fills with
 * scroll depth — a common "premium site" cue that also doubles as a
 * subtle reading-progress indicator on a fairly long single-page layout.
 * Reads scroll position only; no state kept anywhere, nothing sent
 * anywhere.
 */
export function ScrollProgress() {
  // Updates the bar directly (no React re-render on every scroll event), once per frame.
  const barRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-30 h-0.5 bg-transparent">
      <div ref={barRef} className="h-full origin-left bg-gradient-to-r from-brand-400 via-brand-500 to-brand-600" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}
