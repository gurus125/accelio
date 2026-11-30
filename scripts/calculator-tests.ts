/**
 * "₹ you're losing" calculator, example salon story and the dashboard's
 * real number. `npm test`.
 */
import assert from "node:assert/strict";
import { EXAMPLE_PARLOUR, estimateRegulars, exampleStory, quickLosing, shareText } from "../src/lib/proof/calculator";
import { realNumber, DAYS_FOR_REAL_NUMBER } from "../src/lib/proof/real-number";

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

test("300 regulars at ₹300: about ₹19,000 a month walks away", () => {
  const r = quickLosing({ customersPerDay: 25, averageBill: 300, regulars: 300, salonType: "unisex" });
  assert.equal(r.lostPerYear, 60);
  assert.equal(r.monthlyLoss, 18000);
  assert.equal(r.yearlyLoss, 216000);
  assert.equal(r.recoverable, 4500);
  assert.equal(r.steps.length, 5);
  assert.ok(r.steps.every((s) => s.value.length > 0));
});

test("'not sure' regulars are estimated from customers a day", () => {
  const r = quickLosing({ customersPerDay: 20, averageBill: 300, regulars: null });
  assert.equal(r.regularsEstimated, true);
  assert.equal(r.regulars, estimateRegulars(20));
  assert.ok(r.regulars > 300 && r.regulars < 600, String(r.regulars));
});

test("silly inputs are clamped, never negative", () => {
  const r = quickLosing({ customersPerDay: -5, averageBill: 0, regulars: 0 });
  assert.ok(r.monthlyLoss >= 0 && r.regulars >= 10);
  const big = quickLosing({ customersPerDay: 99999, averageBill: 999999, regulars: 999999 });
  assert.ok(big.regulars <= 20000);
});

test("share text mentions the numbers and the link", () => {
  const t = shareText(quickLosing({ customersPerDay: 25, averageBill: 300, regulars: 300 }), "https://x.test/check");
  assert.match(t, /₹18,000 a month/);
  assert.match(t, /estimated/);
  assert.match(t, /https:\/\/x\.test\/check/);
});

test("example story: with reminders always keeps more regulars, gap grows", () => {
  const s = exampleStory(EXAMPLE_PARLOUR);
  assert.equal(s.length, 6);
  assert.ok(s.every((m) => m.with > m.without || m.month === 1));
  assert.ok(s[5].with - s[5].without > s[0].with - s[0].without);
  assert.ok(s[5].without < (EXAMPLE_PARLOUR.regulars as number));
});

test("dashboard switches to the real number after 2 weeks of bills", () => {
  const day = (visits: number) => ({ date: "2026-11-01", sales: visits * 300, visits, newCustomers: 0 });
  const early = realNumber([...Array(110).fill(day(0)), ...Array(10).fill(day(5))], []);
  assert.equal(early.ready, false);
  assert.equal(early.daysSoFar, 10);
  const ready = realNumber([...Array(100).fill(day(0)), ...Array(20).fill(day(5))], [
    { occasions: 4, status: "overdue", monthlyAtRisk: 320 },
    { occasions: 3, status: "slipping", monthlyAtRisk: 500 },
    { occasions: 1, status: "overdue", monthlyAtRisk: 999 },
    { occasions: 5, status: "due", monthlyAtRisk: 0 },
  ]);
  assert.equal(ready.ready, true);
  assert.equal(ready.daysSoFar, DAYS_FOR_REAL_NUMBER);
  assert.equal(ready.overdueRegulars, 2);
  assert.equal(ready.monthlyAtRisk, 820);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
