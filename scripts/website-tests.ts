/**
 * The website: its worked examples really come out of the engine the way
 * the pages say, every page is reachable (public, in the sitemap, linked,
 * inside the size budget), and the questions and answers stay sound.
 * Run with `npm test`.
 */
import fs from "fs";
import path from "path";
import { EXAMPLE_MONEY_BACK_COUNTS, exampleDueToday, exampleForecastCheck, exampleLeaks, exampleMaturity, exampleMessage, exampleMoneyBack, exampleRhythm } from "@/lib/marketing/examples";
import { PRIVATE_PATHS, SITE_PAGES, siteOrigin } from "@/lib/marketing/site";
import { ALL_FAQS, FAQ_GROUPS, faqJsonLd, faqsFor } from "@/lib/marketing/faqs";
import { UNBACKED_WORDS } from "@/lib/marketing/claims";
import { sampleSalon } from "@/lib/offers/sample-salon";
import { DEFAULT_TEMPLATES, TEMPLATE_LANGUAGES } from "@/lib/templates/catalog";
import { daysBetweenDateKeys } from "@/lib/dates";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
const ok = (cond: boolean, label: string) => eq(cond, true, label);
const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

/* ------------------------- The examples are real ------------------------- */
{
  const salon = sampleSalon();
  const r = exampleRhythm(salon);
  ok(r.visits.length >= 5 && r.visits[0].gap === null, `a regular with ${r.visits.length} visits to show`);
  ok(r.visits.slice(1).every((v) => Math.abs((v.gap as number) - r.usualGap) <= 6), `every gap is close to the usual ${r.usualGap} days (${r.visits.slice(1).map((v) => v.gap).join(", ")})`);
  ok(r.low < r.usualGap && r.usualGap < r.high, "the usual range sits around the usual gap");
  ok(r.daysSince < r.low && r.nextTo >= r.today, "they are not due yet, so the page can show a window ahead");
  ok(r.nextFrom <= r.nextTo && r.nextLabel.length > 3 && r.reasons.length >= 2, `with the engine's own words (${r.nextLabel}; ${r.reasons[0]})`);
  eq(daysBetweenDateKeys(r.visits[r.visits.length - 1].date, r.today), r.daysSince, "'last came N days ago' matches the last dot");
  eq(exampleRhythm(salon), r, "the same example every time (the page is built once)");

  const due = exampleDueToday(salon);
  ok(due.length >= 2 && due.length <= 4, `${due.length} customers on the example due list`);
  ok(due.every((d) => d.name && d.reason.length > 10 && d.worth > 0), "each with a name, a reason and a ₹ value");
  eq(new Set(due.map((d) => `${d.status}|${d.reason.replace(/\d+/g, "#")}`)).size, due.length, "and no two alike (same service and equally late)");
}
{
  // The made-up salon has one hidden pattern. The finder has to find it, and nothing else.
  const report = exampleLeaks();
  ok(report.enough, "enough customers to judge");
  eq(report.leaks.map((l) => [l.group, l.factor, l.strength]), [["first_visits", "busy_day", "clear"]], "it finds the one pattern that was put there: new customers on the busiest days");
  const leak = report.leaks[0];
  ok(leak.rate > leak.usualRate + 0.25 && leak.excess >= 8 && leak.monthly > 0, `${leak.lost} of ${leak.n} lost against ${Math.round(leak.usualRate * 100)}% usually, worth ₹${leak.monthly} a month`);
  ok(leak.detail.includes("Too big a gap to be chance"), "and says it is sure");
  // The other sample salon has no such pattern: the page says so only because the engine does.
  const other = sampleSalon().insight.leaks;
  ok(Boolean(other?.enough) && other?.leaks.length === 0 && Boolean(other?.note.startsWith("No place stands out")), "the sample salon without a pattern gets 'No place stands out'");
}
{
  // The forecast story on the page: off at first, corrected, closer afterwards.
  const f = exampleForecastCheck();
  const misses = f.track.checks.map((c) => Math.abs(c.miss));
  ok(f.track.checks.length >= 6, `${f.track.checks.length} weekly checks`);
  const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const early = avg(misses.slice(-3));
  const late = avg(misses.slice(0, 3));
  ok(f.track.correction > 1 && f.track.correction <= 1.25, `the forecast leaned low and was raised (×${f.track.correction.toFixed(2)})`);
  ok(late < early, `what the page says is true: the first three were off by ${Math.round(early * 100)}%, the latest three by ${Math.round(late * 100)}%`);
  ok(late < 0.15, "and the latest are within 15%");
  ok(f.forecast.next30.customers > f.forecast.next7.customers * 3, `the card shows a real 30-day figure (${f.forecast.next7.customers} in 7 days, ${f.forecast.next30.customers} in 30)`);
  ok(f.forecast.days.every((d) => d.staffNeeded == null || f.forecast.team == null || d.staffNeeded <= f.forecast.team), `no day asks for more staff than the simulated salon has (${f.forecast.team})`);
  ok(Boolean(f.track.text?.startsWith(`Checked against the last ${f.track.checks.length} weeks`)), "with the card's own sentence");
}
{
  const m = exampleMaturity();
  eq(m.day, 10, "the 'what Accelio knows' example is a salon on day 10");
  const ready = m.capabilities.filter((c) => c.ready).map((c) => c.key);
  eq(ready, ["reminders"], "on day 10 only reminders are ready (from the register)");
  ok(m.capabilities.filter((c) => !c.ready && c.readyOn).every((c) => (c.readyOn as string) > "2026-12-13"), "everything else shows a date in the future");
  ok(!m.complete && m.headline.includes("1 of 8"), `headline: ${m.headline}`);
}
{
  const e = exampleMoneyBack();
  const c = EXAMPLE_MONEY_BACK_COUNTS;
  eq(e.confidence, "ok", "the example month has groups big enough to trust");
  const extra = (c.messaged_returned / c.messaged_count - c.held_back_returned / c.held_back_count) * c.messaged_count;
  eq(e.recoveredAmount, Math.round(extra * (c.messaged_return_amount / c.messaged_returned)), "₹ = extra customers × their average bill, as the page's three steps say");
  ok((e.recoveredAmount ?? 0) < c.messaged_return_amount / 2, "and it is far less than 'everyone who came back', which is the page's point");
}
{
  // Every message shown on the website is the product's own text, fully filled in.
  let shown = 0;
  for (const t of DEFAULT_TEMPLATES) {
    const m = exampleMessage(t.key, t.language, t.variant === "discreet" ? "discreet" : "standard");
    shown++;
    if (/\{\{\d+\}\}/.test(m.text) || m.text.length < 20) eq(m.text, "a filled message", `${t.key}/${t.language}/${t.variant}`);
  }
  ok(shown >= TEMPLATE_LANGUAGES.length * 8, `${shown} message texts render with no blank left in them`);
  const standard = exampleMessage("return_reminder", "en", "standard", { service: "facial" }).text;
  const discreet = exampleMessage("return_reminder", "en", "discreet").text;
  ok(standard.includes("facial") && !/facial|haircut|threading|wax/i.test(discreet), "the discreet reminder names no service");
  eq(exampleMessage("whatsapp_bill", "en").buttons.length, 2, "the WhatsApp bill carries its Yes / No buttons");
  ok(exampleMessage("return_reminder", "hi").text.includes("STOP") && exampleMessage("return_reminder", "bn").text.includes("STOP"), "every language tells the customer how to stop");
}

/* ----------------------- Every page can be reached ----------------------- */
{
  eq(new Set(SITE_PAGES.map((p) => p.path)).size, SITE_PAGES.length, "no page is listed twice");
  const middleware = read("src/lib/supabase/middleware.ts");
  const exact = new Set(Array.from((middleware.match(/const PUBLIC_EXACT = new Set\(\[([\s\S]*?)\]\)/)?.[1] ?? "").matchAll(/"([^"]+)"/g)).map((m) => m[1]));
  const prefixes = Array.from((middleware.match(/const PUBLIC_PREFIXES = \[([\s\S]*?)\]/)?.[1] ?? "").matchAll(/"([^"]+)"/g)).map((m) => m[1]);
  ok(exact.size > 10 && prefixes.length > 3, "the public-page list was read");
  const budget = read("scripts/page-budget.mjs");
  for (const p of SITE_PAGES) {
    const dir = p.path === "/" ? "src/app" : `src/app${p.path}`;
    const file = fs.existsSync(path.join(root, dir, "page.tsx")) || (p.path.startsWith("/for/") && fs.existsSync(path.join(root, "src/app/for/[type]/page.tsx")));
    ok(file, `${p.path}: the page exists`);
    ok(exact.has(p.path) || prefixes.some((x) => p.path.startsWith(x)), `${p.path}: open without logging in`);
    ok(!PRIVATE_PATHS.some((x) => p.path === x || p.path.startsWith(x.endsWith("/") ? x : `${x}/`) || (p.path.startsWith(x) && x !== "/" && p.path.charAt(x.length) === "")), `${p.path}: not hidden from search engines`);
    if (!p.path.startsWith("/for/")) ok(budget.includes(`"${p.path === "/" ? "" : p.path}/page"`), `${p.path}: held to the public page size limit`);
  }
  // robots.txt rules are prefixes: none may swallow a public page.
  for (const p of SITE_PAGES) for (const x of PRIVATE_PATHS) if (p.path !== "/" && p.path.startsWith(x)) eq(`${p.path} is blocked by ${x}`, "", "robots.txt hides a public page");
  passed++;

  // Every link on the website goes somewhere real.
  const known = new Set([...SITE_PAGES.map((p) => p.path), "/signup", "/login"]);
  const files: string[] = [];
  const walk = (p: string) => {
    const full = path.join(root, p);
    if (!fs.existsSync(full)) return;
    if (fs.statSync(full).isDirectory()) for (const f of fs.readdirSync(full)) walk(path.join(p, f));
    else if (p.endsWith(".tsx")) files.push(p);
  };
  ["src/app/how-it-works", "src/app/features", "src/app/intelligence", "src/app/why-accelio", "src/app/faq", "src/app/trust", "src/components/marketing"].forEach(walk);
  const dead: string[] = [];
  let links = 0;
  for (const f of files) {
    for (const m of read(f).matchAll(/href[=:]\s*\{?["'`](\/[^"'`#?$]*)/g)) {
      links++;
      if (!known.has(m[1].replace(/\/$/, "") || "/")) dead.push(`${f}: ${m[1]}`);
    }
  }
  ok(links > 60, `${links} links checked in ${files.length} files`);
  eq(dead, [], "no link points at a page that doesn't exist");
  // The new pages are all in the menu or the footer.
  const nav = read("src/components/marketing/site-navbar.tsx") + read("src/components/marketing/site-footer.tsx");
  for (const p of SITE_PAGES.filter((x) => x.path !== "/")) ok(nav.includes(`"${p.path}"`), `${p.path}: linked from the menu or the footer`);
}
{
  eq(siteOrigin({ NEXT_PUBLIC_APP_URL: "https://accelio.in/" }), "https://accelio.in", "the site's address: as set, without the trailing slash");
  eq(siteOrigin({ VERCEL_PROJECT_PRODUCTION_URL: "accelio.vercel.app" }), "https://accelio.vercel.app", "else the Vercel production address");
  eq(siteOrigin({ NEXT_PUBLIC_APP_URL: "accelio.in", VERCEL_PROJECT_PRODUCTION_URL: "accelio.vercel.app" }), "https://accelio.vercel.app", "an address without https:// is not trusted");
  eq(siteOrigin({}), null, "and nothing on a local run");
}

/* ------------------------ Questions and answers -------------------------- */
{
  ok(FAQ_GROUPS.length >= 6 && ALL_FAQS.length >= 30, `${ALL_FAQS.length} questions in ${FAQ_GROUPS.length} groups`);
  eq(new Set(ALL_FAQS.map((f) => f.q)).size, ALL_FAQS.length, "no question is asked twice");
  eq(new Set(FAQ_GROUPS.map((g) => g.id)).size, FAQ_GROUPS.length, "group ids are unique (they are the page's anchors)");
  for (const f of ALL_FAQS) {
    ok(f.q.trim().length > 8 && /[?.]$/.test(f.q.trim()), `question reads as one: ${f.q}`);
    ok(f.a.trim().length >= 60 && /[.!]$/.test(f.a.trim()), `a full answer: ${f.q}`);
    const text = `${f.q} ${f.a}`.toLowerCase();
    eq(UNBACKED_WORDS.filter((w) => (w === "#1" ? /#1(?![0-9a-f])/.test(text) : text.includes(w))), [], `no word Accelio can't back up: ${f.q}`);
    ok(!/\$\{|undefined|NaN/.test(f.a), `no unfilled value: ${f.q}`);
  }
  eq(faqsFor("counter", "data").length, FAQ_GROUPS.filter((g) => g.id === "counter" || g.id === "data").reduce((a, g) => a + g.items.length, 0), "pages can take the groups they need");
  const ld = JSON.parse(faqJsonLd(ALL_FAQS).replace(/\\u003c/g, "<"));
  eq([ld["@type"], ld.mainEntity.length, ld.mainEntity[0].acceptedAnswer["@type"]], ["FAQPage", ALL_FAQS.length, "Answer"], "search engines get every question and answer");
  ok(!faqJsonLd([{ q: "x</script>", a: "y" }]).includes("</script>"), "and a question can never close the script tag it sits in");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
