/**
 * Smart offers planner. A made-up unisex salon (about 120 customers, 10
 * months of bills) goes through the real analysis engine, then the
 * planner. Run with `npm test`.
 */
import { analyzeBusiness } from "@/lib/intelligence/business";
import { serviceKeyFor, type IntelContext, type IntelCustomer, type IntelVisit } from "@/lib/intelligence/engine";
import { upcomingMoments } from "@/lib/intelligence/seasons";
import {
  baselineWithin,
  comingAnyway,
  discountResponse,
  expect,
  isHeldBackForOffer,
  offerLine,
  planOffers,
  priceAdvice,
  reachable,
  summarizeOfferResult,
  typeFactor,
  withPercent,
  MIN_CUSTOMERS_FOR_OFFERS,
  type PlannerInput,
  type PlannerService,
} from "@/lib/offers/planner";
import { brainBrief } from "@/lib/intelligence/brain";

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

/* ----------------------------- A made-up salon ----------------------------- */

const NOW = new Date("2026-12-13T06:30:00Z"); // 12 noon in Kolkata, a Sunday
const TODAY = "2026-12-13";
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

const customers: IntelCustomer[] = [];
const visits: IntelVisit[] = [];
let phoneN = 0;
function addCustomer(id: string, gender: IntelCustomer["gender"] = "male", extra: Partial<IntelCustomer> = {}): void {
  phoneN++;
  customers.push({ id, name: `Customer ${id}`, phone: `+9198300${String(10000 + phoneN).slice(-5)}`, gender, canMessage: true, lastMessagedAt: null, ...extra });
}
function addVisit(id: string, ago: number, service: string, amount: number, discounted = false): void {
  let at = new Date(NOW.getTime() - ago * 86400000);
  at.setUTCHours(5 + Math.floor(rand() * 8), 0, 0, 0);
  // Tuesday is this salon's quiet day: most Tuesday visits really happen on Wednesday.
  if (at.getUTCDay() === 2 && rand() < 0.85) at = new Date(at.getTime() + 86400000);
  if (at > NOW) at = new Date(NOW.getTime() - 86400000);
  visits.push({ customerId: id, at: at.toISOString(), service, amount, billId: `${id}-${ago}-${service}`, staff: rand() < 0.5 ? "Sonu" : "Raju", discounted });
}

// 30 haircut regulars every ~28 days; 20 of them usually add a beard trim (haircut -> beard trim pair).
for (let i = 0; i < 30; i++) {
  const id = `reg${i}`;
  addCustomer(id);
  const offset = Math.floor(rand() * 20);
  for (let ago = offset + 2; ago < 300; ago += 26 + Math.floor(rand() * 5)) {
    addVisit(id, ago, "Haircut", 200);
    if (i < 20 && rand() < 0.8) addVisit(id, ago, "Beard trim", 100);
  }
}
// 6 big spenders who come every ~3 weeks (gold), some drifting lately.
for (let i = 0; i < 6; i++) {
  const id = `gold${i}`;
  addCustomer(id, i % 2 ? "female" : "male");
  const lastAgo = i < 4 ? 40 + i * 3 : 5;
  for (let ago = lastAgo; ago < 300; ago += 20) addVisit(id, ago, "Hair spa", i < 4 && ago === lastAgo ? 300 : 900);
}
// 25 slipping regulars: came monthly, last visit 55–80 days ago.
for (let i = 0; i < 25; i++) {
  const id = `slip${i}`;
  addCustomer(id);
  const last = 55 + Math.floor(rand() * 25);
  for (let ago = last; ago < 300; ago += 28) addVisit(id, ago, "Haircut", 250);
}
// 15 lost: came monthly, then stopped 150–250 days ago.
for (let i = 0; i < 15; i++) {
  const id = `lost${i}`;
  addCustomer(id);
  const last = 150 + Math.floor(rand() * 100);
  for (let ago = last; ago < 330; ago += 30) addVisit(id, ago, "Haircut", 220);
}
// 10 deal-seekers: always on an offer, also slipping.
for (let i = 0; i < 10; i++) {
  const id = `deal${i}`;
  addCustomer(id);
  for (let ago = 60 + i; ago < 300; ago += 30) addVisit(id, ago, "Haircut", 150, true);
}
// 20 new customers: one visit 9–25 days ago.
for (let i = 0; i < 20; i++) {
  const id = `new${i}`;
  addCustomer(id, i % 2 ? "female" : "male");
  addVisit(id, 9 + Math.floor(rand() * 16), "Haircut", 250);
}
// Facial is fading: 18 women had facials monthly until ~4 months ago, then mostly stopped.
for (let i = 0; i < 18; i++) {
  const id = `fac${i}`;
  addCustomer(id, "female");
  for (let ago = 95 + i; ago < 300; ago += 30) addVisit(id, ago, "Facial", 600);
  addVisit(id, 20 + i, "Threading", 50);
}
// Not reachable: no consent, messaged 3 days ago, "do not remind".
addCustomer("noconsent", "male", { canMessage: false });
for (const ago of [70, 100, 130]) addVisit("noconsent", ago, "Haircut", 200);
addCustomer("recent", "male", { lastMessagedAt: new Date(NOW.getTime() - 3 * 86400000).toISOString() });
for (const ago of [70, 100, 130]) addVisit("recent", ago, "Haircut", 200);

const ctx: IntelContext = { now: NOW, timeZone: "Asia/Kolkata", salonType: "unisex" };
const insight = analyzeBusiness({ customers, visits, ctx });
const priceList: [string, number][] = [
  ["Haircut", 200],
  ["Beard trim", 100],
  ["Facial", 600],
  ["Hair spa", 900],
  ["Head massage", 120],
  ["Hair colour", 800],
  ["Threading", 50],
  ["Manicure", 400],
];
const services: PlannerService[] = priceList.map(([name, price]) => ({ name, price, key: serviceKeyFor(name, { salonType: "unisex" }) }));

function input(over: Partial<PlannerInput> = {}): PlannerInput {
  return {
    today: TODAY,
    salonType: "unisex",
    customers: insight.customers,
    services,
    pairs: insight.pairs,
    trends: insight.serviceTrends,
    weekdays: insight.weekdays,
    moments: upcomingMoments(TODAY, "unisex"),
    learning: null,
    measuredUplift: null,
    pastResults: [],
    holdoutPercent: 20,
    discreet: false,
    language: "en",
    ...over,
  };
}

/* ------------------------------- The plan --------------------------------- */

const result = planOffers(input());
const byType = (t: string) => result.plans.find((p) => p.type === t);

ok(result.enoughData, "enough data for a salon this size");
ok(result.study.customers > 100, "studied every customer with a bill");
eq(result.study.slowDay, "Tuesday", "Tuesday found as the slow day");
ok(result.study.topServices.includes("Haircut"), "haircut is a top service");
ok(result.plans.length >= 4, `several offers found (got ${result.plans.map((p) => p.type).join(", ")})`);
ok(result.plans.every((p) => p.expected.net > 0), "every offer pays for itself after the discount");
ok(result.plans.every((p, i, a) => i === 0 || a[i - 1].expected.net >= p.expected.net), "ranked by expected net ₹");

{
  const seen = new Map<string, string>();
  let dup = 0;
  for (const p of result.plans) for (const id of p.customerIds) {
    if (seen.has(id)) dup++;
    seen.set(id, p.type);
  }
  eq(dup, 0, "nobody gets two offers");
  ok(!seen.has("noconsent"), "no-consent customer never offered");
  ok(!seen.has("recent"), "customer messaged 3 days ago is left alone (cooldown)");
}

{
  const wb = byType("win_back");
  ok(!!wb, "win-back offer for slipping/lost regulars");
  if (wb) {
    ok(wb.customerIds.every((id) => !id.startsWith("deal")), "deal-seekers left out of win-back");
    ok(wb.guardrails.some((g) => g.includes("comes for offers")), "win-back says deal-seekers were left out");
    ok(wb.customerIds.some((id) => id.startsWith("slip")), "slipping regulars are in it");
    ok([10, 15, 20, 25].includes(wb.mechanic.percent), "discount from the ladder");
    ok(wb.offerText.includes(`${wb.mechanic.percent}%`), "offer line names the discount");
    ok(wb.options.filter((o) => o.recommended).length === 1, "exactly one recommended discount");
    ok(wb.why.length >= 2, "explains why with the salon's own numbers");
    ok(wb.guardrails.some((g) => g.includes("20%")), "mentions the hold-back group");
    eq(wb.expected.messaged, Math.round(wb.customerIds.length * 0.8), "20% held back from the messaged count");
  }
}
{
  const sv = byType("second_visit");
  ok(!!sv, "second-visit offer for new customers");
  if (sv) ok(sv.customerIds.every((id) => id.startsWith("new")), "only new customers");
}
{
  const sd = result.plans.find((p) => p.type === "slow_day") ?? null;
  // Slow-day may lose its customers to better offers; when it's there it must be for Tuesday.
  if (sd) {
    eq(sd.mechanic.weekday, 2, "slow-day offer is for Tuesday");
    ok(sd.offerTextEn.includes("Tuesday"), "says Tuesday");
  } else ok(result.skipped.some((s) => s.type === "slow_day"), "slow-day skipped with a reason");
}
{
  const xs = result.plans.find((p) => p.type === "cross_sell");
  if (xs) {
    eq(xs.mechanic.addOn, "Beard trim", "add-on is beard trim (bought with haircut)");
    eq(xs.expected.discountCost, 0, "an add-on they never bought costs no 'anyway' discount");
    ok(xs.customerIds.every((id) => id.startsWith("reg") && Number(id.slice(3)) >= 20), "only haircut regulars who never had a beard trim");
  } else ok(result.skipped.some((s) => s.type === "cross_sell"), "cross-sell skipped with a reason");
}
{
  const fest = result.plans.find((p) => p.type === "festival");
  if (fest) {
    ok(fest.title.includes("Christmas"), "Christmas & New Year combo in December");
    ok((fest.mechanic.comboPrice ?? 0) < (fest.mechanic.comboFullPrice ?? 0), "combo priced below the two services");
    ok(fest.offerTextEn.includes("₹"), "combo line shows the price");
  }
}
ok(result.skipped.every((s) => s.reason.length > 10), "every dropped idea says why");

{
  // Outside festival season the add-on and slow-day offers get their own customers.
  const quiet = planOffers(input({ moments: [] }));
  const xs = quiet.plans.find((p) => p.type === "cross_sell");
  ok(!!xs, `add-on offer appears without a festival (got ${quiet.plans.map((p) => p.type).join(", ")})`);
  if (xs) {
    eq(xs.mechanic.addOn, "Beard trim", "add-on is the cheaper service: beard trim with haircut");
    eq(xs.mechanic.service, "Haircut", "…offered to haircut regulars");
    eq(xs.expected.discountCost, 0, "an add-on they never bought costs no 'anyway' discount");
    ok(xs.customerIds.every((id) => id.startsWith("reg") && Number(id.slice(3)) >= 20), "only haircut regulars who never had a beard trim");
  }
  ok(quiet.plans.length >= 4, "four or more offers outside festival season");
}

/* --------------------------- Money math --------------------------------- */

{
  const mk = (baseline: number, uplift: number) => ({ c: insight.customers[0], baseline, uplift, ticket: 300 });
  const base = { model: "visit" as const, holdout: 0, messageCost: 1, measured: false };
  const cold = expect([mk(0.05, 0.15), mk(0.05, 0.15)], { ...base, percent: 15 });
  const warm = expect([mk(0.6, 0.15), mk(0.6, 0.15)], { ...base, percent: 15 });
  ok(warm.discountCost > cold.discountCost, "people coming anyway make the discount cost more");
  ok(warm.net < cold.net, "…and the offer earn less");
  eq(cold.extraSales, Math.round(2 * 0.15 * 300 * 0.85), "extra sales = caused visits × ticket after discount");
  const held = expect([mk(0.05, 0.15), mk(0.05, 0.15)], { ...base, percent: 15, holdout: 50 });
  eq(held.messaged, 1, "half held back → half messaged");
  const addon = expect([mk(0, 0.2)], { ...base, model: "addon", percent: 30 });
  eq(addon.discountCost, 0, "add-on: no anyway cost");
  ok(discountResponse(25) > discountResponse(10), "bigger discount, bigger response");
  ok(discountResponse(0) < discountResponse(5), "no discount, smallest response");
  ok(baselineWithin({ returnThisWeek: 0.3 }, 14) > 0.3, "two weeks is likelier than one");
  eq(baselineWithin({ returnThisWeek: 0 }, 30), 0, "never coming → zero baseline");
}

/* ----------------------- Learning from past offers ----------------------- */

{
  const good = typeFactor("win_back", [{ type: "win_back", discountPercent: 15, offered: 80, offeredReturned: 32, heldBack: 20, heldReturned: 2 }], null);
  ok(good.measured && good.factor > 1.5, "an offer that worked well raises the estimate");
  ok((good.evidence ?? "").includes("40%"), "evidence quotes the measured return rate");
  const dud = typeFactor("win_back", [{ type: "win_back", discountPercent: 15, offered: 80, offeredReturned: 10, heldBack: 20, heldReturned: 3 }], null);
  ok(dud.factor < 0.6, "an offer with no effect lowers the estimate");
  const none = typeFactor("festival", [], null);
  eq(none, { factor: 1, measured: false, evidence: null }, "no history → default");
  const fromReminders = typeFactor("win_back", [], 0.3);
  ok(fromReminders.measured && fromReminders.factor > 1, "measured reminder uplift lifts reminder-like offers");

  const learnedPlan = planOffers(input({ pastResults: [{ type: "win_back", discountPercent: 15, offered: 80, offeredReturned: 10, heldBack: 20, heldReturned: 3 }] }));
  const before = byType("win_back")?.expected.net ?? 0;
  const after = learnedPlan.plans.find((p) => p.type === "win_back")?.expected.net ?? 0;
  ok(after < before, "a past win-back that didn't work makes the next one look less valuable");
}

{
  // Learned smallest discount: never go far above what already works.
  const learning = {
    works: { overall: { sent: 0, returned: 0, rate: 0 }, rows: [], best: {} },
    perSegment: [],
    offer: { recommended: "up_to_10" as const, suggestedPercent: 10, reason: "" },
    salonBestBand: "evening" as const,
  };
  const r = planOffers(input({ learning }));
  const wb = r.plans.find((p) => p.type === "win_back");
  if (wb) ok(wb.options.every((o) => o.percent <= 15), "learned 10% caps the ladder at 15%");
  ok(r.plans.some((p) => p.sendHour === 18) || r.plans.every((p) => p.sendHour != null), "evening learning sets a send hour");
}

/* ---------------------------- Wording / languages ---------------------------- */

{
  const hi = planOffers(input({ language: "hi" }));
  const wb = hi.plans.find((p) => p.type === "win_back");
  if (wb) {
    ok(/[ऀ-ॿ]/.test(wb.offerText), "Hindi offer line in Devanagari");
    ok(!/[ऀ-ॿ]/.test(wb.offerTextEn), "English copy kept for the owner");
  }
  eq(offerLine("slow_day", { percent: 15, until: "2026-12-17", weekday: 2, hours: { from: 12, to: 16 } }, "en"), "15% off every service this Tuesday, 12 pm–4 pm", "slow-day line with hours");
  eq(offerLine("win_back", { percent: 15, until: "2026-12-27" }, "hinglish"), "aapke agle visit par 15% off, 27 Dec tak", "Hinglish win-back");
  ok(offerLine("cross_sell", { percent: 30, until: "2026-12-27", service: "Haircut", addOn: "Beard trim" }, "bn").includes("৩০") || offerLine("cross_sell", { percent: 30, until: "2026-12-27", service: "Haircut", addOn: "Beard trim" }, "bn").includes("30%"), "Bengali add-on line");
  const lines = (["win_back", "second_visit", "slow_day", "cross_sell", "revive_service", "festival", "gold_thanks", "prepaid_pack"] as const).flatMap((t) =>
    (["en", "hi", "hinglish", "bn"] as const).map((l) => offerLine(t, { percent: 15, until: "2026-12-27", service: "Haircut", addOn: "Beard trim", weekday: 2, combo: ["Facial", "Hair spa"], comboPrice: 1290, save: 210, momentName: "Christmas & New Year", packSize: 5 }, l))
  );
  ok(lines.every((l) => l.length > 10 && l.length <= 160), "every offer line fits the template slot (≤160 chars)");
  ok(lines.every((l) => !/undefined|null|NaN/.test(l)), "no undefined/NaN in any line");
}

{
  // Discreet parlour: waxing never named.
  const disc = planOffers(input({ discreet: true, services: services.map((s) => (s.name === "Facial" ? { ...s, discreet: true } : s)) }));
  const rv = disc.plans.find((p) => p.type === "revive_service");
  if (rv) ok(!rv.offerText.includes("Facial"), "discreet mode: the service isn't named in the message");
}

{
  // Owner picks another discount.
  const wb = byType("win_back");
  if (wb && wb.options.length > 1) {
    const other = wb.options.find((o) => !o.recommended)!;
    const re = withPercent(wb, other.percent, "en");
    eq(re.mechanic.percent, other.percent, "picked discount applied");
    ok(re.offerText.includes(`${other.percent}%`), "line updated to the picked discount");
    eq(re.expected.net, other.expected.net, "expected ₹ follows the picked discount");
  }
}

/* --------------------------- Guards and helpers --------------------------- */

{
  const small = planOffers(input({ customers: insight.customers.slice(0, MIN_CUSTOMERS_FOR_OFFERS - 1) }));
  eq(small.enoughData, false, "too few customers → no offers yet");
  ok((small.notEnoughReason ?? "").includes(String(MIN_CUSTOMERS_FOR_OFFERS)), "says how many customers it needs");
  const noConsent = insight.customers.find((c) => c.customer.id === "noconsent")!;
  eq(reachable(noConsent, TODAY), false, "no consent → not reachable");
  const recent = insight.customers.find((c) => c.customer.id === "recent")!;
  eq(reachable(recent, TODAY), false, "messaged 3 days ago → not reachable");
  const dnr = { ...insight.customers.find((c) => c.customer.id === "slip0")!, override: { kind: "do_not_remind" as const, until: null } };
  eq(reachable(dnr, TODAY), false, "owner said don't remind → not reachable");
  ok(comingAnyway({ ...dnr, returnThisWeek: 0.7, status: "due" }), "due and 70% this week → coming anyway");
}

{
  const ids = Array.from({ length: 2000 }, (_, i) => `cust-${i}`);
  const held = ids.filter((id) => isHeldBackForOffer("win_back:2026-12-13", id, 20)).length;
  ok(held > 330 && held < 470, `about 20% held back (${held} of 2000)`);
  eq(isHeldBackForOffer("k", "a", 20), isHeldBackForOffer("k", "a", 20), "same answer every time");
  eq(ids.filter((id) => isHeldBackForOffer("k", id, 0)).length, 0, "0% → nobody held back");
}

{
  const worked = summarizeOfferResult({ offered: 80, offeredReturned: 30, heldBack: 20, heldReturned: 3, offeredSales: 9000, ended: true });
  eq(worked.verdict, "worked", "clear uplift → worked");
  ok(worked.text.includes("37%") || worked.text.includes("38%"), "result text quotes the offered return rate");
  eq(Math.round(worked.extraVisits ?? 0), 18, "extra visits = (37.5% − 15%) × 80");
  eq(summarizeOfferResult({ offered: 80, offeredReturned: 12, heldBack: 20, heldReturned: 3, offeredSales: 3000, ended: true }).verdict, "no_effect", "same as held back → no effect");
  eq(summarizeOfferResult({ offered: 5, offeredReturned: 2, heldBack: 1, heldReturned: 0, offeredSales: 500, ended: true }).verdict, "too_few", "tiny offer → too few to judge");
  eq(summarizeOfferResult({ offered: 80, offeredReturned: 20, heldBack: 20, heldReturned: 2, offeredSales: 5000, ended: false }).verdict, "too_early", "still running → too early");
}

{
  const adv = priceAdvice([
    { key: "haircut", label: "Haircut", last90: 50, prior90: 60, change: -0.17, trend: "steady", bringsBack: null, firstTimers: 0, priceChange: { from: 150, to: 200, on: "2026-10-01", visitsPerWeekBefore: 10, visitsPerWeekAfter: 7 } },
    { key: "facial", label: "Facial", last90: 30, prior90: 30, change: 0, trend: "steady", bringsBack: null, firstTimers: 0, priceChange: { from: 500, to: 600, on: "2026-10-01", visitsPerWeekBefore: 3, visitsPerWeekAfter: 3 } },
  ]);
  eq(adv.map((a) => a.kind), ["visits_fell", "accepted"], "price advice: fell vs accepted");
  ok(adv[0].text.includes("30%"), "says by how much visits fell");
}

/* ------------------------------ Accelio's brief ------------------------------ */

{
  const target = { target: 400000, done: 150000, pct: 37, remaining: 250000, daysLeft: 12, perDay: 20840, expectedByNow: 245000, status: "behind" as const, text: "Behind target", why: "" };
  const staffLoyalty = [
    { staff: "Raju", loyalCustomers: [{ id: "a", name: "Amit", monthlyValue: 300 }, { id: "b", name: "Rohit", monthlyValue: 250 }, { id: "c", name: "Vikram", monthlyValue: 400 }], monthlyValue: 950, inactive: false, awayDays: 21, atRisk: true },
  ];
  const busy = { enough: true, reason: null, weeks: 8, totalBills: 900, openFrom: 9, openTo: 21, grid: [], peak: 6, busiest: null, quietSlots: [], quietestDay: { weekday: 2, billsPerWeek: 9, vsAveragePct: 45 }, closedDays: [] };
  const brief = brainBrief({ today: TODAY, insight: { ...insight, staffLoyalty }, offers: result, target, busy });
  ok(brief.actions.length >= 4 && brief.actions.length <= 6, `4-6 actions (got ${brief.actions.length})`);
  ok(brief.actions.every((a, i, arr) => i === 0 || arr[i - 1].score >= a.score), "ranked by score");
  ok(brief.actions.some((a) => a.kind === "offer" && a.href.startsWith("/offers#")), "top offers link to the offer");
  ok(brief.actions.some((a) => a.kind === "staff" && a.title.includes("Raju")), "staff whose regulars drift (21 days away)");
  ok(brief.actions.some((a) => a.kind === "target" && a.why.join(" ").includes("₹20,840")), "target gap with ₹ per day");
  ok(brief.actions.every((a) => a.why.length >= 1 && a.cta.length > 0 && a.titleHi.length > 0), "every action explains itself, in Hindi too");
  eq(brief.totalImpact, brief.actions.reduce((s, a) => s + Math.max(0, a.impact ?? 0), 0), "total = priced actions");
  ok(brief.headline.includes("₹"), "headline gives the ₹ to win");
  ok(/[\u0900-\u097F]/.test(brief.headlineHi), "Hindi headline");
  ok(!brief.actions.some((a) => a.kind === "quiet_day") || !result.plans.some((p) => p.type === "slow_day"), "no quiet-day nudge when a slow-day offer covers it");

  const mgr = brainBrief({ today: TODAY, insight: { ...insight, staffLoyalty }, offers: result, target, busy, role: "manager" });
  ok(!mgr.actions.some((a) => a.kind === "staff" || a.kind === "target" || a.kind === "price" || a.kind === "quiet_day"), "managers don't see owner-only money and staff actions");

  const noSlow = brainBrief({ today: TODAY, insight, offers: { ...result, plans: result.plans.filter((p) => p.type !== "slow_day") }, target: null, busy });
  ok(noSlow.actions.some((a) => a.kind === "quiet_day" && a.title.includes("Tuesday")), "quiet Tuesday suggested when no slow-day offer");

  const ahead = brainBrief({ today: TODAY, insight, offers: result, target: { ...target, status: "ahead" }, busy: null });
  ok(ahead.watch.some((w) => w.includes("Ahead")), "ahead of target goes to good news");
  ok(!ahead.actions.some((a) => a.kind === "target"), "…not to actions");

  const empty = brainBrief({ today: TODAY, insight: { ...insight, customers: insight.customers.slice(0, 5), remindToday: [], expectedGainToday: 0, staffLoyalty: [] }, offers: planOffers(input({ customers: insight.customers.slice(0, 5) })), target: null, busy: null });
  eq(empty.actions[0]?.kind, "data", "too little history: first action is billing every customer by phone");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
