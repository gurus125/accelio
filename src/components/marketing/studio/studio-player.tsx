"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { loopTime } from "@/lib/marketing/timeline";
import { SCREEN_H, SCREEN_W } from "./primitives";
import { SCENES, type SceneId } from "./scenes";

declare global {
  interface Window {
    __studio?: { length: number; posterAt: number; setTime: (t: number) => void };
  }
}

/**
 * Plays one demo scene at phone-screen size. Normally loops in real time;
 * `?t=1234` freezes it at that moment. The recording script drives it
 * frame by frame through `window.__studio.setTime`.
 */
export function StudioPlayer({ scene, frozenAt }: { scene: SceneId; frozenAt: number | null }) {
  const { Component, length, posterAt } = SCENES[scene];
  const [t, setT] = React.useState(frozenAt ?? 0);
  const [driven, setDriven] = React.useState(frozenAt !== null);

  React.useEffect(() => {
    window.__studio = {
      length,
      posterAt,
      setTime: (next: number) => {
        flushSync(() => {
          setDriven(true);
          setT(next);
        });
      },
    };
    return () => {
      delete window.__studio;
    };
  }, [length, posterAt]);

  React.useEffect(() => {
    if (driven) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setT(loopTime(now - start, length));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [driven, length]);

  return (
    <div id="studio-screen" className="relative overflow-hidden bg-white" style={{ width: SCREEN_W, height: SCREEN_H }}>
      <Component t={t} />
    </div>
  );
}
