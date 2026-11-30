#!/usr/bin/env node
/**
 * Cheap-Android check: opens each page at 360 px wide with a 4x slower CPU
 * and a slow 3G connection, and reports:
 *  - sideways scrolling (page wider than the screen),
 *  - tap targets smaller than 40 px,
 *  - text smaller than 12 px,
 *  - JavaScript downloaded and time until the page is usable.
 *
 * Needs the app running (npm run build && npm start). Without Supabase keys
 * the app pages show their sample (mock) data, which is fine for layout.
 *   npm run audit:phone            # writes docs/phone-audit.md
 * Options: BASE_URL (default http://localhost:3000), PAGES=/,/check
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const PAGES = (process.env.PAGES ?? "/,/check,/help,/pricing,/about,/contact,/login,/signup,/dashboard,/customers,/opportunities,/campaigns,/reports/day,/settings").split(",");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const browser = await chromium.launch();
const rows = [];
try {
  for (const route of PAGES) {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 300, downloadThroughput: (750 * 1024) / 8, uploadThroughput: (250 * 1024) / 8 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    let jsBytes = 0;
    cdp.on("Network.loadingFinished", () => {});
    page.on("response", async (res) => {
      if (res.request().resourceType() === "script") {
        const len = Number(res.headers()["content-length"] ?? 0);
        if (len) jsBytes += len;
        else {
          try {
            jsBytes += (await res.body()).length;
          } catch {
            /* ignore */
          }
        }
      }
    });
    const started = Date.now();
    await page.goto(`${BASE_URL}${route}`, { waitUntil: "load", timeout: 120000 });
    const loadMs = Date.now() - started;
    await page.waitForTimeout(500);
    const result = await page.evaluate(() => {
      const W = window.innerWidth;
      const wide = document.documentElement.scrollWidth > W + 1;
      const small = [];
      for (const el of document.querySelectorAll("a, button, input, select, textarea, [role=button], summary")) {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (r.width <= 1 || r.height <= 1 || style.visibility === "hidden") continue; // hidden or screen-reader-only
        // Links inside running text are exempt (they're part of a sentence).
        if (el.tagName === "A" && el.closest("p, li") && style.display === "inline") continue;
        if (Math.min(r.width, r.height) < 40) small.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      const tiny = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim()) continue;
        const el = node.parentElement;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 12) tiny.add(`"${node.textContent.trim().slice(0, 25)}" ${size}px`);
      }
      return { wide, scrollWidth: document.documentElement.scrollWidth, small: small.slice(0, 12), smallCount: small.length, tiny: Array.from(tiny).slice(0, 8), tinyCount: tiny.size };
    });
    rows.push({ route, loadMs, jsKb: Math.round(jsBytes / 1024), ...result });
    console.log(`${route}: load ${loadMs} ms, JS ${Math.round(jsBytes / 1024)} KB, sideways ${result.wide ? `YES (${result.scrollWidth}px)` : "no"}, small taps ${result.smallCount}, tiny text ${result.tinyCount}`);
    await context.close();
  }
} finally {
  await browser.close();
}

const date = new Date().toISOString().slice(0, 10);
let md = `# Cheap-Android check (${date})\n\n360 px wide, CPU 4× slower, slow 3G (750 kb/s, 300 ms). Produced by \`npm run audit:phone\`.\n\n| Page | Usable after | JS | Sideways scroll | Taps under 40 px | Text under 12 px |\n|---|---|---|---|---|---|\n`;
for (const r of rows) md += `| \`${r.route}\` | ${(r.loadMs / 1000).toFixed(1)} s | ${r.jsKb} KB | ${r.wide ? `**yes** (${r.scrollWidth} px)` : "no"} | ${r.smallCount} | ${r.tinyCount} |\n`;
md += `\n## Details\n`;
for (const r of rows) {
  if (!r.smallCount && !r.tinyCount && !r.wide) continue;
  md += `\n### \`${r.route}\`\n`;
  if (r.small.length) md += `\nSmall tap targets: ${r.small.join("; ")}\n`;
  if (r.tiny.length) md += `\nSmall text: ${r.tiny.join("; ")}\n`;
}
writeFileSync(path.join(root, process.env.OUT ?? "docs/phone-audit.md"), md);
console.log(`wrote ${process.env.OUT ?? "docs/phone-audit.md"}`);
