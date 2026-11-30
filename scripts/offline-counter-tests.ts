import assert from "node:assert/strict";
import { dueBills, enqueue, isNetworkFailure, isRetryableRefusal, markRetry, markSent, markStuck, offlineCard, parseQueue, pendingCount, setCustomerId, type QueuedBill } from "../src/lib/counter/offline-queue";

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

const bill = (ref: string, createdAt: string): Omit<QueuedBill, "attempts" | "nextTryAt" | "stuck"> => ({
  ref,
  createdAt,
  bill: { customerId: null, lines: [{ serviceId: null, name: "Haircut", unitPrice: 300, quantity: 1, staffId: null }], discount: null, paymentMode: "cash", clientRef: ref, billedAt: createdAt },
  label: "Guest",
  amount: 300,
});

test("queue: add once, oldest first, sent ones leave", () => {
  let q: QueuedBill[] = [];
  q = enqueue(q, bill("b", "2026-11-30T10:05:00Z"));
  q = enqueue(q, bill("a", "2026-11-30T10:00:00Z"));
  q = enqueue(q, bill("a", "2026-11-30T10:00:00Z"));
  assert.equal(q.length, 2);
  assert.deepEqual(dueBills(q).map((x) => x.ref), ["a", "b"]);
  q = markSent(q, "a");
  assert.deepEqual(q.map((x) => x.ref), ["b"]);
});

test("queue: network failure waits longer each time; Send now ignores the wait", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  let q = enqueue([], bill("a", "2026-11-30T09:59:00Z"));
  q = markRetry(q, "a", now);
  assert.equal(q[0].attempts, 1);
  assert.equal(q[0].nextTryAt, "2026-11-30T10:00:15.000Z");
  assert.equal(dueBills(q, new Date("2026-11-30T10:00:10Z")).length, 0);
  assert.equal(dueBills(q, new Date("2026-11-30T10:00:16Z")).length, 1);
  assert.equal(dueBills(q, new Date("2026-11-30T10:00:10Z"), true).length, 1);
  for (let i = 0; i < 10; i++) q = markRetry(q, "a", now);
  assert.equal(q[0].nextTryAt, "2026-11-30T10:05:00.000Z", "caps at 5 minutes");
});

test("queue: refused bills stop retrying and are counted for staff", () => {
  let q = enqueue(enqueue([], bill("a", "2026-11-30T10:00:00Z")), bill("b", "2026-11-30T10:01:00Z"));
  q = markStuck(q, "a", "Bills older than 7 days can't be added.");
  assert.deepEqual(dueBills(q, new Date(), true).map((x) => x.ref), ["b"]);
  assert.deepEqual(pendingCount(q), { waiting: 1, stuck: 1 });
});

test("queue: a customer added offline gets the real id before the bill is sent", () => {
  let q = enqueue([], { ...bill("a", "2026-11-30T10:00:00Z"), newCustomer: { name: "Riya", phone: "+919830012345", gender: "female", whatsappConsent: true } });
  q = setCustomerId(q, "a", "c-1");
  assert.equal(q[0].newCustomer, null);
  assert.equal(q[0].bill.customerId, "c-1");
  assert.equal(q[0].bill.clientRef, "a", "same id, so a resend is still one bill");
});

test("network failures vs real refusals", () => {
  assert.equal(isNetworkFailure(new TypeError("Failed to fetch")), true);
  assert.equal(isNetworkFailure(new TypeError("Load failed")), true);
  assert.equal(isNetworkFailure(new TypeError("NetworkError when attempting to fetch resource.")), true);
  assert.equal(isNetworkFailure(new Error("anything"), false), true, "browser says offline");
  assert.equal(isNetworkFailure(new Error("Customer not found.")), false);
});

test("logged out or server trouble: keep waiting, don't fail the bill", () => {
  assert.equal(isRetryableRefusal("You need to be part of a business to do that."), true);
  assert.equal(isRetryableRefusal("Couldn't save the bill. Please try again."), true);
  assert.equal(isRetryableRefusal("Bills older than 7 days can't be added."), false);
  assert.equal(isRetryableRefusal("Split payment must add up to the amount to pay."), false);
});

test("stored queue survives junk", () => {
  assert.deepEqual(parseQueue(null), []);
  assert.deepEqual(parseQueue("{bad"), []);
  const good = enqueue([], bill("a", "2026-11-30T10:00:00Z"));
  assert.equal(parseQueue(JSON.stringify([...good, { ref: 1 }, null])).length, 1);
});

test("offline card: name and number only, no wallet or stamps", () => {
  const c = offlineCard({ id: "x", name: "Rahul", phone: "+919830012345" });
  assert.equal(c.customer.name, "Rahul");
  assert.equal(c.walletBalance, 0);
  assert.equal(c.stampCount, 0);
  assert.equal(c.history.length, 0);
});

console.log(`offline-counter-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
