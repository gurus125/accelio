/**
 * The website's claims must stay true as the product changes.
 *  - every claim has a reason it can be made;
 *  - every number in a claim comes from the product's own constants;
 *  - no claim, and no website page, uses words Accelio can't back up.
 * Run with `npm test`.
 */
import fs from "fs";
import path from "path";
import { AUTOMATED_CHECKS, CLAIMS, MESSAGE_LANGUAGES, TEST_TIME_ZONES, UNBACKED_WORDS, claim, claimsFor } from "@/lib/marketing/claims";
import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { STAFF_FIX_MINUTES } from "@/lib/counter/fix";
import { PLANS } from "@/lib/billing/plans";
import { FREE_MONTH_DAYS, FREE_MONTH_OUTREACH_CAP } from "@/lib/billing/free-month";
import { TEMPLATE_LANGUAGES } from "@/lib/templates/catalog";
import { RECOMMENDATION_CONTACT_COOLDOWN_DAYS } from "@/lib/recommendations/constants";
import { WIN_BACK_MAX_TRIES } from "@/lib/intelligence/win-back";
import { FEEDBACK_COOLDOWN_DAYS } from "@/lib/feedback/feedback";
import { DEFAULT_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { WARMUP_DAYS, WARMUP_DAYS_LONG } from "@/lib/intelligence/history";
import { DAYS_FOR_REAL_NUMBER } from "@/lib/proof/real-number";
import { OFFER_TYPE_LABELS } from "@/lib/offers/planner";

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
const all = (c: { big: string; text: string; basis: string; hi?: string }) => `${c.big} ${c.text} ${c.basis}`;
/** Does the text use the word? "#1" must not match a colour like #1e293b or a bill number like #1042. */
const mentions = (text: string, word: string) => (word === "#1" ? /#1(?![0-9a-f])/.test(text) : text.includes(word));

/* Every claim is complete. */
{
  ok(CLAIMS.length >= 20, `${CLAIMS.length} claims`);
  eq(new Set(CLAIMS.map((c) => c.id)).size, CLAIMS.length, "claim ids are unique");
  for (const c of CLAIMS) {
    ok(c.big.trim().length > 0 && c.text.trim().length >= 20, `${c.id}: has a headline and a full sentence`);
    ok(c.basis.trim().length >= 60, `${c.id}: says how the claim can be made (${c.basis.length} characters)`);
    ok(/[.!?]$/.test(c.text.trim()) && /[.!?"]$/.test(c.basis.trim()), `${c.id}: text and basis end as sentences`);
    if (c.count) ok(c.big.includes(String(c.count.to.toLocaleString("en-IN"))) || c.big.includes(String(c.count.to)), `${c.id}: the counting number is the one in the headline`);
    if (c.hi) ok(/[\u0900-\u097F]/.test(c.hi), `${c.id}: the Hindi line is in Hindi`);
  }
  ok(claimsFor("counter").length >= 5 && claimsFor("proof").length >= 3 && claimsFor("intelligence").length >= 4 && claimsFor("trust").length >= 3, "each part of the product has its claims");
  let threw = false;
  try {
    claim("no-such-claim");
  } catch {
    threw = true;
  }
  ok(threw, "asking for a claim that doesn't exist fails loudly (a page can't show a made-up one)");
}

/* Numbers come from the product. Change the product and these fail until the website is true again. */
{
  ok(all(claim("bill-regular")).includes(`${BILL_TARGET_SECONDS.repeat} seconds`) && claim("bill-regular").count?.to === BILL_TARGET_SECONDS.repeat, "regular bill time = the counter's own target");
  ok(all(claim("bill-new")).includes(`${BILL_TARGET_SECONDS.new} seconds`), "new-customer bill time = the counter's own target");
  ok(BILL_TARGET_SECONDS.repeat <= 10 && BILL_TARGET_SECONDS.new <= 20, "and the targets are still what the founder set as the limit (10 s and 20 s)");
  ok(all(claim("fix-bill")).includes(`${STAFF_FIX_MINUTES} minutes`), "fix window = the product's");
  eq(PLANS.free.limits.maxCustomers, null, "the free counter really has no customer limit");
  eq(PLANS.free.priceInPaise, 0, "and really costs ₹0");
  ok(claim("languages").big.startsWith(String(TEMPLATE_LANGUAGES.length)) && MESSAGE_LANGUAGES.length === TEMPLATE_LANGUAGES.length, "number of message languages = the templates'");
  ok(MESSAGE_LANGUAGES.every((name) => claim("languages").text.includes(name)), `every language is named (${MESSAGE_LANGUAGES.join(", ")})`);
  ok(all(claim("no-spam")).includes(`${RECOMMENDATION_CONTACT_COOLDOWN_DAYS} days`) && all(claim("no-spam")).includes(`${WIN_BACK_MAX_TRIES} tries`), "message gap and number of tries = the product's limits");
  ok(all(claim("no-spam")).includes("reminder or offer") && all(claim("no-spam")).includes(`${FEEDBACK_COOLDOWN_DAYS} days`), "the gap is claimed for reminders and offers only (a bill goes with every bill), and the feedback limit is the product's");
  ok(all(claim("holdback")).includes(`${DEFAULT_HOLDOUT_PERCENT}%`) && claim("holdback").big.includes(`1 in ${Math.round(100 / DEFAULT_HOLDOUT_PERCENT)}`), "share kept aside = the product's default");
  ok(claim("offer-kinds").big.startsWith(String(Object.keys(OFFER_TYPE_LABELS).length)), "kinds of offer = the planner's");
  ok(all(claim("says-not-yet")).includes(`${WARMUP_DAYS} days`) && all(claim("says-not-yet")).includes(`${WARMUP_DAYS_LONG} for parlours`) && all(claim("says-not-yet")).includes(`${DAYS_FOR_REAL_NUMBER} days`), "waiting times = the engine's");
  const price = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
  ok(all(claim("starter-price")).includes(price(PLANS.starter.priceInPaise)) && all(claim("starter-price")).includes(price(PLANS.growth.priceInPaise)), "prices = the plans'");
  ok(all(claim("starter-price")).includes(PLANS.starter.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")) && all(claim("starter-price")).includes(PLANS.growth.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")), "messages included = the plans'");
  ok(all(claim("free-month")).includes(`${FREE_MONTH_DAYS} days`) && all(claim("free-month")).includes(String(FREE_MONTH_OUTREACH_CAP)), "free month length and limit = the product's");
  ok(TEST_TIME_ZONES === 4, "tests run in 4 time zones (scripts/run-tests.js)");
}

/* The number of automated checks claimed: `npm test` (scripts/run-tests.js) adds up the checks that really ran and fails if the website claims more. */
{
  ok(AUTOMATED_CHECKS % 100 === 0 && AUTOMATED_CHECKS >= 1000, `the claim is a round number, rounded down (${AUTOMATED_CHECKS})`);
  ok(fs.readFileSync(path.join(process.cwd(), "scripts", "run-tests.js"), "utf8").includes("AUTOMATED_CHECKS"), "the test runner compares it with the real count");
}

/* No claim, and no public page, uses a word Accelio can't back up. */
{
  for (const c of CLAIMS) {
    const text = all(c).toLowerCase();
    const bad = UNBACKED_WORDS.filter((w) => mentions(text, w));
    eq(bad, [], `${c.id}: no unbacked words`);
    ok(!/\b\d+\s?%\s+(more|increase|growth|higher|boost)/i.test(text) && !/\b(increase|boost|grow)s?\b[^.]*\bby\s+\d+\s?%/i.test(text), `${c.id}: promises no percentage result`);
  }
  const roots = ["src/app/page.tsx", "src/app/how-it-works", "src/app/features", "src/app/intelligence", "src/app/why-accelio", "src/app/faq", "src/app/trust", "src/app/smart-offers", "src/app/pricing", "src/app/for", "src/app/about", "src/components/marketing"];
  const pages: string[] = [];
  const walk = (p: string) => {
    const full = path.join(process.cwd(), p);
    if (!fs.existsSync(full)) return;
    if (fs.statSync(full).isDirectory()) for (const f of fs.readdirSync(full)) walk(path.join(p, f));
    else if (/\.(tsx|ts)$/.test(p)) pages.push(p);
  };
  roots.forEach(walk);
  ok(pages.length >= 20, `${pages.length} website files checked`);
  const offenders: string[] = [];
  for (const p of pages) {
    // Text only: drop imports, comments and class names, where "award" or "certified" could appear by accident.
    const src = fs
      .readFileSync(path.join(process.cwd(), p), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/^\s*\/\/.*$/gm, " ")
      .replace(/^import .*$/gm, " ")
      .replace(/className="[^"]*"/g, " ")
      .toLowerCase();
    for (const w of UNBACKED_WORDS) if (mentions(src, w)) offenders.push(`${p}: "${w}"`);
  }
  eq(offenders, [], "no website page uses a word Accelio can't back up");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
