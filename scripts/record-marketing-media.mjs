#!/usr/bin/env node
/**
 * Records the homepage demo videos from the scenes in
 * src/components/marketing/studio (served at /studio/<scene>).
 *
 * Each scene is a pure function of time, so instead of screen-recording
 * we step the clock frame by frame, screenshot each frame and encode the
 * frames with ffmpeg. Same output every run, crisp text.
 *
 * Needs: the app running (npm run dev), Playwright with Chromium, ffmpeg.
 *   npm run dev            # in another terminal
 *   npm run record:marketing
 * Options: BASE_URL (default http://localhost:3000), SCENES=bill,owner, FPS (default 24)
 *
 * Writes public/marketing/videos/<scene>.mp4 (H.264, plays everywhere) and
 * public/marketing/posters/<scene>.jpg.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const FPS = Number(process.env.FPS ?? 24);
const SCENES = (process.env.SCENES ?? "bill,customer-chat,owner").split(",").filter(Boolean);
const OUT_WIDTH = 640; // homepage shows the phone at most ~320 CSS px wide

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const videoDir = path.join(root, "public", "marketing", "videos");
const posterDir = path.join(root, "public", "marketing", "posters");
mkdirSync(videoDir, { recursive: true });
mkdirSync(posterDir, { recursive: true });

function ffmpeg(args) {
  const result = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
  if (result.status !== 0) throw new Error(`ffmpeg failed: ffmpeg ${args.join(" ")}`);
}

const browser = await chromium.launch();
try {
  for (const scene of SCENES) {
    const page = await browser.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
    await page.goto(`${BASE_URL}/studio/${scene}?t=0`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__studio);
    await page.evaluate(() => document.fonts.ready);
    const { length, posterAt } = await page.evaluate(() => ({
      length: window.__studio.length,
      posterAt: window.__studio.posterAt,
    }));

    const frameDir = mkdtempSync(path.join(tmpdir(), `accelio-${scene}-`));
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

    const input = ["-framerate", String(FPS), "-i", path.join(frameDir, "f%05d.png")];
    const scale = ["-vf", `scale=${OUT_WIDTH}:-2:flags=lanczos`];
    ffmpeg([...input, ...scale, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-preset", "slow",
      "-movflags", "+faststart", "-an", path.join(videoDir, `${scene}.mp4`)]);
    ffmpeg(["-i", posterPng, ...scale, "-q:v", "4", path.join(posterDir, `${scene}.jpg`)]);
    rmSync(frameDir, { recursive: true, force: true });
    console.log(`recorded ${scene}: ${frames} frames`);
  }
} finally {
  await browser.close();
}
