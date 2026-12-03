import assert from "node:assert/strict";
import { PRESET_SERVICES } from "../src/lib/counter/presets";
import { matchService, normalizeServiceName, SERVICE_KNOWLEDGE } from "../src/lib/intelligence/knowledge";
import {
  estimateCycle,
  loyaltyPrior,
  normalCdf,
  returnStatus,
  returnWithin,
  rhythmGaps,
  stillWithUs,
  type CyclePrior,
} from "../src/lib/intelligence/models";
import { analyzeCustomer, groupOccasions, serviceKeyFor, type IntelContext, type IntelCustomer, type IntelVisit } from "../src/lib/intelligence/engine";
import { analyzeBusiness, counterSuggestions, servicePairs, staffInsights } from "../src/lib/intelligence/business";
import { buildCounterRhythm, suggestAtCounter } from "../src/lib/intelligence/counter";
import { pickForDay, pickReminders } from "../src/lib/intelligence/reminders";
import { describeRhythm, dueText } from "../src/lib/intelligence/describe";
import { eveningInsightLine } from "../src/lib/intelligence/owner-lines";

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

const NOW = new Date("2026-11-29T12:00:00Z"); // 5:30 pm in Kolkata
const ctx: IntelContext = { now: NOW, timeZone: "Asia/Kolkata", salonType: "unisex" };

function daysAgo(n: number, hourUtc = 9): string {
  const d = new Date(NOW.getTime() - n * 86400000);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
}

function customer(id: string, extra: Partial<IntelCustomer> = {}): IntelCustomer {
  return { id, name: `Customer ${id}`, phone: "+919800000000", gender: "male", canMessage: true, lastMessagedAt: null, ...extra };
}

function visit(customerId: string, ago: number, service: string | null, amount: number | null = 300, staff: string | null = null): IntelVisit {
  return { customerId, at: daysAgo(ago), service, amount, billId: null, staff };
}

/* ------------------------------ Knowledge ------------------------------ */

test("every preset service maps to a known service", () => {
  for (const list of Object.values(PRESET_SERVICES)) {
    for (const s of list) {
      const m = matchService(s.name, { gender: s.name.includes("women") ? "female" : null, salonType: "unisex" });
      assert.ok(m, `no match for ${s.name}`);
    }
  }
});

test("Hinglish and Bengali spellings", () => {
  assert.equal(matchService("Cutting")?.key, "haircut_men");
  assert.equal(matchService("chul kata")?.key, "haircut_men");
  assert.equal(matchService("Dari trim")?.key, "beard_trim");
  assert.equal(matchService("bhuru")?.key, "threading_eyebrows");
  assert.equal(matchService("Fesiyal gold")?.key, "facial");
  assert.equal(matchService("Rica full legs")?.key, "waxing");
  assert.equal(matchService("D-Tan pack")?.key, "detan");
  assert.equal(matchService("Root touch up")?.key, "root_touchup");
  assert.equal(matchService("Hair colour")?.key, "hair_colour");
  assert.equal(matchService("Foot spa")?.key, "pedicure");
  assert.equal(matchService("Bridal makeup")?.key, "makeup");
  assert.equal(matchService("Something odd"), null);
  assert.equal(matchService(""), null);
});

test("haircut splits by customer, then by shop", () => {
  assert.equal(matchService("Haircut", { gender: "female" })?.key, "haircut_women");
  assert.equal(matchService("Haircut", { gender: "male" })?.key, "haircut_men");
  assert.equal(matchService("Haircut", { salonType: "parlour" })?.key, "haircut_women");
  assert.equal(matchService("Haircut", { salonType: "salon" })?.key, "haircut_men");
  assert.equal(matchService("Gents haircut", { gender: "female" })?.key, "haircut_men");
  assert.equal(matchService("Kids haircut")?.key, "kids_haircut");
});

test("knowledge is internally consistent", () => {
  const keys = new Set(SERVICE_KNOWLEDGE.map((s) => s.key));
  assert.equal(keys.size, SERVICE_KNOWLEDGE.length);
  for (const s of SERVICE_KNOWLEDGE) {
    if (s.cycle) assert.ok(s.cycle.min < s.cycle.typical && s.cycle.typical < s.cycle.max, s.key);
    for (const p of s.pairsWith) assert.ok(keys.has(p), `${s.key} pairs with unknown ${p}`);
  }
  assert.equal(normalizeServiceName("Waxing (Full-Legs)"), "waxing full legs");
});

/* ------------------------------- Models -------------------------------- */

const HAIRCUT: CyclePrior = { typical: 28, min: 18, max: 45, source: "standard" };

test("normal CDF", () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(normalCdf(-1.96) - 0.025) < 1e-3);
});

test("no history: the prior, low confidence", () => {
  const c = estimateCycle([], HAIRCUT);
  assert.equal(c.days, 28);
  assert.equal(c.source, "standard");
  assert.equal(c.confidence, "low");
  assert.ok(c.low < 28 && c.high > 28);
});

test("consistent personal history wins over the standard", () => {
  const c = estimateCycle([21, 20, 22, 21], HAIRCUT);
  assert.ok(c.days >= 21 && c.days <= 24, `days ${c.days}`);
  assert.equal(c.source, "personal");
  assert.equal(c.confidence, "high");
  assert.ok(c.high - c.low < 20);
});

test("one gap is blended, not trusted alone", () => {
  const c = estimateCycle([14], HAIRCUT);
  assert.ok(c.days > 14 && c.days < 28, `days ${c.days}`);
  assert.equal(c.source, "blended");
});

test("a long break is not the rhythm", () => {
  assert.deepEqual(rhythmGaps([28, 200, 30], HAIRCUT), [28, 30]);
  assert.deepEqual(rhythmGaps([300], HAIRCUT), [300]);
  const c = estimateCycle([28, 200, 30, 27], HAIRCUT);
  assert.ok(c.days <= 30, `days ${c.days}`);
});

test("loyalty grows with visits", () => {
  assert.ok(loyaltyPrior(1) < loyaltyPrior(3));
  assert.ok(loyaltyPrior(3) < loyaltyPrior(10));
  assert.ok(loyaltyPrior(100) < 1);
});

test("still with us falls over time, regulars stay longer", () => {
  const regular = estimateCycle([28, 27, 29, 28, 28], HAIRCUT);
  const once = estimateCycle([], HAIRCUT);
  let prev = 1;
  for (const d of [0, 20, 30, 45, 60, 90, 120, 200]) {
    const p = stillWithUs(d, regular, 6);
    assert.ok(p <= prev + 1e-9);
    prev = p;
  }
  // A regular who skipped one cycle is still probably a customer.
  assert.ok(stillWithUs(56, regular, 6) > 0.5, `regular at 2x: ${stillWithUs(56, regular, 6)}`);
  // A one-time visitor gone 3 cycles probably isn't.
  assert.ok(stillWithUs(84, once, 1) < 0.2, `one-timer at 3x: ${stillWithUs(84, once, 1)}`);
  assert.ok(stillWithUs(200, regular, 6) < 0.2);
});

test("status moves through the stages", () => {
  const c = estimateCycle([28, 28, 28, 28], HAIRCUT);
  const s = (d: number) => returnStatus(d, c, stillWithUs(d, c, 5));
  assert.equal(s(5), "early");
  assert.equal(s(c.days - 1), "due_soon");
  assert.equal(s(c.days + 1), "due");
  assert.equal(s(c.high + 2), "overdue");
  assert.equal(s(300), "lost");
});

test("chance of returning this week peaks around the due date", () => {
  const c = estimateCycle([28, 28, 28, 28], HAIRCUT);
  assert.ok(returnWithin(25, 7, c, 5) > returnWithin(5, 7, c, 5));
  assert.ok(returnWithin(25, 7, c, 5) > returnWithin(150, 7, c, 5));
});

/* ------------------------------- Engine -------------------------------- */

test("visits group by business day, not UTC day", () => {
  const v: IntelVisit[] = [
    { customerId: "a", at: "2026-11-28T19:00:00Z", service: "Haircut", amount: 200, billId: null, staff: null }, // 29 Nov IST
    { customerId: "a", at: "2026-11-29T06:00:00Z", service: "Beard", amount: 100, billId: null, staff: null }, // 29 Nov IST
  ];
  const occ = groupOccasions(v, "Asia/Kolkata", (x) => serviceKeyFor(x.service, {}));
  assert.equal(occ.length, 1);
  assert.equal(occ[0].date, "2026-11-29");
  assert.deepEqual(occ[0].services.sort(), ["beard_trim", "haircut_men"]);
  assert.equal(occ[0].amount, 300);
});

test("a regular who is due gets a reminder gain and reasons", () => {
  const lastHaircut = [visit("r", 140, "Haircut", 350), visit("r", 112, "Haircut", 350), visit("r", 84, "Haircut", 350), visit("r", 56, "Haircut", 350), visit("r", 31, "Haircut", 350)];
  const insight = analyzeCustomer({ customer: customer("r"), visits: lastHaircut, ctx, learned: new Map() });
  assert.equal(insight.occasions, 5);
  assert.ok(insight.status === "due" || insight.status === "overdue", insight.status ?? "none");
  assert.ok(insight.reminderGain > 0);
  assert.ok(insight.canRemindNow);
  assert.equal(insight.averageTicket, 350);
  assert.ok(insight.reasons.some((r) => r.includes("every")), insight.reasons.join(" | "));
  assert.equal(insight.focus?.key, "haircut_men");
});

test("no consent or recently messaged blocks a reminder", () => {
  const v = [visit("x", 90, "Haircut"), visit("x", 60, "Haircut"), visit("x", 31, "Haircut")];
  const noConsent = analyzeCustomer({ customer: customer("x", { canMessage: false }), visits: v, ctx, learned: new Map() });
  assert.equal(noConsent.canRemindNow, false);
  assert.equal(noConsent.reminderGain, 0);
  assert.match(noConsent.blockedReason ?? "", /agreed/);
  const recent = analyzeCustomer({ customer: customer("x", { lastMessagedAt: daysAgo(2) }), visits: v, ctx, learned: new Map() });
  assert.equal(recent.canRemindNow, false);
  assert.match(recent.blockedReason ?? "", /2 days ago/);
});

test("a regular is still yours if any of their rhythms says so", () => {
  const v: IntelVisit[] = [];
  for (let ago = 35; ago <= 400; ago += 12) v.push(visit("two", ago, "Beard trim", 100));
  for (let ago = 35; ago <= 400; ago += 30) v.push(visit("two", ago, "Haircut", 250));
  const i = analyzeCustomer({ customer: customer("two"), visits: v, ctx, learned: new Map() });
  assert.ok(i.stillWithUs > 0.6, `still with us ${i.stillWithUs}`);
  assert.notEqual(i.status, "lost");
});

test("someone who just came isn't reminded", () => {
  const v = [visit("e", 60, "Haircut"), visit("e", 31, "Haircut"), visit("e", 2, "Haircut")];
  const i = analyzeCustomer({ customer: customer("e"), visits: v, ctx, learned: new Map() });
  assert.equal(i.status, "early");
  assert.equal(i.canRemindNow, false);
});

test("owner's return days are used as the standard", () => {
  const v = [visit("o", 25, "Haircut")];
  const withOwner = analyzeCustomer({ customer: customer("o"), visits: v, ctx: { ...ctx, ownerReturnDays: { haircut: 20 } }, learned: new Map() });
  assert.equal(withOwner.services[0].cycle?.days, 20);
  assert.equal(withOwner.services[0].cycle?.source, "owner");
});

test("one-off services have no cycle", () => {
  const i = analyzeCustomer({ customer: customer("b", { gender: "female" }), visits: [visit("b", 40, "Bridal makeup", 8000)], ctx, learned: new Map() });
  assert.equal(i.services[0].cycle, null);
});

/* ------------------------------ Business ------------------------------- */

test("the salon's own cycle is learned from 5+ customers", () => {
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  for (let c = 0; c < 6; c++) {
    customers.push(customer(`c${c}`));
    for (const ago of [5 + c, 40 + c, 75 + c, 110 + c]) visits.push(visit(`c${c}`, ago, "Haircut", 250));
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  const haircut = b.learnedCycles.find((l) => l.key === "haircut_men");
  assert.equal(haircut?.salonDays, 35);
  assert.equal(haircut?.standardDays, 28);
  assert.equal(haircut?.customersMeasured, 6);
});

test("remind today is ranked by expected gain and capped", () => {
  const customers = [customer("big"), customer("small"), customer("new")];
  const visits = [
    ...[120, 90, 60, 31].map((a) => visit("big", a, "Haircut", 1500)),
    ...[120, 90, 60, 31].map((a) => visit("small", a, "Haircut", 150)),
    visit("new", 1, "Haircut", 200),
  ];
  const b = analyzeBusiness({ customers, visits, ctx, remindLimit: 1 });
  assert.equal(b.remindToday.length, 1);
  assert.equal(b.remindToday[0].customer.id, "big");
  const total = Object.values(b.statusCounts).reduce((a, n) => a + n, 0);
  assert.equal(total, 3);
  assert.ok(b.expectedGainToday > 0);
  assert.equal(b.upliftMeasured, false);
});

test("measured uplift is used, within limits", () => {
  const b = analyzeBusiness({ customers: [], visits: [], ctx: { ...ctx, measuredUplift: 0.9 } });
  assert.equal(b.upliftUsed, 0.5);
  assert.equal(b.upliftMeasured, true);
});

test("staff retention counts customers who came back in time", () => {
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  for (let c = 0; c < 6; c++) {
    customers.push(customer(`s${c}`));
    visits.push(visit(`s${c}`, 200, "Haircut", 200, "Rahul"));
    visits.push(visit(`s${c}`, 172, "Haircut", 200, "Rahul"));
    visits.push(visit(`s${c}`, 144, "Haircut", 200, "Rahul"));
    if (c < 3) visits.push(visit(`s${c}`, 116, "Haircut", 200, "Priya"));
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  // Half of Rahul's customers came back after his last visit with them; half never did.
  const rahul = staffInsights(visits, b.customers, ctx).find((s) => s.staff === "Rahul");
  assert.ok(rahul);
  assert.equal(rahul?.eligible, 6);
  assert.equal(rahul?.returned, 3);
  assert.equal(rahul?.retention, 0.5);
  assert.equal(rahul?.regulars, 6);
});

test("pulse compares yesterday with the usual same weekday", () => {
  const customers = [customer("p")];
  const visits: IntelVisit[] = [];
  for (let w = 1; w <= 8; w++) visits.push({ customerId: "p", at: daysAgo(1 + 7 * w), service: "Haircut", amount: 1000, billId: null, staff: null });
  visits.push({ customerId: "p", at: daysAgo(1, 6), service: "Haircut", amount: 500, billId: null, staff: null });
  visits.push({ customerId: "p", at: daysAgo(0, 6), service: "Haircut", amount: 9999, billId: null, staff: null }); // today: ignored
  const b = analyzeBusiness({ customers, visits, ctx });
  assert.equal(b.pulse.day, "2026-11-28");
  assert.equal(b.pulse.daySales, 500);
  assert.equal(b.pulse.usualSales, 1000);
  assert.ok(Math.abs((b.pulse.changePct ?? 0) + 0.5) < 1e-9);
});

test("service pairs need enough evidence", () => {
  const occ = new Map<string, ReturnType<typeof groupOccasions>>();
  occ.set("a", Array.from({ length: 6 }, (_, i) => ({ date: `2026-10-0${i + 1}`, at: "", services: ["haircut_men", "beard_trim"], amount: 0, staff: [] })));
  occ.set("b", Array.from({ length: 4 }, (_, i) => ({ date: `2026-10-1${i}`, at: "", services: ["haircut_men"], amount: 0, staff: [] })));
  const pairs = servicePairs(occ);
  const hb = pairs.find((p) => p.from === "haircut_men" && p.to === "beard_trim");
  assert.ok(hb);
  assert.ok(Math.abs((hb?.share ?? 0) - 0.6) < 1e-9);
  assert.equal(servicePairs(occ, 10).length, 0);
});

test("counter suggests what's due, never what's on the bill", () => {
  const v = [
    visit("k", 120, "Haircut"), visit("k", 92, "Haircut"), visit("k", 64, "Haircut"), visit("k", 3, "Haircut"),
    visit("k", 120, "Hair colour", 600), visit("k", 80, "Hair colour", 600), visit("k", 42, "Hair colour", 600),
  ];
  const insight = analyzeCustomer({ customer: customer("k"), visits: v, ctx, learned: new Map() });
  const s = counterSuggestions(insight, ["haircut_men"]);
  assert.ok(s.length > 0 && s.length <= 3);
  assert.equal(s[0].key, "hair_colour");
  assert.match(s[0].reason, /Due/);
  assert.ok(!s.some((x) => x.key === "haircut_men"));
});


/* ------------------------------- Counter ------------------------------- */

const PRICE_LIST = [
  { id: "s1", name: "Haircut", price: 200 },
  { id: "s2", name: "Beard trim", price: 100 },
  { id: "s3", name: "Hair colour", price: 500 },
  { id: "s4", name: "Threading (eyebrows)", price: 50 },
];

test("counter suggests the due service from the price list, one tap", () => {
  const v = [
    visit("q", 90, "Haircut"), visit("q", 62, "Haircut"), visit("q", 34, "Haircut"),
    visit("q", 120, "Hair colour", 500), visit("q", 80, "Hair colour", 500), visit("q", 42, "Hair colour", 500),
  ];
  const rhythm = buildCounterRhythm(customer("q"), v, ctx);
  const chips = suggestAtCounter(rhythm, [], PRICE_LIST, { gender: "male" });
  assert.ok(chips.length >= 1 && chips.length <= 2);
  assert.ok(chips.some((c) => c.service.id === "s3" && c.kind === "due"), JSON.stringify(chips));
  // Once colour is on the bill it isn't suggested again.
  const after = suggestAtCounter(rhythm, ["Hair colour"], PRICE_LIST, { gender: "male" });
  assert.ok(!after.some((c) => c.service.id === "s3"));
});

test("counter pairs respect who the customer is and the price list", () => {
  const forMan = suggestAtCounter(null, ["Haircut"], PRICE_LIST, { gender: "male" });
  assert.deepEqual(forMan.map((c) => c.service.id), ["s2"]);
  assert.equal(forMan[0].kind, "pair");
  const forWoman = suggestAtCounter(null, ["Haircut"], PRICE_LIST, { gender: "female" });
  assert.ok(!forWoman.some((c) => c.service.id === "s2"), "no beard trim for women");
  assert.deepEqual(suggestAtCounter(null, [], PRICE_LIST), []);
});


/* ------------------------------ Reminders ------------------------------ */

// NOW is Sunday 29 Nov 2026. 32, 60, 88, 116 days ago were Wednesdays.
const WEDNESDAYS = [32, 60, 88, 116];

/** A distinct, valid mobile per test customer (people on one number are one family). */
function phoneFor(id: string): string {
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 100000000;
  return `+9198${String(h).padStart(8, "0")}`;
}

function insightFor(id: string, agos: number[], amount: number, extra: Partial<IntelCustomer> = {}) {
  return analyzeCustomer({
    customer: customer(id, { phone: phoneFor(id), ...extra }),
    visits: agos.map((a) => visit(id, a, "Haircut", amount)),
    ctx,
    learned: new Map(),
  });
}

// 34, 62, 90, 118 days ago were Mondays, so Sunday (today) is their best day.
const MONDAYS = [34, 62, 90, 118];

test("reminders respect consent, replies, cooldown and phone", () => {
  const ok = insightFor("ok", MONDAYS, 300);
  const noConsent = insightFor("nc", MONDAYS, 300, { canMessage: false });
  const badPhone = insightFor("bp", MONDAYS, 300, { phone: "12345" });
  const replied = insightFor("rp", MONDAYS, 300);
  const recent = insightFor("rc", MONDAYS, 300);
  const outreach = new Map([
    ["rp", { lastQualifyingMessageAt: null, hasUnansweredReply: true }],
    ["rc", { lastQualifyingMessageAt: daysAgo(3), hasUnansweredReply: false }],
  ]);
  const { send } = pickReminders([ok, noConsent, badPhone, replied, recent], { now: NOW, timeZone: "Asia/Kolkata", outreach });
  assert.deepEqual(send.map((p) => p.customerId), ["ok"]);
  assert.equal(send[0].opportunityType, "service_reminder");
  assert.ok(send[0].lastVisitAt?.startsWith("2026-10-26"));
});

test("reminders are ranked by expected ₹ and capped", () => {
  const big = insightFor("big", MONDAYS, 1500);
  const small = insightFor("small", MONDAYS, 150);
  const { send } = pickReminders([small, big], { now: NOW, timeZone: "Asia/Kolkata" });
  assert.deepEqual(send.map((p) => p.customerId), ["big", "small"]);
  assert.equal(pickReminders([small, big], { now: NOW, timeZone: "Asia/Kolkata", limit: 1 }).send.length, 1);
});

test("a just-due customer waits for the day before their usual day", () => {
  const wed = insightFor("wed", WEDNESDAYS, 400);
  assert.equal(wed.usualWeekday, 3);
  assert.equal(wed.focus?.status, "due");
  const { send, deferred } = pickReminders([wed], { now: NOW, timeZone: "Asia/Kolkata" });
  assert.equal(send.length, 0);
  assert.equal(deferred.length, 1);
  assert.equal(deferred[0].waitingFor, 2); // Tuesday
  // On Tuesday it goes out.
  const tuesday = new Date("2026-12-01T05:00:00Z");
  const tue = analyzeCustomer({ customer: customer("wed", { phone: "+919830012345" }), visits: WEDNESDAYS.map((a) => visit("wed", a, "Haircut", 400)), ctx: { ...ctx, now: tuesday }, learned: new Map() });
  assert.equal(pickReminders([tue], { now: tuesday, timeZone: "Asia/Kolkata" }).send.length, 1);
});

test("an overdue customer is never made to wait", () => {
  const late = insightFor("late", WEDNESDAYS.map((a) => a + 21), 400);
  assert.equal(late.focus?.status === "overdue" || late.focus?.status === "slipping", true, late.focus?.status ?? "none");
  const { send, deferred } = pickReminders([late], { now: NOW, timeZone: "Asia/Kolkata" });
  assert.equal(send.length, 1);
  assert.equal(deferred.length, 0);
});

test("slow day prefers customers who usually come that weekday", () => {
  const wed = insightFor("wed", WEDNESDAYS, 400);
  const other = insightFor("other", [33, 61, 89, 117], 400); // Tuesdays
  const picks = pickForDay([other, wed], { now: NOW, timeZone: "Asia/Kolkata", targetDate: "2026-12-02" });
  assert.equal(picks[0].customerId, "wed");
  assert.equal(picks[0].usualDay, true);
  assert.ok(picks.some((p) => p.customerId === "other"));
  // Nobody who isn't due by then.
  const fresh = insightFor("fresh", [2, 30, 58], 400);
  assert.ok(!pickForDay([fresh], { now: NOW, timeZone: "Asia/Kolkata", targetDate: "2026-12-02" }).some((p) => p.customerId === "fresh"));
});


test("rhythm wording", () => {
  assert.equal(dueText(27, 31), "due in 4 days");
  assert.equal(dueText(30, 31), "due tomorrow");
  assert.equal(dueText(31, 31), "due today");
  assert.equal(dueText(32, 31), "1 day late");
  assert.equal(dueText(43, 31), "12 days late");
  const i = insightFor("d", MONDAYS, 650);
  const d = describeRhythm(i);
  assert.match(d.every ?? "", /^Usually every \d+ days$/);
  assert.ok(d.stillYoursPct !== null && d.stillYoursPct > 50);
  assert.match(d.value ?? "", /₹650 a visit/);
  assert.equal(d.usualDay, "Usually comes on Mondays");
  assert.equal(d.services[0].label, "Haircut");
  const none = describeRhythm(analyzeCustomer({ customer: customer("n"), visits: [], ctx, learned: new Map() }));
  assert.equal(none.every, null);
});


test("evening line names slipping regulars first", () => {
  const customers = [customer("a", { name: "Ananya Das" }), customer("b", { name: "Rohit Sen" })];
  const visits = [
    ...[200, 172, 144, 116, 88].map((x) => visit("a", x, "Haircut", 400)),
    ...[34, 62, 90, 118].map((x) => visit("b", x, "Haircut", 300)),
  ];
  const b = analyzeBusiness({ customers, visits, ctx });
  const line = eveningInsightLine(b, "en", 1) ?? "";
  assert.match(line, /Ananya/);
  assert.match(line, /slipping away/);
  assert.match(eveningInsightLine(b, "hi", 1) ?? "", /दूर हो रहे/);
  const empty = analyzeBusiness({ customers: [], visits: [], ctx });
  assert.equal(eveningInsightLine(empty, "en", 1), null);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
