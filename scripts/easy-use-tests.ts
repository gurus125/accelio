/** Easy to use: service pictures, spoken search, plain errors, bill timing, simple staff menu. `npm test`. */
import assert from "node:assert/strict";
import { BILL_TARGET_SECONDS, billSeconds, friendlyError, serviceIcon, speechLang, spokenToQuery, summarizeTimings } from "../src/lib/counter/easy";
import { simpleStaffItems } from "../src/components/layout/nav-items";
import { UI_TRANSLATIONS } from "../src/lib/i18n/ui-labels";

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

test("every common service gets a picture", () => {
  assert.equal(serviceIcon("Haircut"), "scissors");
  assert.equal(serviceIcon("Beard trim"), "beard");
  assert.equal(serviceIcon("Hair colour"), "palette");
  assert.equal(serviceIcon("Facial"), "sparkles");
  assert.equal(serviceIcon("Threading (eyebrows)"), "eye");
  assert.equal(serviceIcon("Manicure"), "hand");
  assert.equal(serviceIcon("Hair spa"), "droplets");
  assert.equal(serviceIcon("Something special"), "tag");
});

test("spoken numbers become digits; names stay", () => {
  assert.equal(spokenToQuery("98 30 12 34 56"), "9830123456");
  assert.equal(spokenToQuery("৯৮৩০ ১২৩৪"), "98301234");
  assert.equal(spokenToQuery("९८३० १२३४"), "98301234");
  assert.equal(spokenToQuery("+91 98301 23456"), "9830123456");
  assert.equal(spokenToQuery("Riya Sen."), "Riya Sen");
  assert.equal(spokenToQuery("রিয়া"), "রিয়া");
  assert.equal(speechLang("bn"), "bn-IN");
  assert.equal(speechLang("en"), "en-IN");
});

test("errors in plain words, in the staff's language", () => {
  assert.equal(friendlyError("Choose how they paid: Cash, UPI or Card.", "en"), "Tap Cash, UPI or Card first.");
  assert.match(friendlyError("Choose how they paid: Cash, UPI or Card.", "hi"), /कैश, UPI या कार्ड/);
  assert.match(friendlyError("Add at least one service.", "bn", true), /^একটা সার্ভিস|^বিলে/);
  assert.match(friendlyError("Enter a valid 10-digit mobile number", "hi", true), /^फ़ोन नंबर/);
  assert.equal(friendlyError("Something odd", "hi"), "Something odd");
});

test("bill timing and summary", () => {
  assert.equal(billSeconds(null, 1000), null);
  assert.equal(billSeconds(0, 12_400), 12);
  assert.equal(billSeconds(0, 5 * 3600_000), null);
  const s = summarizeTimings([
    { kind: "repeat", seconds: 8 },
    { kind: "repeat", seconds: 12 },
    { kind: "repeat", seconds: 9 },
    { kind: "new", seconds: 25 },
  ]);
  assert.equal(s.bills, 4);
  assert.equal(s.averageSeconds, 14);
  assert.equal(s.byKind.repeat?.median, 9);
  assert.equal(s.onTarget, 0.5);
  assert.equal(BILL_TARGET_SECONDS.repeat, 10);
  assert.equal(summarizeTimings([]).averageSeconds, null);
});

test("simple staff menu: Bill, Customers, Day report, Help, all translated", () => {
  const items = simpleStaffItems();
  assert.deepEqual(items.map((i) => i.href), ["/counter", "/customers", "/reports/day", "/help"]);
  for (const i of items) assert.ok(UI_TRANSLATIONS[i.label], i.label);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
