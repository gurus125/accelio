/**
 * One engine, stored insights, data check and accuracy test. `npm test`.
 */
import assert from "node:assert/strict";
import { analyzeBusiness } from "../src/lib/intelligence/business";
import { analyzeCustomer, refreshOutreach, type IntelContext, type IntelCustomer, type IntelVisit } from "../src/lib/intelligence/engine";
import { applyServiceAliases, checkDataQuality, findNameVariants, nameFingerprint, suggestKnownService } from "../src/lib/intelligence/data-quality";
import { describeBacktest, predictedWindow, runBacktest } from "../src/lib/intelligence/backtest";
import { emptyInsight, fromInsightRow, insightConfidence, rebuildBusinessInsight, toInsightRow, toSnapshotRow } from "../src/lib/intelligence/cache";
import { weekOverWeek } from "../src/lib/intelligence/trends";
import { opportunitiesFromInsights, opportunityFromInsight } from "../src/lib/opportunities/calculate";
import { generateDemoSalon } from "../src/lib/demo/generate";
import { matchService } from "../src/lib/intelligence/knowledge";

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}`, err);
  }
}

const NOW = new Date("2026-11-29T12:00:00Z");
const ctx: IntelContext = { now: NOW, timeZone: "Asia/Kolkata", salonType: "unisex" };
const daysAgo = (n: number, hourUtc = 9) => {
  const d = new Date(NOW.getTime() - n * 86400000);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
};
const customer = (id: string, over: Partial<IntelCustomer> = {}): IntelCustomer => ({
  id,
  name: `Customer ${id}`,
  phone: "+919800000000",
  gender: "male",
  canMessage: true,
  lastMessagedAt: null,
  ...over,
});
const visit = (customerId: string, ago: number, service: string | null = "Haircut", amount = 300, hour = 9): IntelVisit => ({
  customerId,
  at: daysAgo(ago, hour),
  service,
  amount,
  billId: null,
  staff: null,
});

/* ----------------------------- Opportunities ---------------------------- */

test("an overdue regular becomes a service reminder with the engine's reasons", () => {
  const visits = [100, 72, 44].map((a) => visit("a", a));
  const insight = analyzeCustomer({ customer: customer("a"), visits, ctx, learned: new Map() });
  const o = opportunityFromInsight(insight);
  assert.ok(o);
  assert.equal(o.type, "service_reminder");
  assert.equal(o.service, "Haircut");
  assert.ok(o.explanation.includes("days"));
  assert.equal(o.customerCanMessage, true);
});

test("a customer not due yet has no opportunity; ranking puts bigger gains first", () => {
  const notDue = analyzeCustomer({ customer: customer("b"), visits: [60, 32, 4].map((a) => visit("b", a)), ctx, learned: new Map() });
  assert.equal(opportunityFromInsight(notDue), null);
  const cheap = analyzeCustomer({ customer: customer("c"), visits: [100, 72, 44].map((a) => visit("c", a, "Haircut", 100)), ctx, learned: new Map() });
  const dear = analyzeCustomer({ customer: customer("d"), visits: [100, 72, 44].map((a) => visit("d", a, "Haircut", 900)), ctx, learned: new Map() });
  const list = opportunitiesFromInsights([cheap, dear, notDue]);
  assert.deepEqual(list.map((o) => o.customerId), ["d", "c"]);
});

test("discreet services are never named in the title", () => {
  const visits = [80, 55, 30].map((a) => visit("w", a, "Bikini wax", 600));
  const insight = analyzeCustomer({ customer: customer("w", { gender: "female" }), visits, ctx, learned: new Map() });
  const o = opportunityFromInsight(insight);
  if (o && o.type === "service_reminder") assert.ok(!/bikini/i.test(o.title));
});

/* ------------------------------- Outreach -------------------------------- */

test("refreshOutreach re-checks consent and cooldown on a stored insight", () => {
  const visits = [100, 72, 44].map((a) => visit("e", a));
  const insight = analyzeCustomer({ customer: customer("e"), visits, ctx, learned: new Map() });
  assert.equal(insight.canRemindNow, true);
  const optedOut = refreshOutreach(insight, customer("e", { canMessage: false }), ctx);
  assert.equal(optedOut.canRemindNow, false);
  assert.equal(optedOut.reminderGain, 0);
  assert.ok(optedOut.reminderPotential > 0);
  const messaged = refreshOutreach(insight, customer("e", { lastMessagedAt: daysAgo(2) }), ctx);
  assert.match(messaged.blockedReason ?? "", /Messaged 2 days ago/);
  const back = refreshOutreach(optedOut, customer("e"), ctx);
  assert.equal(back.canRemindNow, true);
});

/* -------------------------------- Cache ---------------------------------- */

test("stored rows round-trip to the same insight", () => {
  const visits = [100, 72, 44].map((a) => visit("f", a));
  const insight = analyzeCustomer({ customer: customer("f"), visits, ctx, learned: new Map() });
  const row = toInsightRow("biz", insight, NOW.toISOString());
  assert.equal(row.customer_id, "f");
  assert.equal(row.status, insight.status);
  assert.ok(row.next_due_from && row.next_due_to && row.next_due_from <= row.next_due_to);
  assert.equal("customer" in row.detail, false);
  const json = JSON.parse(JSON.stringify(row));
  const back = fromInsightRow(json, customer("f"), ctx);
  assert.equal(back.status, insight.status);
  assert.equal(back.daysSince, insight.daysSince);
  assert.equal(back.cycle?.days, insight.cycle?.days);
  assert.equal(back.canRemindNow, insight.canRemindNow);
  assert.equal(Math.round(back.reminderGain), Math.round(insight.reminderGain));
});

test("rebuilding a business insight from stored rows matches the live one", () => {
  const demo = generateDemoSalon(150, NOW, 7);
  const customers = demo.customers.map((c) => customer(c.key, { gender: c.gender, canMessage: c.whatsappConsent }));
  const visits = demo.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff }));
  const live = analyzeBusiness({ customers, visits, ctx });
  const snapshot = JSON.parse(JSON.stringify(toSnapshotRow("biz", "2026-11-29", live, NOW.toISOString())));
  const rows = live.customers.filter((c) => c.occasions > 0).map((c) => JSON.parse(JSON.stringify(toInsightRow("biz", c, NOW.toISOString()))));
  const byId = new Map(rows.map((r) => [r.customer_id, r]));
  const rebuilt = rebuildBusinessInsight(
    customers.map((c) => (byId.has(c.id) ? fromInsightRow(byId.get(c.id), c, ctx) : emptyInsight(c))),
    snapshot.summary
  );
  assert.deepEqual(rebuilt.statusCounts, live.statusCounts);
  assert.equal(Math.round(rebuilt.monthlyAtRisk), Math.round(live.monthlyAtRisk));
  assert.deepEqual(rebuilt.remindToday.map((c) => c.customer.id), live.remindToday.map((c) => c.customer.id));
  assert.equal(rebuilt.pulse.daySales, live.pulse.daySales);
});

test("confidence: one visit is thin, a long steady history is high", () => {
  const one = analyzeCustomer({ customer: customer("g"), visits: [visit("g", 20)], ctx, learned: new Map() });
  assert.equal(insightConfidence(one), "thin");
  const many = analyzeCustomer({ customer: customer("h"), visits: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => visit("h", 10 + i * 28)), ctx, learned: new Map() });
  assert.equal(insightConfidence(many), "high");
  assert.equal(insightConfidence(many, ["import_date"]), "thin");
});

/* ------------------------------ Data check ------------------------------- */

test("spots the same service under different names", () => {
  assert.equal(nameFingerprint("Hair-cut"), nameFingerprint("haircuts"));
  const groups = findNameVariants(new Map([["Haircut", 40], ["hair cut", 5], ["Hair-cut", 2], ["Facial", 10], ["Faical", 1], ["Spa", 3]]));
  const hair = groups.find((g) => g.keep === "Haircut");
  assert.ok(hair);
  assert.deepEqual(hair.variants.map((v) => v.name).sort(), ["Hair-cut", "hair cut"].sort());
  assert.ok(groups.find((g) => g.keep === "Facial" && g.variants.some((v) => v.name === "Faical")));
  assert.equal(groups.some((g) => g.keep === "Spa" || g.variants.some((v) => v.name === "Spa")), false);
});

test("suggests a known service for a typo, and aliases rewrite visits", () => {
  assert.ok(suggestKnownService("Threding"));
  const visits = applyServiceAliases([visit("i", 3, "RICA FL")], { "rica fl": "Waxing" });
  assert.equal(visits[0].service, "Waxing");
});

test("every known service label is recognised (so aliases to it work)", () => {
  for (const label of ["Haircut", "Facial", "Beard trim", "Hair colour", "Threading", "Waxing"]) assert.ok(matchService(label), label);
});

test("finds double entries, one-date imports and thin customers", () => {
  const visits: IntelVisit[] = [
    { ...visit("j", 5), at: "2026-11-24T09:00:00Z" },
    { ...visit("j", 5), at: "2026-11-24T09:04:00Z" },
    ...Array.from({ length: 30 }, (_, i) => ({ ...visit(`k${i}`, 0), at: "2026-11-01T06:00:00Z" })),
    ...Array.from({ length: 10 }, (_, i) => visit(`m${i}`, 10 + i)),
  ];
  const r = checkDataQuality({ visits, timeZone: "Asia/Kolkata" });
  assert.equal(r.duplicates.length, 1);
  assert.equal(r.duplicates[0].customerId, "j");
  assert.ok(r.sameDateImport);
  assert.equal(r.sameDateImport.date, "2026-11-01");
  assert.ok(r.customerFlags.get("k0")?.includes("import_date"));
  assert.ok(r.customerFlags.get("j")?.includes("possible_duplicate"));
  assert.ok(r.thinCustomers >= 40);
  assert.ok(r.score < 85);
});

test("clean demo data scores well", () => {
  const demo = generateDemoSalon(200, NOW, 3);
  const r = checkDataQuality({
    visits: demo.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff })),
    timeZone: "Asia/Kolkata",
  });
  assert.equal(r.sameDateImport, null);
  assert.ok(r.score >= 70, `score ${r.score}`);
});

/* ------------------------------- Backtest -------------------------------- */

test("backtest on a simulated salon: real skill, sensible coverage", () => {
  const demo = generateDemoSalon(600, NOW, 11);
  const customers = demo.customers.map((c) => customer(c.key, { gender: c.gender, canMessage: c.whatsappConsent }));
  const visits = demo.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff }));
  const r = runBacktest({ customers, visits, ctx });
  assert.equal(r.enoughData, true);
  assert.ok((r.auc ?? 0) > 0.75, `auc ${r.auc}`);
  assert.ok((r.brier ?? 1) < 0.2, `brier ${r.brier}`);
  assert.ok((r.dateHitRate ?? 0) > 0.4, `hit ${r.dateHitRate}`);
  assert.ok((r.rangeCoverage ?? 0) > 0.5, `coverage ${r.rangeCoverage}`);
  assert.ok(r.calibration.length >= 3);
  assert.match(describeBacktest(r), /within ±5 days/);
});

test("backtest never peeks: a visit after the cutoff doesn't change the prediction", () => {
  const visits = [200, 172, 144, 116, 88].map((a) => visit("n", a));
  const withFuture = [...visits, visit("n", 30)];
  const customers = [customer("n")];
  const a = runBacktest({ customers, visits, ctx });
  const b = runBacktest({ customers, visits: withFuture, ctx });
  assert.equal(a.customersScored, b.customersScored);
  assert.equal(a.returned, 0);
  assert.equal(b.returned, 1);
});

test("predicted window is ordered low <= date <= high", () => {
  const insight = analyzeCustomer({ customer: customer("o"), visits: [90, 60, 30].map((a) => visit("o", a)), ctx, learned: new Map() });
  const w = predictedWindow(insight);
  assert.ok(w && w.low <= w.date && w.date <= w.high);
});

test("too little data says so plainly", () => {
  const r = runBacktest({ customers: [customer("p")], visits: [visit("p", 100), visit("p", 70)], ctx });
  assert.equal(r.enoughData, false);
  assert.match(describeBacktest(r), /Not enough history/);
});

/* -------------------------------- Trends --------------------------------- */

test("week over week compares the newest snapshot with ~7 days before", () => {
  const snap = (day: string, slipping: number, risk: number, retention: number) => ({
    day,
    status_counts: { early: 0, due_soon: 0, due: 0, overdue: 0, slipping, lost: 0 },
    monthly_at_risk: risk,
    retention_score: retention,
  });
  const lines = weekOverWeek([snap("2026-11-29", 9, 4000, 0.81), snap("2026-11-25", 11, 4500, 0.8), snap("2026-11-22", 14, 5200, 0.78)]);
  assert.ok(lines);
  assert.equal(lines[0].lastWeek, "14");
  assert.equal(lines[0].thisWeek, "9");
  assert.equal(lines[0].better, true);
  assert.equal(lines[2].better, true);
  assert.equal(weekOverWeek([snap("2026-11-29", 9, 4000, 0.8)]), null);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
