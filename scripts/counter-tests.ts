/**
 * Milestone 3 — billing counter logic. Run with `npm test`.
 */
import { computeBill, isPaymentMode } from "@/lib/counter/bill";
import { PRESET_SERVICES, requiresGender, isSalonType } from "@/lib/counter/presets";
import { parseCounterQuery } from "@/lib/counter/search";
import { summariseCustomerCard } from "@/lib/counter/customer-card";
import { insightFromRows } from "@/lib/intelligence/from-rows";
import type { CustomerEventRow, CustomerRow } from "@/types/database";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

// Bill math.
const plain = computeBill([{ unitPrice: 200, quantity: 1 }, { unitPrice: 100, quantity: 1 }]);
eq([plain.subtotal, plain.discount, plain.total, plain.lineNet], [300, 0, 300, [200, 100]], "no discount");
const amount = computeBill([{ unitPrice: 200, quantity: 1 }, { unitPrice: 100, quantity: 1 }], { type: "amount", value: 30 });
eq([amount.total, amount.lineNet], [270, [180, 90]], "₹30 discount split 2:1");
const pct = computeBill([{ unitPrice: 333, quantity: 1 }, { unitPrice: 333, quantity: 1 }, { unitPrice: 334, quantity: 1 }], { type: "percent", value: 10 });
eq(pct.total, 900, "10% off ₹1000");
eq(Math.round(pct.lineNet.reduce((a, b) => a + b, 0) * 100), 90000, "line shares add up exactly to the total (paise)");
eq(computeBill([{ unitPrice: 100, quantity: 1 }], { type: "amount", value: 500 }).total, 0, "discount can't exceed the subtotal");
eq(computeBill([{ unitPrice: 150, quantity: 2 }]).lineTotals, [300], "quantity multiplies");
eq(computeBill([{ unitPrice: 99.99, quantity: 3 }]).subtotal, 299.97, "paise-exact with decimals");
eq(computeBill([{ unitPrice: -50, quantity: 1 }]).total, 0, "negative prices are treated as 0");
eq(computeBill([{ unitPrice: 100, quantity: 1 }], { type: "percent", value: 150 }).total, 0, "percent capped at 100");
eq([isPaymentMode("upi"), isPaymentMode("cheque")], [true, false], "payment modes");

// Presets.
const salonReturn = (name: string) => PRESET_SERVICES.salon.find((s) => s.name === name)?.returnDays;
eq([salonReturn("Haircut"), salonReturn("Beard trim"), salonReturn("Hair colour")], [28, 10, 45], "salon return days from the brief");
const parlour = (name: string) => PRESET_SERVICES.parlour.find((s) => s.name.startsWith(name))?.returnDays;
eq([parlour("Threading"), parlour("Waxing"), parlour("Facial")], [18, 25, 30], "parlour return days from the brief");
eq(new Set(PRESET_SERVICES.unisex.map((s) => s.name.toLowerCase())).size, PRESET_SERVICES.unisex.length, "unisex list has no duplicate names");
eq([requiresGender("salon"), requiresGender("parlour"), requiresGender("unisex")], [false, true, true], "gender asked for parlour/unisex only");
eq([isSalonType("parlour"), isSalonType("garage")], [true, false], "salon types");

// Search.
eq(parseCounterQuery("987"), null, "3 digits: not yet");
eq(parseCounterQuery("9876"), { kind: "phone", digits: "9876" }, "4 digits: phone search");
eq(parseCounterQuery("+91 98765 43210"), { kind: "phone", digits: "9876543210" }, "full number with +91");
eq(parseCounterQuery("a"), null, "1 letter: not yet");
eq(parseCounterQuery("Pr"), { kind: "name", text: "Pr" }, "2 letters: name search");
eq(parseCounterQuery("Ra%j_u"), { kind: "name", text: "Ra j u" }, "SQL wildcards stripped from names");

// Customer card.
const card = summariseCustomerCard(
  [
    { occurred_at: "2026-10-01T06:00:00Z", service: "Haircut", event_type: "visit" },
    { occurred_at: "2026-10-01T06:00:00Z", service: "Beard trim", event_type: "visit" },
    { occurred_at: "2026-11-01T06:00:00Z", service: "Haircut", event_type: "visit" },
    { occurred_at: "2026-08-01T06:00:00Z", service: "Facial", event_type: "visit" },
  ],
  [
    { service_name: "Haircut", service_id: "s1", unit_price: 180, staff_member_id: "st1", staff_name: "Raju", created_at: "2026-10-01T06:00:00Z" },
    { service_name: "Beard trim", service_id: "s2", unit_price: 100, staff_member_id: "st2", staff_name: "Sonu", created_at: "2026-10-01T06:00:00Z" },
    { service_name: "Haircut", service_id: "s1", unit_price: 200, staff_member_id: "st1", staff_name: "Raju", created_at: "2026-11-01T06:00:00Z" },
  ]
);
eq(card.visitCount, 3, "one bill with two services = one visit");
eq(card.lastVisitAt, "2026-11-01T06:00:00Z", "last visit");
eq(card.usualServices.map((u) => [u.name, u.price, u.count]), [["Haircut", 200, 2], ["Beard trim", 100, 1], ["Facial", 0, 1]], "usual services, most frequent first, latest price");
eq(card.preferredStaff, { id: "st1", name: "Raju" }, "preferred staff");

// Engine: a multi-service bill is one visit overall, but each service keeps its cycle.
const ev = (at: string, service: string) => ({ id: at + service, business_id: "b", customer_id: "c", event_type: "visit", service, amount: 100, occurred_at: at, notes: null, created_at: at, created_by: null }) as CustomerEventRow;
const pattern = insightFromRows(
  { id: "c", name: "C", phone: "+919800000000", gender: "male" } as CustomerRow,
  [ev("2026-09-01T06:00:00Z", "Haircut"), ev("2026-09-01T06:00:00Z", "Beard trim"), ev("2026-09-29T06:00:00Z", "Haircut"), ev("2026-09-29T06:00:00Z", "Beard trim")],
  { salon_type: "salon" },
  new Date("2026-10-10T06:00:00Z")
);
eq([pattern.occasions, pattern.totalSpent], [2, 400], "2 bills = 2 visits, spend sums every line");
eq(pattern.services.find((s) => s.label === "Beard trim")?.occasions, 2, "beard trim keeps its own visit count");
eq(pattern.lastVisitAt, "2026-09-29T06:00:00Z", "last visit");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
