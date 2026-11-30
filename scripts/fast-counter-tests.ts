import assert from "node:assert/strict";
import { fillSplit, isValidUpiId, splitProblem, upiPayLink } from "../src/lib/counter/payment";
import { mergeCustomers, needsFullRefresh, parseIndex, removeCustomer, searchLocalCustomers, type LocalCustomer } from "../src/lib/counter/local-search";
import { isBillPaymentMode, PAYMENT_MODE_LABELS } from "../src/lib/counter/bill";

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

test("split: must add up and use two ways of paying", () => {
  assert.equal(splitProblem({ cash: 400, upi: 600, card: 0 }, 1000), null);
  assert.equal(splitProblem({ cash: 0.1, upi: 0.2, card: 0 }, 0.3), null);
  assert.match(splitProblem({ cash: 400, upi: 500, card: 0 }, 1000)!, /100 still to collect/);
  assert.match(splitProblem({ cash: 400, upi: 700, card: 0 }, 1000)!, /100 more than the bill/);
  assert.match(splitProblem({ cash: 1000, upi: 0, card: 0 }, 1000)!, /at least two/);
  assert.match(splitProblem({ cash: -1, upi: 1001, card: 0 }, 1000)!, /negative/);
});

test("split: typing one part fills the rest", () => {
  assert.deepEqual(fillSplit({ cash: 1000, upi: 0, card: 0 }, "cash", 400, 1000), { cash: 400, upi: 600, card: 0 });
  assert.deepEqual(fillSplit({ cash: 400, upi: 600, card: 0 }, "upi", 500, 1000), { cash: 500, upi: 500, card: 0 });
  assert.deepEqual(fillSplit({ cash: 400, upi: 600, card: 0 }, "card", 100, 1000), { cash: 300, upi: 600, card: 100 });
  assert.deepEqual(fillSplit({ cash: 0, upi: 0, card: 0 }, "cash", 2000, 1000), { cash: 2000, upi: 0, card: 0 });
});

test("labels and modes", () => {
  assert.equal(isBillPaymentMode("split"), true);
  assert.equal(isBillPaymentMode("cheque"), false);
  assert.ok(PAYMENT_MODE_LABELS.split.length > 0);
});

test("UPI id and pay link", () => {
  assert.equal(isValidUpiId("stylepoint@okaxis"), true);
  assert.equal(isValidUpiId("98300.12345@ybl"), true);
  assert.equal(isValidUpiId("stylepoint"), false);
  assert.equal(isValidUpiId("a b@ok"), false);
  const link = upiPayLink({ upiId: "stylepoint@okaxis", payeeName: "Style Point", amount: 499.5, note: "Bill for Rahul" });
  assert.ok(link.startsWith("upi://pay?"));
  const q = new URLSearchParams(link.slice("upi://pay?".length));
  assert.equal(q.get("pa"), "stylepoint@okaxis");
  assert.equal(q.get("pn"), "Style Point");
  assert.equal(q.get("am"), "499.50");
  assert.equal(q.get("cu"), "INR");
  assert.ok(!link.includes("+"), "spaces as %20 for UPI apps");
});

const people: LocalCustomer[] = [
  { i: "1", n: "Rahul Das", p: "+919830012345", u: "2026-11-01T00:00:00Z" },
  { i: "2", n: "Rahul Sen", p: "+919831112222", u: "2026-11-20T00:00:00Z" },
  { i: "3", n: "Priya Rahulkar", p: "+919007712345", u: "2026-11-25T00:00:00Z" },
  { i: "4", n: "Ananya Ghosh", p: "+916290012345", u: "2026-10-01T00:00:00Z" },
];

test("local search: name, best match first, recent first", () => {
  assert.deepEqual(searchLocalCustomers(people, "rahul").map((c) => c.i), ["2", "1", "3"]);
  assert.deepEqual(searchLocalCustomers(people, "rahul das").map((c) => c.i), ["1"]);
  assert.deepEqual(searchLocalCustomers(people, "ghosh an").map((c) => c.i), ["4"]);
  assert.deepEqual(searchLocalCustomers(people, "r"), []);
});

test("local search: phone after 4 digits, start of number first", () => {
  assert.deepEqual(searchLocalCustomers(people, "9830").map((c) => c.i), ["1"]);
  assert.deepEqual(searchLocalCustomers(people, "12345").map((c) => c.i), ["3", "1", "4"]);
  assert.deepEqual(searchLocalCustomers(people, "+91 98311 12222").map((c) => c.i), ["2"]);
  assert.deepEqual(searchLocalCustomers(people, "983"), []);
});

test("local index: merge, remove, refresh, broken storage", () => {
  const merged = mergeCustomers(people, [{ i: "2", n: "Rahul Sen (new)", p: "+919831112222", u: "2026-11-30T00:00:00Z" }, { i: "5", n: "New", p: "+919800000000", u: "2026-11-30T00:00:00Z" }]);
  assert.equal(merged.length, 5);
  assert.equal(merged.find((c) => c.i === "2")!.n, "Rahul Sen (new)");
  assert.equal(removeCustomer(merged, "5").length, 4);
  assert.equal(needsFullRefresh({ customers: [], syncedAt: null, fullAt: null }), true);
  assert.equal(needsFullRefresh({ customers: [], syncedAt: null, fullAt: "2026-11-30T00:00:00Z" }, new Date("2026-11-30T10:00:00Z")), false);
  assert.equal(needsFullRefresh({ customers: [], syncedAt: null, fullAt: "2026-11-28T00:00:00Z" }, new Date("2026-11-30T10:00:00Z")), true);
  assert.deepEqual(parseIndex("not json").customers, []);
  assert.deepEqual(parseIndex(JSON.stringify({ customers: [{ i: 1 }, people[0]] })).customers, [people[0]]);
});

test("speed: searching 5,000 customers takes a few milliseconds", () => {
  const many: LocalCustomer[] = Array.from({ length: 5000 }, (_, k) => ({
    i: String(k),
    n: `${["Rahul", "Priya", "Amit", "Sneha", "Arjun", "Puja"][k % 6]} ${["Das", "Sen", "Ghosh", "Bose", "Roy"][k % 5]} ${k}`,
    p: `+9198${String(30000000 + k * 7).slice(0, 8)}`,
    u: new Date(Date.UTC(2026, 0, 1) + k * 60_000).toISOString(),
  }));
  const queries = ["rah", "priya bo", "9830", "12345", "sneha", "arjun roy", "4999"];
  const start = process.hrtime.bigint();
  const rounds = 20;
  for (let r = 0; r < rounds; r++) for (const q of queries) searchLocalCustomers(many, q);
  const perSearchMs = Number(process.hrtime.bigint() - start) / 1e6 / (rounds * queries.length);
  // A cheap Android phone is ~5-10x slower than this machine; 15 ms here still feels instant there.
  assert.ok(perSearchMs < 15, `search took ${perSearchMs.toFixed(2)} ms`);
});

console.log(`fast-counter-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
