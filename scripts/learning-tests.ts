/**
 * Learning from what we send: what works, best send time, results per
 * group, smart offers, message allowance. `npm test`.
 */
import assert from "node:assert/strict";
import {
  bandOfHour,
  bestSendTime,
  discountBand,
  isSendHourReached,
  learnFromHistory,
  messageFeatures,
  messageKind,
  messageLanguage,
  messageOutcomes,
  monthEndOf,
  offerAdvice,
  parseDiscountPercent,
  planAllowance,
  upliftBySegment,
  whatWorks,
  withoutComingAnyway,
  type Outcome,
  type SentMessage,
} from "../src/lib/intelligence/learning";
import { analyzeCustomer, applyLearning, type IntelContext } from "../src/lib/intelligence/engine";
import { pickReminders } from "../src/lib/intelligence/reminders";
import { EMPTY_SALON_SIGNALS } from "../src/lib/intelligence/signals";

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

const TZ = "Asia/Kolkata";
const NOW = new Date("2026-11-29T12:00:00Z");
const ctx: IntelContext = { now: NOW, timeZone: TZ, salonType: "unisex" };

/* ---------------------------- Message features --------------------------- */

test("kinds, languages and discounts are read from sends", () => {
  assert.equal(messageKind("accelio_return_reminder_v1", null, null), "reminder");
  assert.equal(messageKind("accelio_offer_hinglish_v1", null, null), "offer");
  assert.equal(messageKind("accelio_whatsapp_bill_v2", null, null), null);
  assert.equal(messageKind("accelio_owner_daily_digest_v2", null, null), null);
  assert.equal(messageKind(null, "due_to_return", "Hi"), "reminder");
  assert.equal(messageLanguage("accelio_offer_hinglish_v1", "Hi"), "hinglish");
  assert.equal(messageLanguage(null, "নমস্কার রিয়া"), "bn");
  assert.equal(messageLanguage(null, "नमस्ते रिया"), "hi");
  assert.equal(messageLanguage(null, "Hi Riya, see you soon"), "en");
  assert.equal(parseDiscountPercent("Puja special: 20% off facials"), 20);
  assert.equal(parseDiscountPercent("₹100 off any facial", 500), 20);
  assert.equal(parseDiscountPercent("See you soon"), null);
  assert.equal(discountBand(null), "none");
  assert.equal(discountBand(10), "up_to_10");
  assert.equal(discountBand(15), "11_to_20");
  assert.equal(discountBand(30), "over_20");
  assert.equal(bandOfHour(9), "morning");
  assert.equal(bandOfHour(14), "afternoon");
  assert.equal(bandOfHour(19), "evening");
});

test("features use the business time zone", () => {
  // 13:30 UTC = 7 pm in Kolkata, a Saturday.
  const f = messageFeatures({ customerId: "a", sentAt: "2026-11-28T13:30:00Z", templateName: "accelio_offer_v1", content: "10% off", opportunityType: null }, TZ);
  assert.ok(f);
  assert.equal(f.band, "evening");
  assert.equal(f.weekday, 6);
  assert.equal(f.discount, "up_to_10");
});

/* ------------------------------ Outcomes --------------------------------- */

test("a visit within 14 days after a message counts; later or before doesn't; too-recent sends are skipped", () => {
  const msgs: SentMessage[] = [
    { customerId: "a", sentAt: "2026-10-01T05:00:00Z", templateName: "accelio_return_reminder_v1", content: "Hi", opportunityType: null },
    { customerId: "b", sentAt: "2026-10-01T05:00:00Z", templateName: "accelio_return_reminder_v1", content: "Hi", opportunityType: null },
    { customerId: "c", sentAt: "2026-11-25T05:00:00Z", templateName: "accelio_return_reminder_v1", content: "Hi", opportunityType: null },
  ];
  const visits = new Map([
    ["a", [{ date: "2026-10-09", amount: 400 }]],
    ["b", [{ date: "2026-09-20", amount: 300 }, { date: "2026-10-30", amount: 300 }]],
    ["c", [{ date: "2026-11-27", amount: 300 }]],
  ]);
  const out = messageOutcomes(msgs, visits, TZ, new Map(), 14, "2026-11-29");
  assert.equal(out.length, 2);
  assert.deepEqual(out.map((o) => o.returned), [true, false]);
  assert.equal(out[0].amount, 400);
});

/* ------------------------------ What works ------------------------------- */

function outcomes(spec: { band: "morning" | "evening"; n: number; back: number }[]): Outcome[] {
  const out: Outcome[] = [];
  let id = 0;
  for (const s of spec) {
    for (let i = 0; i < s.n; i++) {
      out.push({ customerId: `c${id++}`, returned: i < s.back, amount: 300, features: { kind: "reminder", language: "en", weekday: 1, band: s.band, discount: "none" } });
    }
  }
  return out;
}

test("what works ranks a clearly better time, smoothing small samples", () => {
  const w = whatWorks(outcomes([{ band: "evening", n: 40, back: 20 }, { band: "morning", n: 40, back: 8 }]));
  assert.equal(w.overall.sent, 80);
  assert.equal(w.best.band?.value, "evening");
  const tiny = whatWorks(outcomes([{ band: "evening", n: 3, back: 3 }, { band: "morning", n: 40, back: 10 }]));
  assert.equal(tiny.best.band, undefined, "3 lucky sends don't win");
  const eve = tiny.rows.find((r) => r.dimension === "band" && r.value === "evening");
  assert.ok(eve && eve.smoothed < 0.6);
});

/* ---------------------------- Best send time ----------------------------- */

test("best send time: replies first, then visit time, then the salon's best", () => {
  assert.equal(bestSendTime({ replyHours: [19, 20, 18, 9], usualVisitTime: "morning" }).band, "evening");
  assert.equal(bestSendTime({ replyHours: [], usualVisitTime: "morning" }).band, "evening");
  assert.equal(bestSendTime({ replyHours: [], usualVisitTime: "evening" }).band, "morning");
  assert.equal(bestSendTime({ replyHours: [], usualVisitTime: null, salonBestBand: "afternoon" }).hour, 13);
  assert.equal(bestSendTime({ replyHours: [], usualVisitTime: null }).hour, 10);
  // 12:00 UTC = 17:30 IST
  assert.equal(isSendHourReached(18, NOW, TZ), false);
  assert.equal(isSendHourReached(13, NOW, TZ), true);
  assert.equal(isSendHourReached(null, NOW, TZ), true);
});

/* --------------------------- Results per group --------------------------- */

test("per-group uplift; a group that comes anyway is flagged", () => {
  const rows = [
    ...Array.from({ length: 30 }, (_, i) => ({ segment: "gold" as const, group: "messaged" as const, returned: i < 24 })),
    ...Array.from({ length: 30 }, (_, i) => ({ segment: "gold" as const, group: "held_back" as const, returned: i < 24 })),
    ...Array.from({ length: 30 }, (_, i) => ({ segment: "slipping" as const, group: "messaged" as const, returned: i < 12 })),
    ...Array.from({ length: 30 }, (_, i) => ({ segment: "slipping" as const, group: "held_back" as const, returned: i < 3 })),
    ...Array.from({ length: 5 }, () => ({ segment: "new" as const, group: "messaged" as const, returned: true })),
  ];
  const res = upliftBySegment(rows);
  assert.equal(res[0].segment, "all");
  const gold = res.find((r) => r.segment === "gold");
  const slip = res.find((r) => r.segment === "slipping");
  const fresh = res.find((r) => r.segment === "new");
  assert.ok(gold && slip && fresh);
  assert.equal(gold.comesAnyway, true);
  assert.equal(Math.round((slip.uplift ?? 0) * 100), 30);
  assert.equal(slip.comesAnyway, false);
  assert.equal(fresh.uplift, null, "too few to judge");
});

test("applyLearning: comes-anyway group stops getting reminders; strong group is boosted", () => {
  const visits = [100, 72, 44].map((a) => ({ customerId: "x", at: new Date(NOW.getTime() - a * 86400000).toISOString(), service: "Haircut", amount: 400, billId: null, staff: null }));
  const base = analyzeCustomer({ customer: { id: "x", name: "X", phone: "+919800000002", gender: "male", canMessage: true, lastMessagedAt: null }, visits, ctx: { ...ctx, salon: EMPTY_SALON_SIGNALS }, learned: new Map() });
  assert.equal(base.canRemindNow, true);
  const seg = base.segment as string;
  const anyway = applyLearning(base, { perSegment: [{ segment: seg, uplift: 0, comesAnyway: true }] }, { hour: 18, reason: "test" }, ctx);
  assert.equal(anyway.canRemindNow, false);
  assert.match(anyway.blockedReason ?? "", /without reminders/);
  assert.equal(anyway.sendHour, 18);
  const strong = applyLearning(base, { perSegment: [{ segment: seg, uplift: 0.3, comesAnyway: false }] }, null, ctx);
  assert.ok(strong.reminderPotential > base.reminderPotential);
  assert.equal(pickReminders([anyway], { now: NOW, timeZone: TZ }).send.length, 0);
});

/* ------------------------------ Smart offers ----------------------------- */

test("offer advice picks the smallest discount that works about as well", () => {
  const mk = (discount: "up_to_10" | "11_to_20" | "over_20", n: number, back: number): Outcome[] =>
    Array.from({ length: n }, (_, i) => ({ customerId: `${discount}${i}`, returned: i < back, amount: 300, features: { kind: "offer", language: "en", weekday: 1, band: "morning", discount } }));
  const advice = offerAdvice(whatWorks([...mk("up_to_10", 40, 15), ...mk("11_to_20", 40, 16), ...mk("over_20", 40, 16)]));
  assert.equal(advice.recommended, "up_to_10");
  assert.equal(advice.suggestedPercent, 10);
  const big = offerAdvice(whatWorks([...mk("up_to_10", 40, 4), ...mk("over_20", 40, 20)]));
  assert.equal(big.recommended, "over_20");
  assert.equal(offerAdvice(whatWorks([])).recommended, null);
});

test("offers skip people coming this week anyway", () => {
  const { keep, skipped } = withoutComingAnyway([
    { returnThisWeek: 0.8, status: "due" },
    { returnThisWeek: 0.2, status: "overdue" },
    { returnThisWeek: 0.7, status: "slipping" },
  ]);
  assert.equal(skipped, 1);
  assert.equal(keep.length, 2);
});

/* --------------------------- Message allowance --------------------------- */

test("allowance plan: covers the most valuable customers and sets a cut-off", () => {
  const people = [500, 300, 200, 100, 50].map((g, i) => ({ reminderPotential: g, canMessage: true, nextFrom: "2026-12-10", status: "due", id: i }));
  const tight = planAllowance(people, 3, "2026-11-29", "2026-11-30");
  assert.equal(tight.candidates, 0, "all due after month end");
  const plan = planAllowance(people, 3, "2026-12-01", "2026-12-31");
  assert.equal(plan.candidates, 5);
  assert.equal(plan.covered, 3);
  assert.equal(plan.expectedRupees, 1000);
  assert.equal(plan.allCandidatesRupees, 1150);
  assert.equal(plan.minGain, 200);
  assert.equal(planAllowance(people, 50, "2026-12-01", "2026-12-31").minGain, 0);
  assert.equal(monthEndOf("2026-11-29"), "2026-11-30");
  assert.equal(monthEndOf("2026-12-05"), "2026-12-31");
  assert.equal(monthEndOf("2027-02-10"), "2027-02-28");
});

test("learnFromHistory ties it together", () => {
  const { learning, sendTimes } = learnFromHistory({
    messages: [],
    assignments: [{ customerId: "a", group: "held_back", assignedAt: "2026-09-01T05:00:00Z", messagedAt: null, segment: "gold" }],
    replyHours: new Map([["a", [19, 19, 20]]]),
    customers: [{ id: "a", segment: "gold", usualTime: null, averageTicket: 300 }],
    visitsByCustomer: new Map([["a", [{ date: "2026-09-10", amount: 300 }]]]),
    timeZone: TZ,
    today: "2026-11-29",
  });
  assert.equal(learning.perSegment[0].heldBack, 1);
  assert.equal(learning.perSegment[0].heldBackReturned, 1);
  assert.equal(sendTimes.get("a")?.band, "evening");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
