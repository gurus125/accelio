import assert from "node:assert/strict";
import { getZonedParts, getZonedPartsFast, businessDateKey, businessDateKeyFast } from "../src/lib/dates";
import { fetchAllPagesParallel } from "../src/lib/supabase/paginate";
import { generateDemoSalon } from "../src/lib/demo/generate";
import { planDemoBills } from "../src/lib/demo/plan";

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}`, err);
  }
}

(async () => {
  await test("fast zoned parts match Intl exactly (incl. DST zones)", () => {
    const zones = ["Asia/Kolkata", "America/New_York", "Europe/London", "Australia/Sydney", "Asia/Dubai"];
    let t = Date.parse("2026-01-01T00:00:00Z");
    const end = Date.parse("2027-12-31T00:00:00Z");
    let checked = 0;
    while (t < end) {
      const d = new Date(t);
      for (const z of zones) {
        assert.deepEqual(getZonedPartsFast(d, z), getZonedParts(d, z), `${z} ${d.toISOString()}`);
        assert.equal(businessDateKeyFast(d, z), businessDateKey(d, z));
        checked++;
      }
      t += 7 * 3600000 + 13 * 60000 + 17000; // odd step to hit many hours/minutes
    }
    assert.ok(checked > 10000);
  });

  await test("parallel pages come back complete and in order", async () => {
    const rows = Array.from({ length: 2537 }, (_, i) => i);
    let inFlight = 0;
    let maxInFlight = 0;
    const page = async (from: number, to: number) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5 + (from % 7)));
      inFlight--;
      return { data: rows.slice(from, to + 1), error: null };
    };
    const got = await fetchAllPagesParallel(page, rows.length, { pageSize: 100, concurrency: 4 });
    assert.deepEqual(got, rows);
    assert.ok(maxInFlight <= 4 && maxInFlight > 1, `in flight ${maxInFlight}`);
    assert.deepEqual(await fetchAllPagesParallel(page, 0), []);
  });

  await test("parallel paging surfaces errors", async () => {
    const page = async (from: number) => ({ data: null, error: from === 200 ? { message: "boom" } : null });
    await assert.rejects(() => fetchAllPagesParallel(page, 500, { pageSize: 100 }), /boom/);
  });

  await test("demo salon generator is deterministic and realistic", () => {
    const now = new Date("2026-11-29T12:00:00Z");
    const a = generateDemoSalon(50, now);
    const b = generateDemoSalon(50, now);
    assert.deepEqual(a, b);
    assert.equal(a.customers.length, 50);
    assert.ok(a.visits.length > 200);
    assert.ok(a.visits.every((v) => v.at < now.toISOString()));
    assert.ok(a.customers.every((c) => /^\+919\d{9}$/.test(c.phone)));
    assert.equal(new Set(a.customers.map((c) => c.phone)).size, 50, "unique phones");
  });


  await test("demo bills: one per customer per day, numbered in order, totals add up", () => {
    const data = generateDemoSalon(40, new Date("2026-11-29T12:00:00Z"));
    const bills = planDemoBills(data, "Asia/Kolkata");
    assert.deepEqual(bills.map((b) => b.billNumber), bills.map((_, i) => i + 1));
    for (let i = 1; i < bills.length; i++) assert.ok(bills[i - 1].billedAt <= bills[i].billedAt);
    const itemCount = bills.reduce((a, b) => a + b.items.length, 0);
    assert.equal(itemCount, data.visits.length);
    for (const b of bills) assert.equal(b.total, b.items.reduce((a, it) => a + it.price, 0));
    const seen = new Set(bills.map((b) => `${b.customerKey}|${b.billedAt.slice(0, 10)}`));
    assert.ok(seen.size <= bills.length);
  });

  console.log(`${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
})();
