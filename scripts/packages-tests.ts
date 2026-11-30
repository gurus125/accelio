import assert from "node:assert/strict";
import { canUseMore, daysLeft, expiryOfferText, leftText, packageContents, packageProblem, packageSaving, sessionsLeft, type HeldPackage } from "../src/lib/packages/packages";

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

const facials = { name: "5 facials", price: 2500, validityDays: 180, items: [{ service_name: "Facial", sessions: 5 }] };

test("package rules", () => {
  assert.equal(packageProblem(facials), null);
  assert.match(packageProblem({ ...facials, name: " " })!, /name/);
  assert.match(packageProblem({ ...facials, items: [] })!, /at least one/);
  assert.match(packageProblem({ ...facials, items: [{ service_name: "Facial", sessions: 0 }] })!, /1 to 100/);
  assert.match(packageProblem({ ...facials, items: [{ service_name: "Facial", sessions: 2 }, { service_name: "facial", sessions: 1 }] })!, /only once/);
  assert.match(packageProblem({ ...facials, validityDays: 0 })!, /Valid/);
  assert.match(packageProblem({ ...facials, price: -1 })!, /price/);
});

test("contents and saving", () => {
  assert.equal(packageContents([{ service_name: "Haircut", sessions: 3 }, { service_name: "Beard trim", sessions: 3 }]), "3 × Haircut + 3 × Beard trim");
  const priceOf = (n: string) => ({ facial: 700, haircut: 200 } as Record<string, number>)[n.toLowerCase()] ?? null;
  assert.equal(packageSaving(2500, facials.items, priceOf), 1000);
  assert.equal(packageSaving(4000, facials.items, priceOf), null, "no saving shown when not cheaper");
  assert.equal(packageSaving(500, [{ service_name: "Unknown", sessions: 1 }], priceOf), null);
});

test("sessions left on the card", () => {
  const held: HeldPackage = { id: "p", name: "Combo", expiresAt: "2027-01-28T00:00:00Z", items: [{ serviceName: "Haircut", remaining: 2, total: 3 }, { serviceName: "Beard trim", remaining: 0, total: 3 }] };
  assert.equal(sessionsLeft(held), 2);
  assert.equal(leftText(held), "2 Haircut");
  assert.equal(canUseMore({ remaining: 2 }, 1), true);
  assert.equal(canUseMore({ remaining: 2 }, 2), false);
  assert.equal(daysLeft("2026-12-07T12:00:00Z", new Date("2026-11-30T12:00:00Z")), 7);
});

test("expiry reminder text (offer template slot)", () => {
  assert.equal(expiryOfferText("5 facials", 2, "28 Jan"), "your 5 facials package still has 2 sessions left. Use them before 28 Jan");
  assert.equal(expiryOfferText("5 facials", 1, "28 Jan"), "your 5 facials package still has 1 session left. Use it before 28 Jan");
});

console.log(`packages-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
