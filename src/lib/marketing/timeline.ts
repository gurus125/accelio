/**
 * Tiny helpers for the homepage demo scenes (src/components/marketing/studio).
 * Every scene is a pure function of the time `t` in milliseconds, so the
 * same scene can be played live in a browser or rendered frame by frame
 * into a video (scripts/record-marketing-media.ts) with identical results.
 */

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

/** 0 before `start`, 1 after `start + duration`, linear in between. */
export function progress(t: number, start: number, duration: number): number {
  if (duration <= 0) return t >= start ? 1 : 0;
  return clamp((t - start) / duration);
}

/** Smooth ease-out (cubic). */
export function easeOut(p: number): number {
  const x = clamp(p);
  return 1 - Math.pow(1 - x, 3);
}

/** Eased 0..1 appearance starting at `start`. */
export function appear(t: number, start: number, duration = 350): number {
  return easeOut(progress(t, start, duration));
}

/** How many characters of `text` are typed at time t, one per `perChar` ms. */
export function typed(text: string, t: number, start: number, perChar: number): string {
  if (t < start) return "";
  const count = Math.floor((t - start) / perChar) + 1;
  return text.slice(0, Math.max(0, Math.min(text.length, count)));
}

/**
 * Loops a scene: maps an ever-growing clock onto 0..length, so a scene
 * that lasts `length` ms plays again from the start.
 */
export function loopTime(clockMs: number, length: number): number {
  if (length <= 0) return 0;
  const t = clockMs % length;
  return t < 0 ? t + length : t;
}

/** Seconds shown on the demo stopwatch: counts from `start`, frozen at `stop`. */
export function stopwatch(t: number, start: number, stop: number): string {
  const ms = Math.max(0, Math.min(t, stop) - start);
  return (ms / 1000).toFixed(1);
}
