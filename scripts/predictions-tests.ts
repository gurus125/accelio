/**
 * Smarter predictions: next-visit range, warnings, groups, second visit,
 * staff loyalty, salon signals, ratings. `npm test`.
 */
import assert from "node:assert/strict";
import {
  computeSalonSignals,
  customerSegment,
  earlyWarnings,
  favouriteStaffOf,
  firstReturnStats,
  inSecondVisitWindow,
  nextVisitWindow,
  parseRating,
  rangeLabel,
  salaryWeekLift,
  secondVisitPlan,
  staffLoyalty,
  EMPTY_SALON_SIGNALS,
  type SignalOccasion,
} from "../src/lib/intelligence/signals";
import type { Moment } from "../src/lib/intelligence/seasons";
import { shouldAdjustRanges } from "../src/lib/intelligence/backtest";
import { analyzeBusiness } from "../src/lib/intelligence/business";
import { analyzeCustomer, type IntelContext, type IntelCustomer, type IntelVisit } from "../src/lib/intelligence/engine";
import { pickReminders } from "../src/lib/intelligence/reminders";
import { generateDemoSalon } from "../src/lib/demo/generate";
import { addDaysToDateKey } from "../src/lib/dates";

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

const NOW = new Date("2026-11-29T12:00:00Z");
const TODAY = "2026-11-29";
const ctx: IntelContext = { now: NOW, timeZone: "Asia/Kolkata", salonType: "unisex" };
const occ = (date: string, amount = 300, staff: string[] = [], discounted = false): SignalOccasion => ({ date, at: `${date}T06:00:00Z`, amount, staff, discounted });
const customer = (id: string, over: Partial<IntelCustomer> = {}): IntelCustomer => ({ id, name: id, phone: "+919800000001", gender: "male", canMessage: true, lastMessagedAt: null, ...over });
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000 - 3 * 3600000).toISOString();
const visit = (customerId: string, ago: number, service = "Haircut", amount = 300, staff: string | null = null): IntelVisit => ({ customerId, at: daysAgo(ago), service, amount, billId: null, staff });
const noMoments: Moment[] = [];

/* ------------------------------ Next visit ------------------------------ */

test("plain range from the cycle", () => {
  const w = nextVisitWindow({ lastDate: "2026-11-15", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: null, today: TODAY, moments: noMoments });
  assert.ok(w);
  assert.equal(w.from, "2026-12-09");
  assert.equal(w.to, "2026-12-19");
  assert.equal(w.likely, "2026-12-13");
  assert.equal(w.label, "Likely 9–19 Dec");
});

test("festival inside the window pulls it earlier", () => {
  const puja: Moment = { key: "x", name: "Durga Puja 2027", nameBn: "", date: "2026-12-20", confirmed: true, leadDays: 21, kind: "festival", audience: "all", shops: ["salon", "parlour", "unisex"], services: [], offer: "", tip: "" };
  const plain = nextVisitWindow({ lastDate: "2026-11-15", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: null, today: TODAY, moments: noMoments });
  const fest = nextVisitWindow({ lastDate: "2026-11-15", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: null, today: TODAY, moments: [puja] });
  assert.ok(plain && fest);
  assert.ok(fest.likely < plain.likely);
  assert.match(fest.adjustments[0], /Durga Puja is coming/);
});

test("monsoon slows it a little; salary week slides month-end to the 1st", () => {
  const monsoon = nextVisitWindow({ lastDate: "2026-07-01", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: null, today: "2026-07-02", moments: noMoments });
  assert.ok(monsoon && monsoon.likely > "2026-07-29");
  assert.ok(monsoon.adjustments.some((a) => /Monsoon/.test(a)));
  const salary = nextVisitWindow({ lastDate: "2026-10-31", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: null, today: TODAY, salaryLift: 1.4, moments: noMoments });
  assert.ok(salary);
  assert.equal(salary.likely, "2026-12-01");
  assert.ok(salary.adjustments.some((a) => /Salary week/.test(a)));
});

test("snaps to their usual weekday; overdue becomes 'any day now'", () => {
  const w = nextVisitWindow({ lastDate: "2026-11-15", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: 0, today: TODAY, moments: noMoments });
  assert.ok(w);
  assert.equal(new Date(`${w.likely}T12:00:00Z`).getUTCDay(), 0);
  const late = nextVisitWindow({ lastDate: "2026-09-01", cycle: { low: 24, days: 28, high: 34 }, status: "overdue", usualWeekday: null, today: TODAY, moments: noMoments });
  assert.ok(late);
  assert.equal(late.from, TODAY);
  assert.equal(late.label, "Any day now");
  assert.equal(nextVisitWindow({ lastDate: "2026-01-01", cycle: { low: 24, days: 28, high: 34 }, status: "lost", usualWeekday: null, today: TODAY }), null);
});

test("range labels", () => {
  assert.equal(rangeLabel("2026-11-24", "2026-11-30"), "24–30 Nov");
  assert.equal(rangeLabel("2026-11-28", "2026-12-03"), "28 Nov – 3 Dec");
});

/* ---------------------------- Early warnings ---------------------------- */

const salonNone = { inactiveStaff: [] as string[], staffLastSeen: {} as Record<string, string>, lastOpenDay: TODAY };

test("gaps getting longer and smaller bills", () => {
  const dates = ["2026-05-01", "2026-05-29", "2026-06-26", "2026-07-24", "2026-09-10", "2026-10-30"];
  const occasions = dates.map((d, i) => occ(d, i < 4 ? 800 : 300));
  const w = earlyWarnings({ occasions, status: "due", today: TODAY, favouriteStaff: null, salon: salonNone });
  assert.ok(w.some((x) => x.kind === "gaps_longer" && /28 → 50 days/.test(x.text)), JSON.stringify(w));
  assert.ok(w.some((x) => x.kind === "smaller_bills"));
});

test("steady customer: no warnings", () => {
  const occasions = [0, 1, 2, 3, 4, 5].map((i) => occ(addDaysToDateKey("2026-06-01", i * 28)));
  assert.deepEqual(earlyWarnings({ occasions, status: "early", today: TODAY, favouriteStaff: null, salon: salonNone }), []);
});

test("low rating and favourite staff gone", () => {
  const occasions = [occ("2026-10-01"), occ("2026-11-01")];
  const w = earlyWarnings({
    occasions,
    status: "early",
    today: TODAY,
    favouriteStaff: "Rahul",
    latestRating: { rating: 2, date: "2026-11-02" },
    salon: { inactiveStaff: [], staffLastSeen: { Rahul: "2026-11-05" }, lastOpenDay: "2026-11-28" },
  });
  assert.equal(w[0].kind, "low_rating");
  assert.ok(w.some((x) => x.kind === "staff_gone" && /23 days/.test(x.text)));
  const gone = earlyWarnings({ occasions, status: "early", today: TODAY, favouriteStaff: "Rina", salon: { inactiveStaff: ["Rina"], staffLastSeen: {}, lastOpenDay: TODAY } });
  assert.match(gone[0].text, /no longer works here/);
});

test("favourite staff needs 60% of 3+ staffed visits", () => {
  assert.equal(favouriteStaffOf([occ("2026-01-01", 1, ["A"]), occ("2026-02-01", 1, ["A"])]), null);
  assert.equal(favouriteStaffOf([occ("2026-01-01", 1, ["A"]), occ("2026-02-01", 1, ["A"]), occ("2026-03-01", 1, ["B"])])?.staff, "A");
  assert.equal(favouriteStaffOf([occ("2026-01-01", 1, ["A"]), occ("2026-02-01", 1, ["B"]), occ("2026-03-01", 1, ["C"])]), null);
});

/* -------------------------------- Groups -------------------------------- */

test("groups in salon words", () => {
  const base = { daysSince: 10, stillWithUs: 0.9, expectedYearValue: 5000, averageTicket: 400, visitsPerYear: 12, salon: { goldValue: 4000, bigTicket: 1500, firstReturn: { days: 30, returnRate: 0.5, measured: 20 } } };
  const many = [1, 2, 3, 4, 5].map((i) => occ(`2026-0${i}-01`));
  assert.equal(customerSegment({ ...base, occasions: many, status: "early" }), "gold");
  assert.equal(customerSegment({ ...base, occasions: many, status: "slipping" }), "slipping");
  assert.equal(customerSegment({ ...base, occasions: many, status: "lost" }), "lost");
  assert.equal(customerSegment({ ...base, occasions: [occ("2026-11-20")], status: "early" }), "new");
  assert.equal(customerSegment({ ...base, occasions: [occ("2026-01-20")], status: "early", daysSince: 300 }), "one_time");
  assert.equal(customerSegment({ ...base, expectedYearValue: 100, occasions: many.map((o) => ({ ...o, discounted: true })), status: "early" }), "deal_seeker");
  assert.equal(customerSegment({ ...base, expectedYearValue: 100, averageTicket: 3000, visitsPerYear: 4, occasions: many, status: "early" }), "big_occasional");
  assert.equal(customerSegment({ ...base, expectedYearValue: 100, occasions: many, status: "early" }), "regular");
});

/* ------------------------------ Second visit ----------------------------- */

test("second-visit plan nudges a little before the salon's usual return", () => {
  const p = secondVisitPlan("2026-11-01", 30, { firstReturn: { days: 24, returnRate: 0.45, measured: 30 } });
  assert.equal(p.nudgeOn, "2026-11-21");
  assert.equal(p.typicalGap, 24);
  assert.equal(inSecondVisitWindow(p, "2026-11-25"), true);
  assert.equal(inSecondVisitWindow(p, "2026-11-10"), false);
  assert.equal(inSecondVisitWindow(p, "2026-12-20"), false);
});

test("first-return stats need enough customers", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ first: addDaysToDateKey("2026-03-01", i), second: i % 2 ? addDaysToDateKey("2026-03-01", i + 21) : null }));
  const s = firstReturnStats(rows, TODAY);
  assert.ok(s);
  assert.equal(s.days, 21);
  assert.equal(s.returnRate, 0.5);
  assert.equal(firstReturnStats(rows.slice(0, 4), TODAY), null);
});

test("a first-timer in the nudge window is picked for a reminder", () => {
  const visits = [visit("new1", 25, "Facial", 800)];
  const salon = { ...EMPTY_SALON_SIGNALS, firstReturn: { days: 26, returnRate: 0.4, measured: 30 } };
  const insight = analyzeCustomer({ customer: customer("new1", { gender: "female" }), visits, ctx: { ...ctx, salon }, learned: new Map() });
  assert.equal(insight.canRemindNow, true);
  assert.ok(insight.reasons.some((r) => /First visit/.test(r)));
  const { send } = pickReminders([insight], { now: NOW, timeZone: "Asia/Kolkata" });
  assert.equal(send.length, 1);
  const optedOut = analyzeCustomer({ customer: customer("new1", { gender: "female", canMessage: false }), visits, ctx: { ...ctx, salon }, learned: new Map() });
  assert.equal(optedOut.canRemindNow, false);
});

/* ------------------------------ Staff risk ------------------------------- */

test("staff loyalty lists regulars and flags an absent staff member", () => {
  const people = Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, favouriteStaff: "Rahul", stillWithUs: 0.9, averageTicket: 300, visitsPerYear: 12 }));
  const list = staffLoyalty(people, { inactiveStaff: [], staffLastSeen: { Rahul: "2026-11-01" }, lastOpenDay: "2026-11-28" });
  assert.equal(list.length, 1);
  assert.equal(list[0].loyalCustomers.length, 5);
  assert.equal(list[0].atRisk, true);
  assert.equal(Math.round(list[0].monthlyValue), 1500);
  assert.equal(staffLoyalty(people.slice(0, 2), salonNone).length, 0);
});

/* ----------------------------- Salon signals ----------------------------- */

test("salary-week lift only with enough visits", () => {
  assert.equal(salaryWeekLift(["2026-11-01"]), 1);
  const dates = Array.from({ length: 300 }, (_, i) => `2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 7) + 1).padStart(2, "0")}`);
  assert.ok(salaryWeekLift(dates) > 3);
});

test("whole-salon run fills groups, ranges and staff loyalty on a simulated salon", () => {
  const demo = generateDemoSalon(400, NOW, 5);
  const customers = demo.customers.map((c) => customer(c.key, { gender: c.gender, canMessage: c.whatsappConsent }));
  const visits = demo.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff }));
  const insight = analyzeBusiness({ customers, visits, ctx });
  const withVisits = insight.customers.filter((c) => c.occasions > 0);
  assert.ok(withVisits.every((c) => c.segment));
  assert.ok(withVisits.filter((c) => c.status !== "lost").every((c) => c.nextVisit), "every non-lost customer has a range");
  assert.ok(withVisits.some((c) => c.segment === "gold"));
  assert.ok(insight.salon.firstReturn);
  assert.ok(insight.staffLoyalty.length >= 2);
  const s = computeSalonSignals(new Map(), [], TODAY);
  assert.equal(s.salaryLift, 1);
});

test("the accuracy test decides whether ranges are adjusted", () => {
  assert.equal(shouldAdjustRanges(null), true);
  assert.equal(shouldAdjustRanges({ enoughData: true, dateHitRate: 0.6, baseHitRate: 0.7 }), false);
  assert.equal(shouldAdjustRanges({ enoughData: true, dateHitRate: 0.7, baseHitRate: 0.705 }), true);
  assert.equal(shouldAdjustRanges({ enoughData: false, dateHitRate: 0.1, baseHitRate: 0.9 }), true);
  const plain = nextVisitWindow({ lastDate: "2026-10-31", cycle: { low: 24, days: 28, high: 34 }, status: "early", usualWeekday: 3, today: TODAY, salaryLift: 2, plain: true });
  assert.ok(plain);
  assert.equal(plain.likely, "2026-11-28" < TODAY ? TODAY : "2026-11-28");
  assert.deepEqual(plain.adjustments, []);
});

/* -------------------------------- Ratings -------------------------------- */

test("rating replies", () => {
  assert.equal(parseRating("5"), 5);
  assert.equal(parseRating(" 4/5 "), 4);
  assert.equal(parseRating("3 stars"), 3);
  assert.equal(parseRating("⭐⭐"), 2);
  assert.equal(parseRating("6"), null);
  assert.equal(parseRating("ok thanks"), null);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
