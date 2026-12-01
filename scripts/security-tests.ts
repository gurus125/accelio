/**
 * Security review (1 Dec 2026): safe sign-in redirect, CSV formula guard,
 * paid-plan check from Razorpay, JOIN welcome limits, and STOP ordering.
 * Run with `npm test`.
 */
import { safeNextPath } from "@/lib/safe-redirect";
import { neutralizeFormulaInjection } from "@/lib/csv-safe";
import { checkPaidSubscription } from "@/lib/billing/checkout-check";
import { JOIN_WELCOME_HOURLY_CAP, shouldSendJoinWelcome } from "@/lib/marketing-mode/visits";
import { optInIsNewer } from "@/lib/consent";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

// Sign-in redirect: only paths on this site.
eq(safeNextPath("/counter", "/dashboard"), "/counter", "own path kept");
eq(safeNextPath("/invite/abc?x=1", "/dashboard"), "/invite/abc?x=1", "path with query kept");
eq(safeNextPath(null, "/dashboard"), "/dashboard", "missing -> default");
eq(safeNextPath("", "/dashboard"), "/dashboard", "empty -> default");
for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/\t/evil.com", "/%0a", "/a\\b", "\\\\evil.com", " /counter"]) {
  const expected = bad === "/%0a" ? "/%0a" : "/dashboard"; // an encoded newline is harmless text in a path
  eq(safeNextPath(bad, "/dashboard"), expected, `redirect refused: ${JSON.stringify(bad)}`);
}

// CSV formula guard.
for (const f of ["=1+1", "+91 98300", "-2", "@SUM(A1)", "\tx", "\rx"]) eq(neutralizeFormulaInjection(f), `'${f}`, `formula neutralised: ${JSON.stringify(f)}`);
for (const ok of ["Riya", "1+1", "INV/26-27/0001", ""]) eq(neutralizeFormulaInjection(ok), ok, `plain text unchanged: ${JSON.stringify(ok)}`);

// Paid plan comes from Razorpay's subscription, not the browser.
const ids = { starter: "plan_S", growth: "plan_G" };
const expected = { subscriptionId: "sub_1", businessId: "biz_1", razorpayPlanIds: ids };
const sub = (over: Record<string, unknown> = {}) => ({ id: "sub_1", status: "active", plan_id: "plan_G", notes: { business_id: "biz_1" }, ...over });
eq(checkPaidSubscription(sub(), expected), { ok: true, planId: "growth" }, "growth paid -> growth");
eq(checkPaidSubscription(sub({ plan_id: "plan_S", status: "authenticated" }), expected), { ok: true, planId: "starter" }, "starter authenticated -> starter");
eq(checkPaidSubscription(null, expected).ok, false, "fetch failed -> refused");
eq(checkPaidSubscription(sub({ plan_id: "plan_other" }), expected).ok, false, "unknown plan -> refused");
eq(checkPaidSubscription(sub({ notes: { business_id: "biz_2" } }), expected).ok, false, "another business's subscription -> refused");
eq(checkPaidSubscription(sub({ notes: null }), expected).ok, false, "no business note -> refused");
eq(checkPaidSubscription(sub({ status: "created" }), expected).ok, false, "not paid yet -> refused");
eq(checkPaidSubscription(sub({ status: "cancelled" }), expected).ok, false, "cancelled -> refused");
eq(checkPaidSubscription(sub({ id: "sub_9" }), expected).ok, false, "different subscription -> refused");
eq(checkPaidSubscription(sub({ plan_id: "" }), { ...expected, razorpayPlanIds: { starter: "", growth: "" } }).ok, false, "unset plan ids never match");

// JOIN welcome: once per customer, capped per hour.
eq(shouldSendJoinWelcome({ alreadyWelcomed: false, welcomesLastHour: 0 }), true, "first JOIN welcomed");
eq(shouldSendJoinWelcome({ alreadyWelcomed: true, welcomesLastHour: 0 }), false, "second JOIN not welcomed again");
eq(shouldSendJoinWelcome({ alreadyWelcomed: false, welcomesLastHour: JOIN_WELCOME_HOURLY_CAP }), false, "hourly cap reached");
eq(shouldSendJoinWelcome({ alreadyWelcomed: false, welcomesLastHour: JOIN_WELCOME_HOURLY_CAP - 1 }), true, "just under the cap");

// A yes only counts if sent after the STOP.
eq(optInIsNewer(null, "2026-12-01T10:00:00Z"), true, "never stopped -> yes counts");
eq(optInIsNewer("2026-12-01T09:00:00Z", "2026-12-01T10:00:00Z"), true, "yes after STOP counts");
eq(optInIsNewer("2026-12-01T11:00:00Z", "2026-12-01T10:00:00Z"), false, "late-delivered older yes ignored");
eq(optInIsNewer("2026-12-01T10:00:00Z", "2026-12-01T10:00:00Z"), false, "same second -> STOP wins");
eq(optInIsNewer("2026-12-01T10:00:00Z", "not a date"), false, "bad time -> STOP wins");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
