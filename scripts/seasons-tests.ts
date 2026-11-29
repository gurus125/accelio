import assert from "node:assert/strict";
import { MOMENTS, findMoment, pickForMoment, upcomingMoments } from "../src/lib/intelligence/seasons";
import { getServiceKnowledge } from "../src/lib/intelligence/knowledge";
import { analyzeCustomer, type IntelCustomer } from "../src/lib/intelligence/engine";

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

test("calendar data is sane", () => {
  const keys = new Set<string>();
  for (const m of MOMENTS) {
    assert.ok(!keys.has(m.key), `duplicate ${m.key}`);
    keys.add(m.key);
    assert.match(m.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!Number.isNaN(Date.parse(m.date)), m.key);
    if (m.endDate) assert.ok(m.endDate >= m.date, m.key);
    assert.ok(m.leadDays >= 3 && m.leadDays <= 45, m.key);
    for (const s of m.services) assert.ok(getServiceKnowledge(s), `${m.key}: unknown service ${s}`);
    // Offer goes into the offer template's {{3}}: one line, not too long.
    assert.ok(!m.offer.includes("\n") && m.offer.length <= 160, `${m.key} offer`);
    assert.ok(m.shops.length > 0);
  }
});

test("upcoming moments from 29 Nov 2026", () => {
  const up = upcomingMoments("2026-11-29", "unisex", 60);
  const keys = up.map((m) => m.key);
  assert.ok(keys.includes("christmas_new_year_2026"));
  assert.ok(keys.includes("wedding_winter_2026"), "winter wedding season is on");
  assert.ok(!keys.includes("durga_puja_2026"), "past festivals are gone");
  // Sorted by how soon.
  for (let i = 1; i < up.length; i++) assert.ok(up[i - 1].daysUntil <= up[i].daysUntil);
  const xmas = up.find((m) => m.key === "christmas_new_year_2026")!;
  assert.equal(xmas.daysUntil, 26);
  assert.equal(xmas.startBy, "2026-12-11");
  assert.equal(xmas.phase, "plan");
  assert.equal(up.find((m) => m.key === "wedding_winter_2026")!.phase, "on");
  assert.equal(upcomingMoments("2026-12-15", "unisex", 60).find((m) => m.key === "christmas_new_year_2026")!.phase, "send");
});

test("shop type filters", () => {
  assert.ok(!upcomingMoments("2026-11-29", "salon", 60).some((m) => m.kind === "wedding_season"), "men's salons don't get bridal seasons");
  assert.ok(upcomingMoments("2027-05-25", "salon", 30).some((m) => m.key === "jamai_sasthi_2027"));
  assert.ok(!upcomingMoments("2027-05-25", "parlour", 30).some((m) => m.key === "jamai_sasthi_2027"));
  assert.equal(findMoment("nope"), null);
});

test("festival recipients: consented, still customers, right audience, best first", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const ctx = { now, timeZone: "Asia/Kolkata", salonType: "unisex" as const };
  const mk = (id: string, gender: IntelCustomer["gender"], canMessage: boolean, agos: number[], amount: number) =>
    analyzeCustomer({
      customer: { id, name: id, phone: "+919830012345", gender, canMessage, lastMessagedAt: null },
      visits: agos.map((a) => ({ customerId: id, at: new Date(now.getTime() - a * 86400000).toISOString(), service: "Facial", amount, billId: null, staff: null })),
      ctx,
      learned: new Map(),
    });
  const woman = mk("w", "female", true, [10, 40, 70], 900);
  const richWoman = mk("rw", "female", true, [10, 40, 70], 2000);
  const man = mk("m", "male", true, [10, 40, 70], 900);
  const noConsent = mk("nc", "female", false, [10, 40, 70], 900);
  const lost = mk("lost", "female", true, [400], 900);
  const wedding = findMoment("wedding_winter_2026")!;
  assert.deepEqual(pickForMoment([woman, man, noConsent, lost, richWoman], wedding).map((i) => i.customer.id), ["rw", "w"]);
  const xmas = findMoment("christmas_new_year_2026")!;
  assert.equal(pickForMoment([woman, man], xmas).length, 2);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
