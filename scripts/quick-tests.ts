import assert from "node:assert/strict";
import { repeatLastVisitLines } from "../src/lib/counter/quick";
import { expectedToday } from "../src/lib/intelligence/expected";
import { analyzeCustomer } from "../src/lib/intelligence/engine";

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

test("repeat last visit keeps today's price, same staff, skips retired services", () => {
  const lines = repeatLastVisitLines(
    [
      { service_name: "Haircut", staff_name: "Rahul" },
      { service_name: "beard trim ", staff_name: "Old Staff" },
      { service_name: "Retired service", staff_name: null },
    ],
    [
      { id: "s1", name: "Haircut", price: 250 },
      { id: "s2", name: "Beard trim", price: 100 },
    ],
    [{ id: "st1", name: "Rahul" }]
  );
  assert.deepEqual(lines, [
    { serviceId: "s1", name: "Haircut", price: 250, staffId: "st1" },
    { serviceId: "s2", name: "Beard trim", price: 100, staffId: null },
  ]);
  assert.deepEqual(repeatLastVisitLines([], [], []), []);
});

test("expected today: due regulars, most likely first", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const ctx = { now, timeZone: "Asia/Kolkata", salonType: "salon" as const };
  const mk = (id: string, agos: number[]) =>
    analyzeCustomer({
      customer: { id, name: id, phone: "+919830012345", gender: "male", canMessage: true, lastMessagedAt: null },
      visits: agos.map((a) => ({ customerId: id, at: new Date(now.getTime() - a * 86400000).toISOString(), service: "Haircut", amount: 250, billId: null, staff: null })),
      ctx,
      learned: new Map(),
    });
  const due = mk("due", [28, 56, 84, 112]);
  const justCame = mk("fresh", [2, 30, 58]);
  const once = mk("once", [28]);
  const gone = mk("gone", [300, 328, 356]);
  const out = expectedToday([justCame, once, gone, due]);
  assert.deepEqual(out.map((e) => e.id), ["due"]);
  assert.match(out[0].hint, /Haircut/);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
