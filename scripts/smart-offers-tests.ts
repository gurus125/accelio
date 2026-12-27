/**
 * Smart offers planner. A made-up unisex salon (about 120 customers, 10
 * months of bills) goes through the real analysis engine, then the
 * planner. Run with `npm test`.
 */
import { sampleSalon } from "@/lib/offers/sample-salon";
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
  upliftRange,
  evidenceWeight,
  typeFactor,
  withPercent,
  MIN_CUSTOMERS_FOR_OFFERS,
  type PlannerInput,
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
const { insight, services } = sampleSalon(NOW);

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
    ok(wb.guardrails.some((g) => g.includes("gold regular")), "win-back says gold regulars were left out");
    ok(wb.guardrails.some((g) => g.includes("comes for offers")), "win-back says deal-seekers were left out");
    ok(wb.customerIds.some((id) => id.startsWith("slip")), "slipping regulars are in it");
    ok([10, 15, 20, 25].includes(wb.mechanic.percent), "discount from the ladder");
    ok(wb.offerText.includes(`${wb.mechanic.percent}%`), "offer line names the discount");
    ok(wb.options.filter((o) => o.recommended).length === 1, "exactly one recommended discount");
    ok(wb.why.length >= 2, "explains why with the salon's own numbers");
    ok(wb.guardrails.some((g) => g.includes("20%")), "mentions the hold-back group");
    eq(wb.expected.messaged, Math.round(wb.customerIds.length * 0.8), "20% held back from the messaged count");
    const m = wb.audience.match(/^(\d+) .*\((\d+) slipping, (\d+) probably lost\)/);
    ok(!!m && Number(m[1]) === wb.customerIds.length && Number(m[2]) + Number(m[3]) === wb.customerIds.length, `audience line matches the final list (${wb.audience})`);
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
  const goldIds = new Set(insight.customers.filter((c) => c.segment === "gold").map((c) => c.customer.id));
  const discountTypes = ["win_back", "slow_day", "revive_service", "festival"];
  ok(result.plans.filter((p) => discountTypes.includes(p.type)).every((p) => p.customerIds.every((id) => !goldIds.has(id))), "gold regulars never get a discount offer");
  const gt = result.plans.find((p) => p.type === "gold_thanks");
  ok(!!gt && gt.mechanic.kind === "gift" && gt.customerIds.every((id) => goldIds.has(id)), "drifting gold regulars get the thank-you gift");
}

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

  // The ₹ of a result is counted the way the plan was: after the discount that went to people coming anyway, and the messages.
  const net = summarizeOfferResult({ offered: 80, offeredReturned: 30, heldBack: 20, heldReturned: 3, offeredSales: 9000, ended: true, discountPercent: 20, messageCost: 1 });
  eq(net.extraSales, 5400, "18 extra visits × ₹300 paid");
  eq(net.discountToAnyway, 720, "12 would have come anyway; 8 in 10 used the 20% (₹75 each on a ₹300 bill)");
  eq(net.messageCost, 80, "80 messages at ₹1");
  eq(net.net, 4600, "kept = 5,400 − 720 − 80");
  ok(net.sure && (net.upliftLow ?? 0) > 0, "big enough groups: sure");
  ok(net.text.includes("₹4,600 kept") && net.text.includes("₹720 of discount"), `the text shows what was kept (${net.text})`);
  eq(worked.discountToAnyway, 0, "no discount given: no discount cost counted");

  // 12 of 40 came back vs 0 of 3 kept aside: it used to say "Worked". Three people prove nothing.
  const thin = summarizeOfferResult({ offered: 40, offeredReturned: 12, heldBack: 3, heldReturned: 0, offeredSales: 3600, ended: true, discountPercent: 15 });
  eq(thin.verdict, "unclear", "0 of 3 kept aside is not proof: promising, not proven");
  ok(!thin.sure && (thin.upliftLow ?? 0) <= 0, "the likely range still includes no effect");
  ok(thin.text.includes("0 of 3") && thin.text.includes("counts for little"), `and the text says why (${thin.text})`);

  // A big discount to people who were coming anyway can cost more than the extra visits bring.
  const leak = summarizeOfferResult({ offered: 200, offeredReturned: 120, heldBack: 100, heldReturned: 50, offeredSales: 24000, ended: true, discountPercent: 40 });
  eq(leak.verdict, "cost_more", "60% vs 50%, at 40% off: brought people but cost more");
  ok((leak.net ?? 0) < 0 && (leak.discountToAnyway ?? 0) > (leak.extraSales ?? 0), `the discount to people coming anyway (₹${leak.discountToAnyway}) is more than the extra sales (₹${leak.extraSales})`);
  ok(leak.text.includes("smaller discount"), "and it says what to do");
  const cheap = summarizeOfferResult({ offered: 200, offeredReturned: 120, heldBack: 100, heldReturned: 50, offeredSales: 24000, ended: true, discountPercent: 10 });
  eq(cheap.verdict, "worked", "the same result at 10% off left money");

  // The cost of an offer is counted the way its plan counted it. An add-on offer gives nothing away to people coming anyway.
  const addOn = summarizeOfferResult({ offered: 100, offeredReturned: 60, heldBack: 25, heldReturned: 10, offeredSales: 24000, ended: true, discountPercent: 40, offerType: "cross_sell", planned: { comingAnyway: 40, extraVisits: 14, discountCost: 0 } });
  eq([addOn.verdict, addOn.discountToAnyway], ["worked", 0], "add-on at 40% off the add-on: no whole-bill discount charged (it read 'cost more than it earned' with ₹8,533 of discount)");
  ok((addOn.net ?? 0) > 7000 && !addOn.text.includes("discount to customers"), `kept about ₹7,900 (${addOn.net})`);
  const wholeBill = summarizeOfferResult({ offered: 100, offeredReturned: 60, heldBack: 25, heldReturned: 10, offeredSales: 24000, ended: true, discountPercent: 40, offerType: "win_back" });
  eq([wholeBill.verdict, wholeBill.discountToAnyway], ["cost_more", 8533], "the same numbers for 40% off the whole bill do cost more");
  // A festival combo, a thank-you gift and a prepaid pack use the plan's own cost per customer.
  const combo = summarizeOfferResult({ offered: 100, offeredReturned: 60, heldBack: 25, heldReturned: 10, offeredSales: 24000, ended: true, discountPercent: 15, offerType: "festival", planned: { comingAnyway: 50, extraVisits: 10, discountCost: 1000 } });
  eq(combo.discountToAnyway, 800, "combo: 40 came anyway × the plan's ₹20 per customer coming anyway");
  ok(combo.text.includes("combo discount"), "and the text names it");
  const gift = summarizeOfferResult({ offered: 100, offeredReturned: 60, heldBack: 25, heldReturned: 10, offeredSales: 24000, ended: true, discountPercent: 0, offerType: "gold_thanks", planned: { comingAnyway: 40, extraVisits: 10, discountCost: 2500 } });
  eq(gift.discountToAnyway, 3000, "gift: 60 came × the plan's ₹50 per gift");
  ok(gift.text.includes("of gifts"), "and the text says gifts");
  const pack = summarizeOfferResult({ offered: 100, offeredReturned: 60, heldBack: 25, heldReturned: 10, offeredSales: 24000, ended: true, discountPercent: 20, offerType: "prepaid_pack", planned: { comingAnyway: 40, extraVisits: 10, discountCost: 4000 } });
  eq(pack.discountToAnyway, 8000, "pack: 20 extra takers × the plan's ₹400 free session each");
  eq(summarizeOfferResult({ offered: 100, offeredReturned: 60, heldBack: 25, heldReturned: 10, offeredSales: 24000, ended: true, discountPercent: 15, offerType: "festival" }).discountToAnyway, 0, "no plan stored: no cost invented");

  // A result with a tiny kept-aside group counts for little when the next offer is planned.
  eq(Math.round(evidenceWeight(80, 20)), 80, "an 80/20 split counts as its 80 offered (as before)");
  eq(Math.round(evidenceWeight(100, 5)), 24, "100 offered against 5 kept aside counts as 24");
  eq(evidenceWeight(50, 0), 0, "nobody kept aside: no evidence");
  const lucky = typeFactor("win_back", [{ type: "win_back", discountPercent: 15, offered: 100, offeredReturned: 40, heldBack: 5, heldReturned: 0 }], null);
  const solid = typeFactor("win_back", [{ type: "win_back", discountPercent: 15, offered: 100, offeredReturned: 40, heldBack: 25, heldReturned: 0 }], null);
  ok(Math.abs(lucky.factor - 1) < Math.abs(solid.factor - 1), `40% vs 0 of 5 moves the estimate less than 40% vs 0 of 25 (${lucky.factor.toFixed(2)} vs ${solid.factor.toFixed(2)})`);
  const noisy = typeFactor("win_back", [{ type: "win_back", discountPercent: 15, offered: 100, offeredReturned: 30, heldBack: 5, heldReturned: 1 }], null);
  ok(!noisy.measured && solid.measured, "30% vs 1 of 5 is not treated as measured (so no tighter ₹ range or higher confidence); 40% vs 0 of 25 is");
  ok((noisy.evidence ?? "").includes("only 5 kept aside"), `the evidence line says why (${noisy.evidence})`);

  const r = upliftRange(30, 80, 3, 20);
  ok(r.low > 0 && r.high < 0.4 && r.low < 0.225 && r.high > 0.225, "the range sits around the measured 22.5 points");
  ok(upliftRange(12, 40, 0, 3).low < 0, "a tiny kept-aside group gives a wide range");
  ok(upliftRange(300, 1000, 150, 1000).low > 0.1, "big groups give a tight one");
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
