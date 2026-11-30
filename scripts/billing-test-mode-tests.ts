import assert from "node:assert/strict";
import { isBillingTestMode } from "../src/lib/billing/test-mode-config";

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

test("off unless BILLING_TEST_MODE=on", () => {
  assert.equal(isBillingTestMode({}), false);
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: "" }), false);
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: "true" }), false);
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: "on" }), true);
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: " ON " }), true);
});

test("a test Razorpay key keeps it on; a live key switches it off", () => {
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: "on", RAZORPAY_KEY_ID: "rzp_test_abc" }), true);
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: "on", RAZORPAY_KEY_ID: "rzp_live_abc" }), false);
  assert.equal(isBillingTestMode({ BILLING_TEST_MODE: "on", NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_live_abc" }), false);
});

console.log(`billing-test-mode-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
