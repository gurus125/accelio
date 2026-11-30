/**
 * Billing test mode: switch plans without paying, for trying Starter and
 * Growth before Razorpay is set up. Off unless BILLING_TEST_MODE=on, and
 * always off once a live Razorpay key (rzp_live_…) is configured, so it
 * can't stay on by accident after launch. Pure, so it's unit-tested.
 */
export function isBillingTestMode(env: { BILLING_TEST_MODE?: string; RAZORPAY_KEY_ID?: string; NEXT_PUBLIC_RAZORPAY_KEY_ID?: string }): boolean {
  if ((env.BILLING_TEST_MODE ?? "").trim().toLowerCase() !== "on") return false;
  const live = [env.RAZORPAY_KEY_ID, env.NEXT_PUBLIC_RAZORPAY_KEY_ID].some((k) => (k ?? "").trim().startsWith("rzp_live_"));
  return !live;
}

export function billingTestModeOn(): boolean {
  return isBillingTestMode({
    BILLING_TEST_MODE: process.env.BILLING_TEST_MODE,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    NEXT_PUBLIC_RAZORPAY_KEY_ID: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
  });
}
