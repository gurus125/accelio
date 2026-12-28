#!/usr/bin/env node
/**
 * Page size limit: after `npm run build`, adds up the JavaScript each page
 * needs on first load (gzipped, as the phone downloads it) and fails if a
 * page goes over its limit, so pages stay fast on cheap phones and mobile
 * data as features are added.
 *   npm run build && npm run budget
 * Limits: BUDGET_KB (default 260) for every page, and a lower one for the
 * public marketing pages (BUDGET_PUBLIC_KB, default 230). The billing
 * counter, opened all day at the counter, has its own tighter limit
 * (BUDGET_COUNTER_KB, default 175).
 */
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const manifestPath = path.join(root, ".next", "app-build-manifest.json");
if (!existsSync(manifestPath)) {
  console.error("Run `npm run build` first (.next/app-build-manifest.json is missing).");
  process.exit(1);
}
const BUDGET = Number(process.env.BUDGET_KB ?? 260);
const BUDGET_PUBLIC = Number(process.env.BUDGET_PUBLIC_KB ?? 230);
const BUDGET_COUNTER = Number(process.env.BUDGET_COUNTER_KB ?? 175);
const TIGHT = new Map([["/counter", BUDGET_COUNTER]]);
const PUBLIC = new Set([
  "/page",
  "/check/page",
  "/help/page",
  "/pricing/page",
  "/about/page",
  "/contact/page",
  "/terms/page",
  "/privacy/page",
  "/smart-offers/page",
  "/how-it-works/page",
  "/features/page",
  "/features/billing-counter/page",
  "/features/whatsapp-reminders/page",
  "/features/proof-of-money/page",
  "/intelligence/page",
  "/why-accelio/page",
  "/faq/page",
  "/trust/page",
]);

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const sizeCache = new Map();
const gz = (file) => {
  if (!sizeCache.has(file)) {
    const full = path.join(root, ".next", file);
    sizeCache.set(file, existsSync(full) ? gzipSync(readFileSync(full)).length : 0);
  }
  return sizeCache.get(file);
};

let failures = 0;
const rows = [];
for (const [page, files] of Object.entries(manifest.pages)) {
  if (!page.endsWith("/page") || page.includes("/api/")) continue;
  const js = files.filter((f) => f.endsWith(".js"));
  const kb = Math.round(js.reduce((a, f) => a + gz(f), 0) / 1024);
  const route = page.replace(/\/page$/, "").replace(/\/\([^)]+\)/g, "") || "/";
  const limit = TIGHT.get(route) ?? (PUBLIC.has(page.replace(/\/\([^)]+\)/g, "")) ? BUDGET_PUBLIC : BUDGET);
  rows.push({ route, kb, limit });
  if (kb > limit) failures++;
}
rows.sort((a, b) => b.kb - a.kb);
for (const r of rows) console.log(`${r.kb > r.limit ? "OVER" : "ok  "}  ${String(r.kb).padStart(4)} KB / ${r.limit} KB  ${r.route}`);
if (failures) {
  console.error(`\n${failures} page(s) over the size limit. Load heavy parts lazily (next/dynamic) or remove them.`);
  process.exit(1);
}
console.log(`\nAll ${rows.length} pages within their size limit.`);
