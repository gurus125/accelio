#!/usr/bin/env node
/**
 * Records every how-to guide video and the app screenshots, from the guide
 * data in src/lib/help/guides.ts (played at /studio/guide-<id>). Re-run it
 * whenever the guides or screens change, so the videos never go out of date.
 *
 * Each guide is a pure function of time: we step the clock frame by frame,
 * screenshot, and encode with ffmpeg. Same output every run.
 *
 * Needs: the app running (npm run build && npm start, or npm run dev),
 * Playwright with Chromium, ffmpeg.
 *   npm run record:guides
 * Options: BASE_URL (default http://localhost:3000), GUIDES=first-bill,import,
 *   FPS (default 12), SCREENSHOTS=0 to skip screenshots.
 *
 * Writes, light for cheap phones and mobile data:
 *   public/marketing/videos/guides/<id>.mp4    480 px wide H.264, no audio
 *   public/marketing/posters/guides/<id>.jpg   poster (shown before tapping play)
 *   public/marketing/posters/guides/<id>.webp
 *   public/marketing/screens/<en|hi|bn>/<id>-<step>.webp   phone screenshot + caption
 * Captions are not burned in: /help/captions/<id>/<lang> serves WebVTT.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const FPS = Number(process.env.FPS ?? 12);
const OUT_WIDTH = 480;
const LANGS = ["en", "hi", "bn"];
const STEP_MS = 5000;
const TAP_AT = 2600; // a moment in each step after the tap, for screenshots

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const guidesSource = readFileSync(path.join(root, "src/lib/help/guides.ts"), "utf8");
const allIds = [...guidesSource.matchAll(/^\s{4}id: "([a-z-]+)",$/gm)].map((m) => m[1]);
const ids = (process.env.GUIDES ? process.env.GUIDES.split(",") : allIds).filter(Boolean);

const videoDir = path.join(root, "public/marketing/videos/guides");
const posterDir = path.join(root, "public/marketing/posters/guides");
for (const d of [videoDir, posterDir, ...LANGS.map((l) => path.join(root, "public/marketing/screens", l))]) mkdirSync(d, { recursive: true });

function ffmpeg(args) {
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(" ")}`);
}

const kb = (file) => Math.round(statSync(file).size / 1024);

const browser = await chromium.launch();
try {
  for (const id of ids) {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 1.5 });
    await page.goto(`${BASE_URL}/studio/guide-${id}?t=0`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__studio);
    await page.evaluate(() => document.fonts.ready);
    const { length, posterAt } = await page.evaluate(() => ({ length: window.__studio.length, posterAt: window.__studio.posterAt }));

    const frameDir = mkdtempSync(path.join(tmpdir(), `accelio-guide-${id}-`));
    const screen = page.locator("#studio-screen");
    const frames = Math.round((length / 1000) * FPS);
    for (let i = 0; i < frames; i++) {
      await page.evaluate((t) => window.__studio.setTime(t), (i * 1000) / FPS);
      await screen.screenshot({ path: path.join(frameDir, `f${String(i).padStart(5, "0")}.png`) });
    }
    await page.evaluate((t) => window.__studio.setTime(t), posterAt);
    const posterPng = path.join(frameDir, "poster.png");
    await screen.screenshot({ path: posterPng });
    await page.close();

    const scale = ["-vf", `scale=${OUT_WIDTH}:-2:flags=lanczos`];
    const mp4 = path.join(videoDir, `${id}.mp4`);
    ffmpeg(["-framerate", String(FPS), "-i", path.join(frameDir, "f%05d.png"), ...scale, "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-crf", "30", "-preset", "slow", "-tune", "stillimage", "-movflags", "+faststart", "-an", mp4]);
    ffmpeg(["-i", posterPng, ...scale, "-q:v", "5", path.join(posterDir, `${id}.jpg`)]);
    ffmpeg(["-i", posterPng, ...scale, "-q:v", "60", path.join(posterDir, `${id}.webp`)]);
    rmSync(frameDir, { recursive: true, force: true });
    console.log(`guide ${id}: ${frames} frames, ${kb(mp4)} KB`);

    if (process.env.SCREENSHOTS !== "0") {
      const steps = Math.round(length / STEP_MS);
      for (const lang of LANGS) {
        const shot = await browser.newPage({ viewport: { width: 390, height: 1000 }, deviceScaleFactor: 1.5 });
        await shot.goto(`${BASE_URL}/studio/guide-${id}?t=0&caption=${lang}`, { waitUntil: "networkidle" });
        await shot.waitForFunction(() => window.__studio);
        await shot.evaluate(() => document.fonts.ready);
        for (let s = 0; s < steps; s++) {
          await shot.evaluate((t) => window.__studio.setTime(t), s * STEP_MS + TAP_AT);
          const png = path.join(tmpdir(), `accelio-shot-${id}-${lang}-${s}.png`);
          await shot.locator("#studio-shot").screenshot({ path: png });
          ffmpeg(["-i", png, "-vf", "scale=390:-2:flags=lanczos", "-q:v", "70", path.join(root, "public/marketing/screens", lang, `${id}-${s + 1}.webp`)]);
          rmSync(png, { force: true });
        }
        await shot.close();
      }
      console.log(`screenshots ${id}: ${steps} steps × ${LANGS.length} languages`);
    }
  }
} finally {
  await browser.close();
}
