/**
 * Owner intelligence: health, forecast, staff, services, unusual days,
 * corrections, confidence and the question box. `npm test`.
 */
import assert from "node:assert/strict";
import { dailySeries, detectPriceChange, forecast, serviceTrends, unusualDay, visitsPerStaffDay, weeklyHealth, type DailyPoint } from "../src/lib/intelligence/owner";
import { analyzeBusiness } from "../src/lib/intelligence/business";
import { analyzeCustomer, overrideBlock, refreshOutreach, type IntelContext, type IntelCustomer, type IntelVisit } from "../src/lib/intelligence/engine";
import { answerQuestion, matchIntent } from "../src/lib/intelligence/ask";
import { describeRhythm } from "../src/lib/intelligence/describe";
import { unusualAlertLine } from "../src/lib/intelligence/owner-lines";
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
const customer = (id: string, over: Partial<IntelCustomer> = {}): IntelCustomer => ({ id, name: id, phone: "+919800000003", gender: "male", canMessage: true, lastMessagedAt: null, ...over });
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000 - 3 * 3600000).toISOString();
const visit = (customerId: string, ago: number, service = "Haircut", amount = 300, staff: string | null = null): IntelVisit => ({ customerId, at: daysAgo(ago), service, amount, billId: null, staff });

function series(days: number, f: (i: number, date: string) => Partial<DailyPoint>): DailyPoint[] {
  const out: DailyPoint[] = [];
  for (let i = days; i >= 1; i--) {
    const date = addDaysToDateKey(TODAY, -i);
    out.push({ date, sales: 0, visits: 0, newCustomers: 0, ...f(i, date) });
  }
  return out;
}

const demo = generateDemoSalon(400, NOW, 9);
const demoCustomers = demo.customers.map((c) => customer(c.key, { gender: c.gender, canMessage: c.whatsappConsent }));
const demoVisits = demo.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff }));
const demoInsight = analyzeBusiness({ customers: demoCustomers, visits: demoVisits, ctx });

/* ------------------------------ Health ---------------------------------- */

test("health needs 5 weeks; a drop shows up in what changed", () => {
  assert.equal(weeklyHealth({ daily: series(20, () => ({ sales: 1000, visits: 5 })), retentionScore: 0.8, monthlyAtRisk: 0 }).score, null);
  const daily = series(40, (i) => (i <= 7 ? { sales: 600, visits: 3, newCustomers: 0 } : { sales: 1000, visits: 5, newCustomers: 1 }));
  const h = weeklyHealth({ daily, retentionScore: 0.8, monthlyAtRisk: 2000 });
  assert.ok(h.score != null && h.score < 60, `score ${h.score}`);
  assert.ok(h.changes.some((c) => /Sales down 40%/.test(c)), JSON.stringify(h.changes));
  assert.equal(h.parts.length, 5);
  const steady = weeklyHealth({ daily: series(40, () => ({ sales: 1000, visits: 5, newCustomers: 1 })), retentionScore: 0.85, monthlyAtRisk: 500 });
  assert.ok((steady.score ?? 0) >= 60);
  assert.match(steady.changes[0], /steady week/);
});

test("daily series from the simulated salon covers 120 days", () => {
  const d = demoInsight.daily;
  assert.equal(d.length, 120);
  assert.ok(d.reduce((a, p) => a + p.visits, 0) > 300);
  assert.equal(dailySeries(new Map(), TODAY, 10).length, 10);
});

/* ------------------------------ Forecast -------------------------------- */

test("forecast: plausible totals, every day present, staff needed when capacity known", () => {
  const f = forecast({ customers: demoInsight.customers, daily: demoInsight.daily, today: TODAY, perStaff: 6 });
  assert.equal(f.days.length, 30);
  const recentWeek = demoInsight.daily.slice(-7).reduce((a, p) => a + p.visits, 0);
  assert.ok(f.next7.customers > recentWeek * 0.4 && f.next7.customers < recentWeek * 2.5, `${f.next7.customers} vs recent ${recentWeek}`);
  assert.ok(f.next30.sales > f.next7.sales);
  assert.ok(f.days.every((d) => d.staffNeeded != null && d.staffNeeded >= 1));
  const lost = forecast({ customers: [{ occasions: 3, daysSince: 400, cycle: { days: 30, low: 20, high: 40, sigma: 0.3, confidence: "high", source: "personal", gaps: 2 }, stillWithUs: 0, averageTicket: 300, status: "lost" }], daily: [], today: TODAY, days: 7 });
  assert.equal(lost.next7.customers, 0);
});

test("visits per staff day needs 10 days of data", () => {
  const m = new Map<string, { staff: Set<string>; visits: number }>();
  for (let i = 0; i < 12; i++) m.set(`2026-11-${String(i + 1).padStart(2, "0")}`, { staff: new Set(["A", "B"]), visits: 12 });
  assert.equal(visitsPerStaffDay(m), 6);
  assert.equal(visitsPerStaffDay(new Map()), null);
});

/* ------------------------------ Staff ----------------------------------- */

test("staff scorecard has add-on rate only with 20+ visits", () => {
  const withRate = demoInsight.staff.filter((s) => s.addOnRate != null);
  assert.ok(withRate.length >= 1);
  assert.ok(withRate.every((s) => s.visits90 >= 20 && s.addOnRate! >= 0 && s.addOnRate! <= 1));
});

/* ------------------------------ Services -------------------------------- */

test("service trends: growing vs fading, brings-back and price change", () => {
  const lines = [
    ...Array.from({ length: 30 }, (_, i) => ({ key: "facial", label: "Facial", customerId: `f${i}`, date: addDaysToDateKey(TODAY, -(i % 80) - 1), amount: 800 })),
    ...Array.from({ length: 10 }, (_, i) => ({ key: "facial", label: "Facial", customerId: `g${i}`, date: addDaysToDateKey(TODAY, -100 - i), amount: 800 })),
    ...Array.from({ length: 5 }, (_, i) => ({ key: "hair_spa", label: "Hair spa", customerId: `h${i}`, date: addDaysToDateKey(TODAY, -(i * 10) - 1), amount: 900 })),
    ...Array.from({ length: 25 }, (_, i) => ({ key: "hair_spa", label: "Hair spa", customerId: `h${i}`, date: addDaysToDateKey(TODAY, -95 - i * 3), amount: 900 })),
  ];
  const firsts = new Map(Array.from({ length: 10 }, (_, i) => [`g${i}`, { date: addDaysToDateKey(TODAY, -100 - i), keys: ["facial"], returned: i < 7 }]));
  const t = serviceTrends(lines, firsts, TODAY);
  const facial = t.find((x) => x.key === "facial");
  const spa = t.find((x) => x.key === "hair_spa");
  assert.equal(facial?.trend, "growing");
  assert.equal(spa?.trend, "fading");
  assert.equal(facial?.bringsBack, 0.7);
  const priceLines = [
    ...Array.from({ length: 20 }, (_, i) => ({ key: "x", label: "X", customerId: `a${i}`, date: addDaysToDateKey(TODAY, -100 - (i % 25)), amount: 200 })),
    ...Array.from({ length: 12 }, (_, i) => ({ key: "x", label: "X", customerId: `b${i}`, date: addDaysToDateKey(TODAY, -70 - (i % 25)), amount: 250 })),
  ];
  const pc = detectPriceChange(priceLines, TODAY);
  assert.ok(pc);
  assert.equal(pc.from, 200);
  assert.equal(pc.to, 250);
});

/* ---------------------------- Unusual days ------------------------------ */

test("unusual day: low cash and high discount vs the same weekday", () => {
  const days = [];
  for (let w = 1; w <= 8; w++) days.push({ date: addDaysToDateKey(TODAY, -7 * w), total: 5000, cash: 3000, discount: 100, bills: 15 });
  days.push({ date: TODAY, total: 5000, cash: 500, discount: 900, bills: 15 });
  const alerts = unusualDay(days, TODAY);
  assert.deepEqual(alerts.map((a) => a.kind).sort(), ["high_discount", "low_cash"]);
  assert.match(unusualAlertLine(alerts[0], "hi"), /ध्यान दें/);
  assert.match(unusualAlertLine(alerts[0], "en"), /Worth a look/);
  assert.deepEqual(unusualDay(days.slice(0, 2).concat([{ date: TODAY, total: 5000, cash: 500, discount: 900, bills: 15 }]), TODAY), [], "needs 4 weeks of history");
  const normal = [...days.slice(0, 8), { date: TODAY, total: 5200, cash: 3100, discount: 120, bills: 16 }];
  assert.deepEqual(unusualDay(normal, TODAY), []);
});

/* ---------------------------- Corrections ------------------------------- */

test("moved away: lost, no reminders, not counted at risk", () => {
  const visits = [100, 72, 44].map((a) => visit("m", a));
  const overrides = new Map([["m", { kind: "moved_away" as const, until: null }]]);
  const i = analyzeCustomer({ customer: customer("m"), visits, ctx: { ...ctx, overrides }, learned: new Map() });
  assert.equal(i.status, "lost");
  assert.equal(i.canRemindNow, false);
  assert.equal(i.monthlyAtRisk, 0);
  assert.equal(i.nextVisit, null);
  const refreshed = refreshOutreach(i, customer("m"), ctx);
  assert.equal(refreshed.canRemindNow, false, "stored insight keeps the owner's block");
});

test("pause blocks until the date; don't remind always; comes less often stretches the cycle", () => {
  assert.match(overrideBlock({ kind: "pause", until: "2026-12-10" }, TODAY) ?? "", /paused until/);
  assert.equal(overrideBlock({ kind: "pause", until: "2026-11-01" }, TODAY), null);
  assert.match(overrideBlock({ kind: "do_not_remind", until: null }, TODAY) ?? "", /not to remind/);
  const visits = [visit("s", 40, "Haircut", 300)];
  const plain = analyzeCustomer({ customer: customer("s"), visits, ctx, learned: new Map() });
  const stretched = analyzeCustomer({ customer: customer("s"), visits, ctx: { ...ctx, overrides: new Map([["s", { kind: "comes_less_often" as const, until: null }]]) }, learned: new Map() });
  assert.ok((stretched.cycle?.days ?? 0) > (plain.cycle?.days ?? 0));
  assert.ok(stretched.reasons.some((r) => /come less often/.test(r)));
});

/* ----------------------------- Confidence ------------------------------- */

test("customer card explains why and how confident", () => {
  const one = analyzeCustomer({ customer: customer("o"), visits: [visit("o", 20)], ctx, learned: new Map() });
  const r = describeRhythm(one);
  assert.equal(r.trust?.label, "Early guess");
  assert.ok(r.why.length >= 1);
  const many = analyzeCustomer({ customer: customer("p"), visits: [0, 1, 2, 3, 4, 5, 6].map((i) => visit("p", 10 + i * 28)), ctx, learned: new Map() });
  assert.equal(describeRhythm(many).trust?.level, "high");
});

/* ---------------------------- Question box ------------------------------ */

test("questions map to answers in several languages", () => {
  assert.equal(matchIntent("Who stopped coming this month?"), "stopped_coming");
  assert.equal(matchIntent("kaun nahi aa raha"), "stopped_coming");
  assert.equal(matchIntent("কারা আসছে না"), "stopped_coming");
  assert.equal(matchIntent("Who is due this week?"), "due");
  assert.equal(matchIntent("best customers"), "best_customers");
  assert.equal(matchIntent("नए ग्राहक"), "new_customers");
  assert.equal(matchIntent("how much did I earn"), "sales");
  assert.equal(matchIntent("slowest day"), "slow_day");
  assert.equal(matchIntent("how busy next week"), "forecast");
  assert.equal(matchIntent("what is the weather"), null);
});

test("answers come from the data", () => {
  for (const q of ["Who stopped coming?", "Who is due this week?", "best customers", "new customers this month", "sales this week", "slowest day", "which staff", "which services are growing", "how busy next week", "money at risk"]) {
    const a = answerQuestion(q, demoInsight, TODAY);
    assert.notEqual(a.intent, "unknown", q);
    assert.ok(a.text.length > 10, q);
  }
  const best = answerQuestion("best customers", demoInsight, TODAY);
  assert.ok(best.items.length > 0 && best.items[0].href?.startsWith("/customers/"));
  assert.equal(answerQuestion("tell me a joke", demoInsight, TODAY).intent, "unknown");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
