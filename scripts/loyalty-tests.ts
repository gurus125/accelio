/**
 * Milestone 4 — wallet, stamps, the WhatsApp bill's loyalty line.
 * Run with `npm test`.
 */
import {
  buildLoyaltyLine,
  formatBillItems,
  groupExpiringCredits,
  nextWalletExpiry,
  parseConsentButton,
  rewardDiscountAmount,
  rewardLabel,
  stampStatus,
  walletBalance,
} from "@/lib/counter/loyalty";
import { DEFAULT_TEMPLATES } from "@/lib/templates/catalog";
import { buildTemplateParameters, renderTemplateBody } from "@/lib/templates/render";
import { planWhatsAppSend, type PlannerTemplate } from "@/lib/templates/plan";
import { buildMetaTemplatePayload } from "@/lib/templates/meta";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

const NOW = new Date("2026-11-29T06:00:00Z");
const credits = [
  { remaining: 20, expires_at: "2026-12-05T00:00:00Z" },
  { remaining: 50, expires_at: "2027-01-10T00:00:00Z" },
  { remaining: 99, expires_at: "2026-11-01T00:00:00Z" }, // expired
  { remaining: 0, expires_at: "2026-12-01T00:00:00Z" }, // used up
];
eq(walletBalance(credits, NOW), 70, "balance ignores expired credits");
eq(nextWalletExpiry(credits, NOW), "2026-12-05T00:00:00Z", "next expiry among live credits");
eq(walletBalance([], NOW), 0, "empty wallet");

const free5 = { target: 5, rewardType: "percent" as const, rewardValue: 100 };
eq(stampStatus(3, free5), { enabled: true, count: 3, target: 5, rewardDue: false }, "3 stamps of 5: not yet");
eq(stampStatus(4, free5).rewardDue, true, "4 stamps: this is the 5th visit, reward due");
eq(stampStatus(9, { target: 0, rewardType: "percent", rewardValue: 100 }).enabled, false, "target 0 = off");
eq(stampStatus(9, { target: 5, rewardType: "amount", rewardValue: 0 }).enabled, false, "no reward value = off");
eq(rewardLabel(free5), "free visit", "100% = free visit");
eq(rewardLabel({ target: 5, rewardType: "percent", rewardValue: 20 }, "hi"), "20% छूट", "Hindi percent label");
eq(rewardDiscountAmount(free5, 300), 300, "free visit = whole remaining bill");
eq(rewardDiscountAmount({ target: 5, rewardType: "percent", rewardValue: 20 }, 333), 66.6, "20% of ₹333");
eq(rewardDiscountAmount({ target: 5, rewardType: "amount", rewardValue: 200 }, 150), 150, "₹200 off capped at ₹150 bill");

eq(
  formatBillItems([
    { service_name: "Haircut", quantity: 1, line_total: 200 },
    { service_name: "Beard trim", quantity: 2, line_total: 200 },
  ]),
  "Haircut ₹200, Beard trim x2 ₹200",
  "bill items line"
);
eq(formatBillItems([{ service_name: "x".repeat(300), quantity: 1, line_total: 1 }]).length, 250, "items capped for WhatsApp");

const stamps = { ...stampStatus(3, free5), label: "free visit", usedNow: false };
eq(
  buildLoyaltyLine({ language: "en", stamps, wallet: { balance: 70, earnedNow: 50, usedNow: 0, expiresOn: "10 Jan" } }),
  "Stamps: 3 of 5 — 2 more for free visit. Wallet: ₹70 cashback, use by 10 Jan.",
  "English loyalty line"
);
eq(
  buildLoyaltyLine({ language: "en", stamps: { ...stamps, count: 0, usedNow: true }, wallet: null }),
  "Your free visit was applied to this bill.",
  "reward used this visit"
);
eq(buildLoyaltyLine({ language: "hi", stamps: null, wallet: null }), "हमें चुनने के लिए धन्यवाद!", "never empty (Hindi)");
eq(buildLoyaltyLine({ language: "hinglish", stamps: { ...stamps, count: 4 }, wallet: null }), "Stamps: 4/5, 1 aur visit par free visit.", "Hinglish");
eq([parseConsentButton("CONSENT_YES"), parseConsentButton("CONSENT_NO"), parseConsentButton("OTHER")], ["yes", "no", null], "consent buttons");

// WhatsApp bill v2 end to end: buttons travel with the plan and the Meta payload.
const bill = DEFAULT_TEMPLATES.find((t) => t.key === "whatsapp_bill" && t.language === "en")!;
const approved: PlannerTemplate[] = DEFAULT_TEMPLATES.map((t) => ({ ...t, meta_language_code: t.language === "hi" ? "hi" : "en", status: "approved" }));
const plan = planWhatsAppSend({
  now: NOW,
  lastInboundAt: new Date(NOW.getTime() - 3600_000).toISOString(),
  forceTemplate: true,
  purpose: "whatsapp_bill",
  language: "en",
  discreet: false,
  templates: approved,
  values: { customer_first_name: "Amit", business_name: "Cuts", bill_items: "Haircut ₹200", bill_total: "200", bill_date: "29 Nov 2026", loyalty_line: "Thank you for choosing us!" },
});
eq(plan.ok && plan.mode === "template" ? [plan.templateName, plan.buttonPayloads] : null, ["accelio_whatsapp_bill_v2", ["CONSENT_YES", "CONSENT_NO"]], "bill uses the v2 template with consent buttons, even inside the 24h window");
eq(
  plan.ok && plan.mode === "template" ? plan.renderedText : null,
  "Hi Amit, thank you for visiting Cuts. Your bill: Haircut ₹200. Total: ₹200 on 29 Nov 2026. Thank you for choosing us! Would you like reminders and offers from us on WhatsApp?",
  "rendered WhatsApp bill"
);
const payload = buildMetaTemplatePayload({ ...bill, meta_language_code: "en" }) as { components: { type: string; buttons?: { type: string; text: string }[] }[] };
eq(payload.components[1], { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Yes, send offers" }, { type: "QUICK_REPLY", text: "No thanks" }] }, "Meta submission includes the quick-reply buttons");
const wallet = DEFAULT_TEMPLATES.find((t) => t.key === "wallet_expiry" && t.language === "hi")!;
const w = buildTemplateParameters(wallet.variables, { customer_first_name: "प्रिया", business_name: "Glow", wallet_amount: "50", expiry_date: "5 Dec" });
eq(w.ok ? renderTemplateBody(wallet.body, w.parameters).startsWith("नमस्ते प्रिया, Glow पर आपका ₹50 कैशबैक 5 Dec को") : null, true, "Hindi wallet expiry renders in order");

// Expiry reminders: one per customer, soonest date, total amount.
eq(
  groupExpiringCredits([
    { id: "1", business_id: "b", customer_id: "c1", remaining: 20, expires_at: "2026-12-02T00:00:00Z" },
    { id: "2", business_id: "b", customer_id: "c1", remaining: 30.5, expires_at: "2026-12-01T00:00:00Z" },
    { id: "3", business_id: "b", customer_id: "c2", remaining: 0, expires_at: "2026-12-01T00:00:00Z" },
  ]),
  [{ businessId: "b", customerId: "c1", expiresAt: "2026-12-01T00:00:00Z", creditIds: ["1", "2"], amount: 50.5 }],
  "expiring credits grouped per customer; empty credits dropped"
);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
