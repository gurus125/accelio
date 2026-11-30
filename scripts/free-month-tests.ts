/** Free month: phases, clock, caps, results, owner updates, billing snapshot. `npm test`. */
import assert from "node:assert/strict";
import {
  FREE_MONTH_DAYS,
  FREE_MONTH_OUTREACH_CAP,
  FREE_MONTH_START_WINDOW_DAYS,
  FREE_MONTH_TOTAL_CAP,
  armFreeMonth,
  dueUpdateDay,
  endFreeMonth,
  freeMonthDay,
  freeMonthPhase,
  freeMonthResults,
  freeMonthUpdateText,
  outreachRemaining,
  startFreeMonthClock,
} from "../src/lib/billing/free-month";
import { computeEffectiveStatus } from "../src/lib/billing/subscription";
import type { SubscriptionRow } from "../src/types/database";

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

const NOW = new Date("2026-12-01T06:00:00Z");
const DAY = 86_400_000;
const sub = (over: Partial<SubscriptionRow>): SubscriptionRow =>
  ({
    id: "s",
    business_id: "b",
    plan_id: "free",
    provider: "razorpay",
    provider_customer_id: null,
    provider_subscription_id: null,
    status: "active",
    trial_started_at: null,
    trial_ends_at: null,
    trial_used_at: null,
    current_period_start: null,
    current_period_end: null,
    cancel_at_period_end: false,
    cancelled_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...over,
  }) as SubscriptionRow;

test("phases: available -> ready -> active -> used", () => {
  assert.equal(freeMonthPhase(sub({}), NOW), "available");
  const armed = sub(armFreeMonth(NOW));
  assert.equal(armed.plan_id, "growth");
  assert.equal(freeMonthPhase(armed, NOW), "ready");
  assert.equal(new Date(armed.trial_ends_at!).getTime() - NOW.getTime(), FREE_MONTH_START_WINDOW_DAYS * DAY);
  const started = sub({ ...armFreeMonth(NOW), ...startFreeMonthClock(new Date(NOW.getTime() + 3 * DAY)) });
  const later = new Date(NOW.getTime() + 10 * DAY);
  assert.equal(freeMonthPhase(started, later), "active");
  assert.equal(freeMonthDay(started, later), 8);
  assert.equal(new Date(started.trial_ends_at!).getTime() - new Date(started.trial_started_at!).getTime(), FREE_MONTH_DAYS * DAY);
  assert.equal(freeMonthPhase(started, new Date(NOW.getTime() + 40 * DAY)), "used");
  // never started within 21 days -> used
  assert.equal(freeMonthPhase(armed, new Date(NOW.getTime() + 22 * DAY)), "used");
  // back on Free after it, can't start again; paid salons can't start one
  assert.equal(freeMonthPhase(sub({ ...endFreeMonth(), trial_used_at: NOW.toISOString() }), NOW), "used");
  assert.equal(freeMonthPhase(sub({ plan_id: "starter", status: "active", provider_subscription_id: "sub_1" }), NOW), "used");
});

test("caps: 300 reminders/offers, 900 messages in all", () => {
  assert.equal(FREE_MONTH_OUTREACH_CAP, 300);
  assert.equal(FREE_MONTH_TOTAL_CAP, 900);
  assert.equal(outreachRemaining(120), 180);
  assert.equal(outreachRemaining(400), 0);
});

test("results: first visit after the first reminder, within 30 days, one per customer", () => {
  const r = freeMonthResults(
    [
      { customerId: "a", name: "Riya Sen", date: "2026-12-03" },
      { customerId: "a", name: "Riya Sen", date: "2026-12-10" },
      { customerId: "b", name: "Rohit Das", date: "2026-12-04" },
      { customerId: "c", name: "Puja Roy", date: "2026-12-05" },
    ],
    [
      { customerId: "a", date: "2026-12-08", amount: 600 },
      { customerId: "a", date: "2026-12-20", amount: 400 },
      { customerId: "b", date: "2026-12-02", amount: 300 },
      { customerId: "c", date: "2026-12-15", amount: 900 },
    ],
    "2026-12-01",
    "2026-12-25"
  );
  assert.equal(r.reminded, 3);
  assert.equal(r.cameBack, 2);
  assert.equal(r.rupees, 1500);
  assert.deepEqual(r.names, ["Puja", "Riya"]);
});

test("owner updates on day 7/14/21/25, never a flood of old ones", () => {
  assert.equal(dueUpdateDay(6, []), null);
  assert.equal(dueUpdateDay(7, []), 7);
  assert.equal(dueUpdateDay(8, []), 7);
  assert.equal(dueUpdateDay(7, [7]), null);
  assert.equal(dueUpdateDay(15, [7]), 14);
  assert.equal(dueUpdateDay(26, [7, 14, 21]), 25);
  assert.equal(dueUpdateDay(12, []), null, "missed day 7 by 5 days: skip");
  assert.equal(dueUpdateDay(null, []), null);
});

test("update texts in 4 languages, with names, ₹ and the keep-it link", () => {
  const week = { reminded: 10, cameBack: 3, rupees: 2100, names: ["Riya", "Ankit", "Puja"] };
  const total = { reminded: 40, cameBack: 18, rupees: 6300, names: ["Riya", "Ankit", "Puja", "Moumita", "Sourav"] };
  const en = freeMonthUpdateText({ day: 7, week, total, price: "₹699", language: "en", payLink: "https://x/billing" });
  assert.match(en, /day 7: this week 3 customers came back/);
  assert.match(en, /Riya, Ankit, Puja/);
  assert.match(en, /₹2,100/);
  const keep = freeMonthUpdateText({ day: 25, week, total, price: "₹699", language: "bn", payLink: "https://x/billing" });
  assert.match(keep, /১৮|18/);
  assert.match(keep, /₹6,300/);
  assert.match(keep, /https:\/\/x\/billing/);
  const hi = freeMonthUpdateText({ day: 14, week: { ...week, cameBack: 0, names: [] }, total, price: "₹699", language: "hi", payLink: "" });
  assert.match(hi, /दिन 14/);
  assert.match(freeMonthUpdateText({ day: 21, week, total, price: "₹699", language: "hinglish", payLink: "" }), /din 21/);
});

test("old 14-day trial logic still works for non-free-month rows", () => {
  assert.equal(computeEffectiveStatus(sub({ status: "active", plan_id: "starter", current_period_end: "2026-11-15T00:00:00Z" }), NOW), "expired");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
