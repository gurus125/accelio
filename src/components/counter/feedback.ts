/**
 * "It worked" without reading: a short two-note chime and a buzz when a bill
 * is saved. Tiny (no sound file to download); silent if the phone doesn't
 * allow it or the staff turned sounds off.
 */

const MUTE_KEY = "accelio.counter.mute";

export function isMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function savedFeedback(): void {
  try {
    navigator.vibrate?.(80);
  } catch {
    /* ignore */
  }
  if (isMuted()) return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [880, 1320];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
    window.setTimeout(() => ctx.close().catch(() => undefined), 600);
  } catch {
    /* ignore */
  }
}
