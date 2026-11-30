import assert from "node:assert/strict";
import { agoText, isJoinMessage, joinLink, joinMessage, mappingReady, parseVisitDate, readVisitRows, suggestVisitMapping, visitDataIsStale, visitRef, welcomeText } from "../src/lib/marketing-mode/visits";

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

test("columns from common billing-software exports are recognised", () => {
  const m = suggestVisitMapping(["Bill No", "Bill Date", "Customer Name", "Mobile No", "Service Name", "Net Amount"]);
  assert.deepEqual(m, { phone: "Mobile No", name: "Customer Name", date: "Bill Date", service: "Service Name", amount: "Net Amount" });
  assert.equal(mappingReady(m), true);
  assert.equal(mappingReady({ phone: "x" }), false);
  assert.equal(suggestVisitMapping(["customer_mobile"]).phone, "customer_mobile", "underscores are fine");
  assert.equal(suggestVisitMapping(["cell"]).phone, undefined, "unknown names stay unmapped (owner picks)");
});

test("dates: day-first like Indian software, with or without time", () => {
  assert.equal(parseVisitDate("2026-11-30"), "2026-11-30");
  assert.equal(parseVisitDate("05/06/2026"), "2026-06-05", "5 June, not May 6");
  assert.equal(parseVisitDate("30-11-2026 14:32"), "2026-11-30");
  assert.equal(parseVisitDate("30/11/26"), "2026-11-30");
  assert.equal(parseVisitDate("31/02/2026"), null);
  assert.equal(parseVisitDate("yesterday"), null);
});

test("rows: phones normalised, bad rows reported, same visit same fingerprint", () => {
  const rows = [
    { M: "98300 12345", D: "30/11/2026", N: "Rahul", S: "Haircut", A: "₹300" },
    { M: "", D: "30/11/2026", N: "Walk-in", S: "Shave", A: "80" },
    { M: "9830012345", D: "01/12/2026", N: "Rahul", S: "Haircut", A: "300" },
    { M: "+91 9830012345", D: "30/11/2026", N: "Rahul", S: "haircut ", A: "300" },
  ];
  const { visits, problems } = readVisitRows(rows, { phone: "M", date: "D", name: "N", service: "S", amount: "A" }, "2026-11-30");
  assert.equal(visits.length, 2);
  assert.equal(visits[0].phone, "+919830012345");
  assert.equal(visits[0].amount, 300);
  assert.deepEqual(problems.map((p) => p.rowNumber), [3, 4]);
  assert.match(problems[1].reason, /future/);
  assert.equal(visits[0].ref, visits[1].ref, "re-upload of the same visit is recognised");
  assert.equal(visitRef("+919830012345", "2026-11-30", "Haircut", 300), visits[0].ref);
});

test("stale data pauses reminders after 36 hours", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  assert.equal(visitDataIsStale(null, now), true);
  assert.equal(visitDataIsStale("2026-11-29T12:00:00Z", now), false);
  assert.equal(visitDataIsStale("2026-11-28T20:00:00Z", now), true);
  assert.equal(agoText("2026-11-30T11:30:00Z", now), "30 min ago");
  assert.equal(agoText("2026-11-29T12:00:00Z", now), "24 hours ago");
  assert.equal(agoText("2026-11-25T12:00:00Z", now), "5 days ago");
});

test("QR join link and JOIN messages", () => {
  const link = joinLink("+91 98300 11111", "Style Point")!;
  assert.ok(link.startsWith("https://wa.me/919830011111?text="));
  assert.equal(decodeURIComponent(link.split("text=")[1]), joinMessage("Style Point"));
  assert.equal(joinLink(null, "x"), null);
  assert.equal(isJoinMessage(joinMessage("Style Point")), true);
  assert.equal(isJoinMessage("join"), true);
  assert.equal(isJoinMessage("  JOIN please"), true);
  assert.equal(isJoinMessage("जॉइन"), true);
  assert.equal(isJoinMessage("I want to joint"), false);
  assert.equal(isJoinMessage("5"), false);
  assert.ok(welcomeText("bn", "Style Point").includes("STOP"));
});

console.log(`marketing-mode-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
