import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PLANS, PLAN_ORDER, TOPUP_PACKS, getTopUpPack, formatPlanPrice } from "../src/lib/billing/plans";
import { orderSignature } from "../src/lib/billing/razorpay";
import { billShareText, whatsappShareLink } from "../src/lib/counter/share";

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

test("plans: Free / ₹699 / ₹1,299, free billing counter has no customer limit", () => {
  assert.deepEqual(PLAN_ORDER, ["free", "starter", "growth"]);
  assert.equal(formatPlanPrice(PLANS.starter), "₹699");
  assert.equal(formatPlanPrice(PLANS.growth), "₹1,299");
  assert.equal(PLANS.free.priceInPaise, 0);
  for (const id of PLAN_ORDER) assert.equal(PLANS[id].limits.maxCustomers, null, `${id} customers unlimited`);
  assert.equal(PLANS.free.limits.maxWhatsappMessagesPerMonth, 0);
  assert.ok(PLANS.starter.limits.maxWhatsappMessagesPerMonth > 0);
  assert.ok(PLANS.growth.limits.maxWhatsappMessagesPerMonth > PLANS.starter.limits.maxWhatsappMessagesPerMonth);
  assert.ok(PLANS.growth.limits.maxStaff > PLANS.starter.limits.maxStaff);
});

test("included messages leave a margin over Meta's cost (worst case: all marketing at ~₹0.8)", () => {
  for (const id of ["starter", "growth"] as const) {
    const netOfGst = PLANS[id].priceInPaise / 100 / 1.18;
    const worstCaseMeta = PLANS[id].limits.maxWhatsappMessagesPerMonth * 0.8 * 0.6 + PLANS[id].limits.maxWhatsappMessagesPerMonth * 0.12 * 0.4;
    assert.ok(worstCaseMeta < netOfGst, `${id}: Meta ~₹${Math.round(worstCaseMeta)} vs net ₹${Math.round(netOfGst)}`);
  }
});

test("top-up packs cost more per message than Meta's marketing rate after GST", () => {
  assert.equal(TOPUP_PACKS.length, 2);
  for (const p of TOPUP_PACKS) {
    const perMessageNet = p.pricePaise / 100 / 1.18 / p.messages;
    assert.ok(perMessageNet > 0.8, `${p.id} ₹${perMessageNet.toFixed(2)}/msg`);
  }
  assert.equal(getTopUpPack("wa200")?.messages, 200);
  assert.equal(getTopUpPack("nope"), null);
});

test("Razorpay order signature is HMAC-SHA256(order|payment)", () => {
  const expected = createHmac("sha256", "secret").update("order_1|pay_2").digest("hex");
  assert.equal(orderSignature("order_1", "pay_2", "secret"), expected);
  assert.notEqual(orderSignature("order_1", "pay_3", "secret"), expected);
});

test("bill share text and wa.me link", () => {
  const text = billShareText({ businessName: "Style Studio", customerName: "Ananya Das", billNumber: 128, items: [{ name: "Haircut", amount: 250 }, { name: "Hair spa", amount: 600 }], total: 850 });
  assert.equal(text, "Hi Ananya, thank you for visiting Style Studio! Bill #128: Haircut ₹250, Hair spa ₹600. Total ₹850. See you again soon 🙏");
  const link = whatsappShareLink("+919903059457", text);
  assert.ok(link?.startsWith("https://wa.me/919903059457?text=Hi%20Ananya"));
  assert.equal(whatsappShareLink("12345", text), null);
  assert.match(billShareText({ businessName: null, customerName: null, billNumber: 1, items: [], total: 0 }), /^Thank you for visiting us!/);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
