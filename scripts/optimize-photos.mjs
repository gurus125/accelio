#!/usr/bin/env node
/**
 * Makes shop photos light for cheap phones: every .jpg/.jpeg/.png in
 * public/marketing/photos becomes a 1200 px wide .webp under ~100 KB
 * (quality steps down until it fits). The site prefers the .webp.
 *   npm run optimize:photos
 * Needs ffmpeg.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "public", "marketing", "photos");
const LIMIT = 100 * 1024;
for (const name of readdirSync(dir)) {
  if (!/\.(jpe?g|png)$/i.test(name)) continue;
  const input = path.join(dir, name);
  const output = path.join(dir, name.replace(/\.(jpe?g|png)$/i, ".webp"));
  for (const q of [75, 65, 55, 45, 35]) {
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", input, "-vf", "scale='min(1200,iw)':-2", "-q:v", String(q), output], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`ffmpeg failed on ${name}`);
    if (statSync(output).size <= LIMIT) break;
  }
  console.log(`${name} -> ${path.basename(output)} ${Math.round(statSync(output).size / 1024)} KB`);
}
