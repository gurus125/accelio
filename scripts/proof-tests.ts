/**
 * Milestone 6 — hold-back group and money-back estimate. Run with `npm test`.
 */
import { assignReminderGroup, clampHoldoutPercent, dueEpisodeKey, holdoutBucket } from "@/lib/proof/holdout";
import { estimateMoneyBack } from "@/lib/proof/money-back";
import { estimateLosing, matchPreset } from "@/lib/proof/losing";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

// Hold-back assignment.
eq(dueEpisodeKey("c1", "2026-10-01T06:30:00Z"), "c1:2026-10-01", "episode = customer + last visit date");
eq(dueEpisodeKey("c1", null), "c1:none", "no visit yet");
const key = dueEpisodeKey("c1", "2026-10-01T06:30:00Z");
eq(holdoutBucket("b1", key), holdoutBucket("b1", key), "same episode -> same bucket every time");
eq(assignReminderGroup("b1", key, 0), "messaged", "0% -> nobody held back");
eq(
  Array.from({ length: 200 }, (_, i) => assignReminderGroup("b1", `k${i}`, 100)),
  Array.from({ length: 200 }, (_, i) => assignReminderGroup("b1", `k${i}`, 50)),
  "100% is clamped to the 50% maximum"
);
eq([clampHoldoutPercent(undefined), clampHoldoutPercent(-5), clampHoldoutPercent(80), clampHoldoutPercent(33.4)], [20, 0, 50, 33], "percent clamped to 0–50, default 20");

let held = 0;
const N = 5000;
for (let i = 0; i < N; i++) if (assignReminderGroup("biz-123", dueEpisodeKey(`cust-${i}`, "2026-11-01"), 20) === "held_back") held++;
eq(held / N > 0.17 && held / N < 0.23, true, `about 20% held back (got ${(100 * held / N).toFixed(1)}%)`);
let changed = 0;
for (let i = 0; i < 1000; i++) {
  const a = assignReminderGroup("biz-123", dueEpisodeKey("same-cust", `2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`), 20);
  if (a === "held_back") changed++;
}
eq(changed > 0 && changed < 1000, true, "the same customer isn't held back forever — each new visit cycle is a new draw");

// Money-back estimate.
const e = estimateMoneyBack({
  messaged_count: 100,
  messaged_returned: 45,
  messaged_return_amount: 18000,
  held_back_count: 25,
  held_back_returned: 5,
  held_back_return_amount: 2000,
  not_sent_count: 3,
});
eq([e.messagedRate, e.heldBackRate, e.upliftPoints], [0.45, 0.2, 25], "return rates and uplift (percentage points)");
eq([e.recoveredCustomers, e.averageReturnValue, e.recoveredAmount, e.confidence], [25, 400, 10000, "ok"], "25 extra returns × ₹400 = ₹10,000 estimated");
const worse = estimateMoneyBack({ messaged_count: 30, messaged_returned: 3, messaged_return_amount: 900, held_back_count: 30, held_back_returned: 6, held_back_return_amount: 1800, not_sent_count: 0 });
eq([worse.upliftPoints, worse.recoveredCustomers, worse.recoveredAmount], [-10, 0, 0], "no negative ₹ when reminders didn't beat the baseline");
const noBaseline = estimateMoneyBack({ messaged_count: 10, messaged_returned: 4, messaged_return_amount: 1200, held_back_count: 0, held_back_returned: 0, held_back_return_amount: 0, not_sent_count: 0 });
eq([noBaseline.recoveredAmount, noBaseline.confidence], [null, "none"], "no held-back customers yet -> no estimate");
const small = estimateMoneyBack({ messaged_count: 12, messaged_returned: 6, messaged_return_amount: 1800, held_back_count: 3, held_back_returned: 0, held_back_return_amount: 0, not_sent_count: 0 });
eq(small.confidence, "low", "small groups flagged low confidence");

// "₹ you're losing" check.
eq([matchPreset("Hair Cut")?.name, matchPreset("eyebrow threading")?.name, matchPreset("Wax full legs")?.name, matchPreset("Hair Color")?.name, matchPreset("Botox")], ["Haircut", "Threading (eyebrows)", "Waxing (full legs)", "Hair colour", null], "service names matched to presets");
const TODAY = "2026-11-29";
const losing = estimateLosing(
  [
    { lastVisit: "2026-11-15", service: "Haircut", totalSpent: 1000, visitCount: 5 }, // 14 days: active
    { lastVisit: "2026-10-15", service: "Haircut", totalSpent: 1200, visitCount: 4 }, // 45 days: due (28-56), ₹300 × 30/28
    { lastVisit: "2026-08-01", service: "Facial", totalSpent: null, visitCount: null }, // 120 days: lapsed, preset ₹700/30d
    { lastVisit: "2025-06-01", service: "Haircut", totalSpent: 500, visitCount: 1 }, // >1 year: lost
    { lastVisit: null, service: "Haircut", totalSpent: 300, visitCount: 1 }, // no date
    { lastVisit: "2027-01-01", service: "Haircut", totalSpent: 300, visitCount: 1 }, // future typo
  ],
  TODAY
);
eq([losing.customers, losing.withDate, losing.active, losing.due, losing.lapsed, losing.lost], [6, 4, 1, 1, 1, 1], "customers bucketed by how overdue they are");
eq(losing.monthlyLoss, Math.round((300 * 30 / 28 + 700) / 10) * 10, "₹/month = due + lapsed visit value × (30 / cycle)");
eq(losing.yearlyLoss, losing.monthlyLoss * 12, "yearly = monthly × 12");
eq(estimateLosing([{ lastVisit: "2026-01-01", service: null, totalSpent: null, visitCount: null }], TODAY).usedDefaultValue, true, "no spend data -> default visit value, flagged");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
