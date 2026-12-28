/**
 * Business intelligence, round 4:
 *  - where customers are being lost (a fair comparison, with a chance guard);
 *  - Accelio checks its own 7-day forecast against what happened.
 * Run with `npm test`.
 */
import { analyzeBusiness, insightForecast } from "@/lib/intelligence/business";
import type { IntelContext, IntelCustomer, IntelVisit } from "@/lib/intelligence/engine";
import { LEAK_MIN_REGULARS, findLeaks, type LeakCustomer } from "@/lib/intelligence/leaks";
import { customerVisits, expectedVisits, forecast, forecastToKeep, forecastTrack, teamSize, visitsPerStaffDay, type DailyPoint, type ForecastCustomer, type StoredForecast } from "@/lib/intelligence/owner";
import { median, proportionGap } from "@/lib/intelligence/stats";
import { brainBrief } from "@/lib/intelligence/brain";
import { rebuildBusinessInsight, toSnapshotRow } from "@/lib/intelligence/cache";
import { upliftRange } from "@/lib/offers/planner";
import { addDaysToDateKey, type DateKey } from "@/lib/dates";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
const ok = (cond: boolean, label: string) => eq(cond, true, label);

const NOW = new Date("2026-12-27T06:30:00Z");
const TODAY = "2026-12-27" as DateKey;
const TZ = "Asia/Kolkata";
const ctx: IntelContext = { now: NOW, timeZone: TZ, salonType: "salon" };
const day = (ago: number) => addDaysToDateKey(TODAY, -ago);
const iso = (ago: number, h = 6) => {
  const d = new Date(NOW.getTime() - ago * 86400000);
  d.setUTCHours(h, 30, 0, 0);
  return d.toISOString();
};
const label = (key: string) => (key === "haircut_men" ? "Haircut" : key === "hair_colour" ? "Hair colour" : key);

/**
 * One customer, judged by a visit 90 days ago: `earlier` visits before it,
 * and one more visit 20 days ago if they were kept. `earlier` varies with
 * the index unless given, so customers at every stage are on both sides.
 */
function judged(id: string, i: number, lost: boolean, staff: string, over: Partial<LeakCustomer> & { earlier?: number; services?: string[]; discounted?: boolean; judgedAgo?: number } = {}): LeakCustomer {
  const earlier = over.earlier ?? 1 + (i % 8);
  const at = over.judgedAgo ?? 90;
  const visit = (ago: number, flag = false) => ({ date: day(ago), staff: [staff], services: over.services ?? ["haircut_men"], ...(flag && over.discounted ? { discounted: true } : {}) });
  const occasions = [...Array.from({ length: earlier }, (_, k) => visit(at + (earlier - k) * 14)), visit(at, true), ...(lost ? [] : [visit(20)])];
  return { id, occasions, windowDays: over.windowDays ?? 45, tenure: over.tenure ?? "unknown", earlierVisits: over.earlierVisits ?? 0, monthly: over.monthly ?? 220 };
}

/* --------------------------------- Stats --------------------------------- */
{
  const g = proportionGap(30, 80, 3, 20);
  ok(g.gap > 0.15 && g.gap < 0.25 && g.z > 1.9 && g.z < 2.1 && g.low > 0 && g.high > g.gap, `a clear gap: positive, about 2 standard errors from zero (${g.z.toFixed(2)})`);
  ok(proportionGap(0, 3, 0, 3).z === 0, "equal rates: no gap");
  ok(proportionGap(1, 3, 0, 3).z < 1 && proportionGap(0, 3, 0, 30).z > 0, "tiny groups stay uncertain: 1 of 3 against 0 of 3 is nowhere near proof");
  ok(proportionGap(300, 1000, 150, 1000).z > 7, "big groups: a 15-point gap is beyond doubt");
  const r = upliftRange(30, 80, 3, 20);
  eq([Math.round(r.low * 1000), Math.round(r.high * 1000)], [Math.round(g.low * 1000), Math.round(g.high * 1000)], "offer results use the same formula");
  eq([median([3, 1, 2]), median([4, 1, 2, 3]), median([])], [2, 2.5, null], "median");
}

/* ------------------------------ Leak finder ------------------------------ */
{
  // Too few customers to judge.
  const few = findLeaks({ customers: Array.from({ length: 10 }, (_, i) => judged(`f${i}`, i, true, "Sonu")), today: TODAY, serviceLabel: label });
  eq([few.enough, few.leaks.length, few.judged.regulars], [false, 0, 10], "10 judged regulars: nothing is claimed");
  ok(few.note.includes(String(LEAK_MIN_REGULARS)), `and it says how many are needed (${few.note})`);
}
{
  // 240 regulars at every stage. After Sonu: 12 of 120 never came back. After Raju: 42 of 120.
  const customers: LeakCustomer[] = [];
  for (let i = 0; i < 120; i++) customers.push(judged(`s${i}`, i, i % 10 === 0, "Sonu"));
  for (let i = 0; i < 120; i++) customers.push(judged(`r${i}`, i, i % 20 < 7, "Raju", { monthly: 300 }));
  const rep = findLeaks({ customers, today: TODAY, serviceLabel: label });
  eq([rep.enough, rep.judged.regulars, rep.judged.firstVisits], [true, 240, 0], "240 regulars judged, one visit each");
  eq(rep.usual.regulars, 54 / 240, "22.5% of them did not come back");
  const leak = rep.leaks[0];
  eq([leak?.factor, leak?.value, leak?.group], ["staff", "Raju", "regulars"], "the leak is after visits with Raju");
  eq([leak.n, leak.lost, leak.restN, Math.round(leak.usualRate * 100)], [120, 42, 120, 10], "42 of 120, against a usual 10% for similar customers (120 compared)");
  eq(Math.round(leak.excess), 30, "30 more lost than at the usual rate");
  eq(Math.round(leak.monthly / 100), 90, "worth about 30 × ₹300 a month");
  eq(leak.strength, "clear", "too big a gap to be chance");
  ok(leak.headline === "After a visit with Raju, more regulars don't come back" && /[\u0900-\u097F]/.test(leak.headlineHi), "headline in English and Hindi");
  ok(leak.detail.includes("42 of 120") && leak.detail.includes("the usual is 10%") && leak.detail.includes("₹9,0"), `the detail gives the fair comparison (${leak.detail})`);
  ok(leak.advice.includes("where, not why"), "the advice says it shows where, not why");
  ok(!rep.leaks.some((l) => l.value === "Sonu"), "the staff member who keeps customers is not listed");
  ok(!rep.leaks.some((l) => l.factor === "service"), "everyone had the same service: no service leak");
}
{
  // A difference that is easily chance: 6 of 40 against 8 of 40.
  const customers: LeakCustomer[] = [];
  for (let i = 0; i < 40; i++) customers.push(judged(`s${i}`, i, i < 6, "Sonu"));
  for (let i = 0; i < 40; i++) customers.push(judged(`r${i}`, i, i < 8, "Raju"));
  const rep = findLeaks({ customers, today: TODAY, serviceLabel: label });
  eq([rep.enough, rep.leaks.length], [true, 0], "15% against 20% on 40 customers each: nothing is reported");
  ok(rep.note.startsWith("No place stands out"), `and it says so (${rep.note})`);
}
{
  // Borderline: reported, but only as worth watching (everyone at the same stage, so the numbers are easy to follow).
  const mk = (lostOf24: number) => [
    ...Array.from({ length: 24 }, (_, i) => judged(`n${i}`, i, i < lostOf24, "Nadeem", { earlier: 3 })),
    ...Array.from({ length: 96 }, (_, i) => judged(`s${i}`, i, i < 14, "Sonu", { earlier: 3 })),
  ];
  const rep = findLeaks({ customers: mk(10), today: TODAY, serviceLabel: label });
  eq(rep.leaks.map((l) => [l.value, l.strength]), [["Nadeem", "watch"]], "10 of 24 (42%) against 15%: worth watching, not clear");
  ok(rep.leaks[0].detail.includes("could still be chance"), "and the text says it could be chance");
  // One fewer is no longer enough: about 1 in 70 by chance, and many things are compared at once.
  eq(findLeaks({ customers: mk(9), today: TODAY, serviceLabel: label }).leaks.length, 0, "9 of 24 (38%) against 15%: not reported");
  // A tiny group is never reported, however bad it looks.
  const tiny = [...mk(0).filter((c) => !c.id.startsWith("n")), ...Array.from({ length: 8 }, (_, i) => judged(`t${i}`, i, true, "Tina", { earlier: 3 }))];
  ok(!findLeaks({ customers: tiny, today: TODAY, serviceLabel: label }).leaks.some((l) => l.value === "Tina"), "8 customers, all lost: too few to say anything");
}
{
  // Like with like. Raju serves the newer customers (1 earlier visit: 4 in 10 leave whoever serves them);
  // Sonu serves the veterans (8+ visits: 1 in 20 leave). A plain comparison would blame Raju.
  const customers: LeakCustomer[] = [];
  for (let i = 0; i < 60; i++) customers.push(judged(`rn${i}`, i, i % 5 < 2, "Raju", { earlier: 1 }));
  for (let i = 0; i < 20; i++) customers.push(judged(`rv${i}`, i, i === 0, "Raju", { earlier: 9 }));
  for (let i = 0; i < 20; i++) customers.push(judged(`sn${i}`, i, i % 5 < 2, "Sonu", { earlier: 1 }));
  for (let i = 0; i < 60; i++) customers.push(judged(`sv${i}`, i, i % 20 === 0, "Sonu", { earlier: 9 }));
  const rep = findLeaks({ customers, today: TODAY, serviceLabel: label });
  const raw = (staff: string) => {
    const mine = customers.filter((c) => c.occasions[0].staff[0] === staff);
    return mine.filter((c) => c.occasions[c.occasions.length - 1].date === day(90)).length / mine.length;
  };
  ok(raw("Raju") > 0.3 && raw("Sonu") < 0.15, `plainly, Raju loses ${Math.round(raw("Raju") * 100)}% and Sonu ${Math.round(raw("Sonu") * 100)}%`);
  eq(rep.leaks.length, 0, "but new customers leave as often with Sonu and veterans as rarely with Raju: Raju is not blamed");
}
{
  // The staple service: nearly every visit includes a haircut, so there is no fair "rest" to compare it with.
  const customers: LeakCustomer[] = [];
  for (let i = 0; i < 90; i++) customers.push(judged(`h${i}`, i, i % 2 === 0, "Sonu", { services: ["haircut_men"] }));
  for (let i = 0; i < 20; i++) customers.push(judged(`o${i}`, i, false, "Sonu", { services: ["custom:head massage"] }));
  const rep = findLeaks({ customers, today: TODAY, serviceLabel: label });
  ok(!rep.leaks.some((l) => l.factor === "service"), "a service in more than 7 of 10 visits is never called a leak");
}
{
  // How a customer is judged.
  const base = Array.from({ length: 60 }, (_, i) => judged(`b${i}`, i, i < 9, "Sonu"));
  const judgedOf = (extra: LeakCustomer[]) => findLeaks({ customers: [...base, ...extra], today: TODAY, serviceLabel: label }).judged;
  const one = (c: LeakCustomer) => [judgedOf([c]).regulars, judgedOf([c]).firstVisits];
  eq(judgedOf([]).regulars, 60, "60 regulars");
  eq(one(judged("loyal", 0, false, "Sonu", { earlier: 30 })), [61, 0], "a regular with 32 visits counts once, not 32 times");
  eq(one({ ...judged("recent", 0, true, "Sonu", { earlier: 0, judgedAgo: 10 }), tenure: "existing" }), [60, 0], "a visit inside the return window can't be judged yet");
  eq(one(judged("old", 0, true, "Sonu", { judgedAgo: 400 })), [60, 0], "a customer whose last visit was over 9 months ago is left out (old news)");
  eq(one(judged("new1", 0, true, "Sonu", { earlier: 0, tenure: "new" })), [60, 1], "a new customer's first visit goes in the first-visit group");
  eq(one(judged("unk", 0, true, "Sonu", { earlier: 0, tenure: "unknown" })), [60, 0], "a first bill in the salon's first weeks is in neither group");
  eq(one(judged("reg", 0, true, "Sonu", { earlier: 0, tenure: "existing" })), [61, 0], "a register customer's first bill is a regular's visit");
  eq(one(judged("reg2", 0, true, "Sonu", { earlier: 0, tenure: "new", earlierVisits: 2 })), [61, 0], "visits known from the register count as earlier visits");
  eq(one(judged("nowin", 0, true, "Sonu", { windowDays: 0 })), [60, 0], "no return window known: not judged");
  eq(findLeaks({ customers: [judged("x", 0, true, "Sonu"), ...base], today: TODAY, serviceLabel: label }).usual.regulars, 10 / 61, "no visit after the judged one: lost");
  eq(findLeaks({ customers: [judged("y", 0, false, "Sonu"), ...base], today: TODAY, serviceLabel: label }).usual.regulars, 9 / 61, "a visit after it: kept");
}
{
  // First visits: new customers who start with a colour come back less than those who start with a haircut.
  const customers: LeakCustomer[] = [];
  for (let i = 0; i < 60; i++) customers.push(judged(`h${i}`, i, i < 24, "Sonu", { earlier: 0, tenure: "new" }));
  for (let i = 0; i < 30; i++) customers.push(judged(`c${i}`, i, i < 25, "Sonu", { earlier: 0, tenure: "new", services: ["hair_colour"] }));
  const rep = findLeaks({ customers, today: TODAY, serviceLabel: label });
  eq([rep.judged.firstVisits, rep.judged.regulars], [90, 0], "90 first visits judged");
  const leak = rep.leaks.find((l) => l.factor === "service")!;
  eq([leak.group, leak.value, leak.lost, leak.n, Math.round(leak.usualRate * 100), leak.restN], ["first_visits", "Hair colour", 25, 30, 40, 60], "25 of 30 colour first-timers never returned, against a usual 40% (60 compared)");
  eq(leak.headline, "New customers who start with Hair colour come back less", "headline for a first-visit leak");
}
{
  // Busy days. 12 busy days with 10 judged visits each (half never came back); 100 normal days with
  // 2 each (1 in 5 lost). Everyone had 2 visits long before, so all are at the same stage.
  const customers: LeakCustomer[] = [];
  const one = (id: string, judgedAgo: number, lost: boolean): LeakCustomer => ({
    id,
    occasions: [
      { date: day(330), staff: ["Sonu"], services: ["haircut_men"] },
      { date: day(300), staff: ["Sonu"], services: ["haircut_men"] },
      { date: day(judgedAgo), staff: ["Sonu"], services: ["haircut_men"] },
      ...(lost ? [] : [{ date: day(20), staff: ["Sonu"], services: ["haircut_men"] }]),
    ],
    windowDays: 45,
    tenure: "unknown",
    earlierVisits: 0,
    monthly: 200,
  });
  for (let d = 0; d < 12; d++) for (let k = 0; k < 10; k++) customers.push(one(`busy${d}-${k}`, 100 + d, k < 5));
  for (let d = 0; d < 100; d++) for (let k = 0; k < 2; k++) customers.push(one(`norm${d}-${k}`, 130 + d, (d * 2 + k) % 10 < 2));
  const rep = findLeaks({ customers, today: TODAY, serviceLabel: label });
  const busy = rep.leaks.find((l) => l.factor === "busy_day");
  ok(busy != null && busy.n === 120 && busy.lost === 60 && busy.strength === "clear", `busy days: 60 of 120 lost, clear (${busy?.lost} of ${busy?.n})`);
  ok(busy!.headline.includes("busiest days") && busy!.advice.includes("extra hand"), "with advice about waiting and an extra hand");
  ok(rep.leaks.length <= 4, "at most 4 leaks are listed");
}

/* --------- The whole engine: bills in, a named leak and a plan out -------- */
{
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  const add = (id: string, staff: string, ages: number[]) => {
    customers.push({ id, name: `Customer ${id}`, phone: `+9198${String(30000000 + customers.length)}`, gender: "male", canMessage: true, lastMessagedAt: null });
    for (const ago of ages) visits.push({ customerId: id, at: iso(ago), service: "Haircut", amount: 250, billId: `b-${id}-${ago}`, staff });
  };
  // A year of bills. Every regular came about monthly until 100 days ago. Since then most came again
  // (two weeks ago); 6 of Sonu's 80 and 32 of Raju's 80 did not.
  const history = (i: number) => Array.from({ length: 2 + (i % 7) }, (_, k) => 100 + (2 + (i % 7) - k) * 30);
  for (let i = 0; i < 80; i++) add(`s${i}`, "Sonu", [...history(i), 100, ...(i % 13 === 0 && i < 70 ? [] : [14])]);
  for (let i = 0; i < 80; i++) add(`r${i}`, "Raju", [...history(i), 100, ...(i % 5 < 2 ? [] : [14])]);
  const b = analyzeBusiness({ customers, visits, ctx });
  const rep = b.leaks!;
  ok(rep.enough && rep.judged.regulars === 160, `160 regulars judged from their bills (${rep.judged.regulars})`);
  const leak = rep.leaks[0];
  eq([leak?.value, leak?.factor, leak?.strength, leak?.lost, leak?.n], ["Raju", "staff", "clear", 32, 80], "the engine names the leak: after visits with Raju, 32 of 80");
  ok(leak.usualRate < 0.12, `against a usual ${Math.round(leak.usualRate * 100)}% for similar customers`);
  ok(leak.monthly > 3000, `and prices it (₹${leak.monthly} a month)`);

  const brief = brainBrief({ today: TODAY, insight: b, offers: null, target: null, busy: null, role: "owner" });
  const move = brief.actions.find((a) => a.kind === "leak");
  ok(move != null && move.title.includes("Raju") && move.impact === leak.monthly && move.href === "/insights", "Accelio's plan for the week includes it for the owner");
  ok(!brainBrief({ today: TODAY, insight: b, offers: null, target: null, busy: null, role: "manager" }).actions.some((a) => a.kind === "leak"), "but not for a manager (it names a staff member)");

  // Stored and read back with the rest of the day's answers.
  const row = toSnapshotRow("biz", TODAY, { ...b, forecastTrack: { checks: [], typicalMiss: null, lean: null, correction: 1.1, text: null } }, NOW.toISOString(), { forecast7: { customers: 61.5, sales: 15400 } });
  eq(row.summary.forecast7, { customers: 61.5, sales: 15400 }, "the day's forecast is kept in the stored summary");
  const back = rebuildBusinessInsight(b.customers, JSON.parse(JSON.stringify(row.summary)));
  eq([back.leaks?.leaks[0]?.value, back.forecastTrack?.correction], ["Raju", 1.1], "leaks and the forecast check survive the round trip through the database");
  const old = rebuildBusinessInsight(b.customers, { ...JSON.parse(JSON.stringify(row.summary)), leaks: undefined, forecastTrack: undefined });
  eq([old.leaks, old.forecastTrack], [null, null], "answers stored before this round read as 'nothing yet'");
}

/* ----------------------- The forecast checks itself ---------------------- */
const series = (days: number, f: (ago: number) => { visits: number; sales: number }): DailyPoint[] =>
  Array.from({ length: days }, (_, i) => {
    const ago = days - i;
    return { date: day(ago), newCustomers: 0, ...f(ago) };
  });
{
  // 60 days at 10 visits and ₹2,500 a day: a week is 70 visits, ₹17,500.
  const daily = series(60, () => ({ visits: 10, sales: 2500 }));
  const stored: StoredForecast[] = [
    { day: day(8), customers: 70, sales: 17500 },
    { day: day(15), customers: 63, sales: 15000 },
    { day: day(22), customers: 77, sales: 19000 },
    { day: day(3), customers: 70, sales: 17500 }, // too recent: its 7 days aren't over
  ];
  const t = forecastTrack(stored, daily, TODAY);
  eq(t.checks.map((c) => c.day), [day(8), day(15), day(22)], "one check a week, newest first; a forecast whose week isn't over is not judged");
  eq(t.checks.map((c) => [c.expectedCustomers, c.cameCustomers]), [[70, 70], [63, 70], [77, 70]], "expected against the 7 days that followed");
  eq(t.checks[0].actualSales, 17500, "and the ₹");
  eq(Math.round((t.typicalMiss ?? 0) * 100), 9, "usually within 9%");
  eq(t.correction, 1, "misses on both sides: no correction");
  ok(t.text != null && t.text.includes("last 3 weeks") && t.text.includes("within 9%"), `plain text (${t.text})`);
}
{
  // Forecasts ran 20% low week after week: the next ones are raised part of the way, more as the checks add up.
  const daily = series(70, () => ({ visits: 12, sales: 3000 }));
  const stored: StoredForecast[] = [8, 15, 22, 29].map((ago) => ({ day: day(ago), customers: 70, sales: 17500 }));
  const three = forecastTrack(stored.slice(0, 3), daily, TODAY);
  eq(three.correction, 1.1, "after 3 checks new forecasts are raised 10% (half-way)");
  const t = forecastTrack(stored, daily, TODAY);
  eq(t.checks.length, 4, "4 checks");
  eq(Math.round((t.lean ?? 0) * 100), 20, "20% more came than forecast");
  eq(Math.round(t.correction * 1000), 1114, "after 4, a little more (4 parts in 7 of the lean)");
  const eight = forecastTrack([8, 15, 22, 29, 36, 43, 50, 57].map((ago) => ({ day: day(ago), customers: 70, sales: 17500 })), daily, TODAY);
  eq(Math.round(eight.correction * 1000), 1145, "after 8, about three quarters: never the whole lean on a few weeks' evidence");
  ok(t.text!.includes("ran 20% low") && t.text!.includes("raised"), `and it says so (${t.text})`);
  // Ran high: lowered, but never by more than a fifth.
  const high = forecastTrack([8, 15, 22, 29].map((ago) => ({ day: day(ago), customers: 200, sales: 50000 })), daily, TODAY);
  eq(high.correction, 0.8, "a big over-forecast is corrected by at most 20%");
  ok(high.text!.includes("high") && high.text!.includes("lowered"), "and says lowered");
  // Two checks are not enough to correct.
  eq(forecastTrack(stored.slice(0, 2), daily, TODAY).correction, 1, "two checks: no correction yet");
  eq(forecastTrack(stored.slice(0, 1), daily, TODAY).typicalMiss, null, "one check: no 'usually within' yet");
  ok(forecastTrack(stored.slice(0, 1), daily, TODAY).text!.includes("One forecast checked"), "and it says one has been checked");
  eq(forecastTrack([], daily, TODAY).text, null, "nothing stored: nothing to say");
}
{
  const daily = series(60, () => ({ visits: 10, sales: 2500 }));
  // The morning run was missed on the exact day: the day before will do.
  const t = forecastTrack([{ day: day(9), customers: 70, sales: 17500 }, { day: day(15), customers: 70, sales: 17500 }], daily, TODAY);
  eq(t.checks.map((c) => c.day), [day(9), day(15)], "a missed morning: the day before is used");
  // A forecast for a week the daily series doesn't cover (bills had not started) is skipped.
  const short = series(10, () => ({ visits: 10, sales: 2500 }));
  eq(forecastTrack([{ day: day(15), customers: 70, sales: 17500 }], short, TODAY).checks.length, 0, "days Accelio never saw can't be checked");
  // Tiny forecasts can't be judged in percent.
  eq(forecastTrack([{ day: day(8), customers: 3, sales: 600 }], daily, TODAY).checks.length, 0, "a forecast of 3 customers is too small to judge");
  // Mixed weeks with a small overall lean: left alone.
  const mixed = forecastTrack(
    [
      { day: day(8), customers: 60, sales: 15000 },
      { day: day(15), customers: 80, sales: 20000 },
      { day: day(22), customers: 66, sales: 16500 },
      { day: day(29), customers: 74, sales: 18500 },
    ],
    daily,
    TODAY
  );
  eq(mixed.correction, 1, "a mix of high and low weeks is not corrected");
}
{
  // The loop as it really runs: each morning's forecast is kept as the owner saw it, with the correction in it.
  // The engine on its own says 70 a week; 84 come, week after week.
  const daily = series(120, () => ({ visits: 12, sales: 3000 }));
  const kept: StoredForecast[] = [];
  const corrections: number[] = [];
  const shownMiss: number[] = [];
  for (let ago = 71; ago >= 1; ago -= 7) {
    // "Today" moves forward a week at a time; what was kept before is judged.
    const today = day(ago);
    const t = forecastTrack(kept, daily, today);
    corrections.push(t.correction);
    if (t.typicalMiss != null) shownMiss.push(t.typicalMiss);
    kept.push({ day: today, customers: Math.round(70 * t.correction * 10) / 10, sales: Math.round(17500 * t.correction), factor: t.correction });
  }
  const last = corrections[corrections.length - 1];
  eq(corrections.slice(0, 3), [1, 1, 1], "nothing is corrected until three forecasts have been judged");
  ok(last > 1.12 && last <= 1.16, `the correction settles near three quarters of the 20% lean (${corrections.map((c) => c.toFixed(3)).join(", ")})`);
  const tail = corrections.slice(-4);
  ok(Math.max(...tail) - Math.min(...tail) < 0.02, "and stays there: a corrected forecast is not mistaken for a good one and un-corrected again");
  ok(corrections.every((c, i) => i === 0 || c >= corrections[i - 1] - 0.001), "it never swings back and forth on the way");
  ok(shownMiss[0] > 0.15 && shownMiss[shownMiss.length - 1] < 0.08, `what the owner sees gets closer (usually within ${Math.round(shownMiss[0] * 100)}% → ${Math.round(shownMiss[shownMiss.length - 1] * 100)}%)`);
  const now = forecastTrack(kept, daily, day(-6));
  ok(now.text!.includes("On its own the forecast runs about 20% low") && now.text!.includes("raises it to match"), `and the card explains the standing correction (${now.text})`);
  eq(Math.round((now.ownLean ?? 0) * 100), 20, "the lean is always measured on the forecast before its correction");
  // A forecast stored before corrections were kept (no factor) is read as uncorrected.
  eq(forecastTrack([8, 15, 22].map((ago) => ({ day: day(ago), customers: 70, sales: 17500 })), daily, TODAY).correction, 1.1, "old stored forecasts still work");
  eq(forecastTrack([8, 15, 22].map((ago) => ({ day: day(ago), customers: 70, sales: 17500, factor: 0 })), daily, TODAY).correction, 1.1, "a nonsense factor is read as none");
}
{
  // What is kept each morning: the 7 days after today.
  // A salon in its first weeks: the forecast goes by what its days have looked like.
  const daily = series(40, (ago) => ({ visits: ago % 7 === 0 ? 14 : 9, sales: ago % 7 === 0 ? 3500 : 2250 })).map((p) => ({ ...p, warmup: true }));
  const f = forecast({ customers: [], daily, today: TODAY });
  ok(f.basis === "pattern" && f.next7.customers > 60, `a forecast to work with (${f.next7.customers} customers)`);
  const keep = forecastToKeep(f)!;
  const sum = f.days.slice(1, 8).reduce((a, d) => a + d.customers, 0);
  eq(keep.customers, Math.round(sum * 10) / 10, "days 1 to 7 are kept (today is not: it is partly over when the run is late)");
  eq([keep.factor, forecastToKeep(f, 1.1234567)!.factor, forecastToKeep(f, null)!.factor, forecastToKeep(f, -2)!.factor], [1, 1.123, 1, 1], "with the correction that was in it");
  ok(keep.sales > 0, "with the ₹");
  eq(forecastToKeep({ ...f, days: f.days.slice(0, 5) }), null, "a forecast shorter than 8 days can't be kept");
  // The correction scales every day of a new forecast.
  const raised = forecast({ customers: [], daily, today: TODAY, correction: 1.1 });
  ok(Math.abs(raised.next7.customers - f.next7.customers * 1.1) <= 1 && raised.next7.sales > f.next7.sales, `a 1.1 correction raises the forecast 10% (${f.next7.customers} → ${raised.next7.customers})`);
  eq(forecast({ customers: [], daily, today: TODAY, correction: 0 }).next7, f.next7, "a nonsense correction is ignored");
  const viaInsight = insightForecast({ customers: [], daily, perStaff: null, forecastTrack: { checks: [], typicalMiss: null, lean: 0.2, correction: 1.1, text: null } }, TODAY);
  eq(viaInsight.next7, raised.next7, "screens use the corrected forecast");
  eq(insightForecast({ customers: [], daily, perStaff: null }, TODAY).next7, f.next7, "no check yet: the plain forecast");
}

/* ------------- A month has more than one visit in it (forecast) ---------- */
{
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const tenDays = { days: 10, sigma: 0.25 };
  const monthly = { days: 30, sigma: 0.25 };
  // Someone who comes every 10 days and is due today.
  const month = expectedVisits(10, tenDays, 0.97, 12, 30);
  ok(sum(month) > 2.2 && sum(month) < 3.3, `every 10 days = 2 to 3 visits in the next 30 days, not 1 (${sum(month).toFixed(2)})`);
  ok(month.every((v) => v >= 0), "never a negative chance");
  // A monthly customer who came the day before yesterday: next to nothing this week, about a coin's toss this month.
  const week = expectedVisits(2, monthly, 0.97, 8, 7);
  ok(sum(week) < 0.02, `a monthly customer who just came is not expected this week (${sum(week).toFixed(3)})`);
  const theirMonth = sum(expectedVisits(2, monthly, 0.97, 8, 30));
  ok(theirMonth > 0.4 && theirMonth < 0.75, `and once, maybe, in the next 30 days (${theirMonth.toFixed(2)})`);
  // The first 7 days of a 30-day forecast are the 7-day forecast: what is kept each morning doesn't depend on the horizon.
  const first7 = expectedVisits(10, tenDays, 0.97, 12, 30).slice(0, 7);
  eq(first7.map((v) => v.toFixed(6)), expectedVisits(10, tenDays, 0.97, 12, 7).map((v) => v.toFixed(6)), "a longer horizon doesn't change the nearer days");
  // More days can only add visits.
  ok(sum(expectedVisits(10, tenDays, 0.97, 12, 60)) > sum(month), "60 days hold more visits than 30");
  eq(sum(expectedVisits(10, tenDays, 0, 12, 30)), 0, "someone who is surely gone is expected never");
  ok(sum(expectedVisits(400, monthly, 0.05, 8, 30)) < 0.05, "a monthly customer not seen for 400 days adds next to nothing");
  eq(sum(expectedVisits(-3, tenDays, 0.97, 12, 7)) > 0, true, "a bad 'days since' doesn't break it");
  // A one-time visitor is less sure to keep coming than a regular, visit after visit.
  ok(sum(expectedVisits(10, tenDays, 0.9, 1, 60)) < sum(expectedVisits(10, tenDays, 0.9, 12, 60)), "after each return a regular is likelier to come again than a newcomer");

  // The forecast for a salon whose regulars come every 10 days.
  const cycle = { days: 10, low: 8, high: 13, sigma: 0.25, confidence: "high" as const, source: "personal" as const, gaps: 8 };
  const regulars: ForecastCustomer[] = Array.from({ length: 40 }, (_, i) => ({ occasions: 9, daysSince: 1 + (i % 10), cycle, stillWithUs: 0.96, averageTicket: 150, valueTicket: 150, status: "early" as const }));
  const f30 = forecast({ customers: regulars, daily: [], today: TODAY });
  ok(f30.next30.customers > 90 && f30.next30.customers < 125, `40 regulars every 10 days = about 100 visits in 30 days (${f30.next30.customers}); counting each once would say 40`);
  ok(f30.next7.customers > 20 && f30.next7.customers < 32, `and about 26 in the next 7 (${f30.next7.customers})`);
  ok(Math.abs(f30.next30.sales - f30.next30.customers * 150) < 150 * 2, "₹ follow the visits");
  eq(forecast({ customers: regulars, daily: [], today: TODAY, days: 7 }).next7, f30.next7, "the 7-day number is the same whichever horizon is asked for");

  // Services that never share a day are followed one by one, once each has been had twice.
  const beard = { key: "beard_trim", label: "Beard trim", discreet: false, occasions: 12, lastDate: day(9), daysSince: 9, cycle: { ...cycle }, status: "due" as const, averageAmount: 100 };
  const haircut = { key: "haircut", label: "Haircut", discreet: false, occasions: 5, lastDate: day(4), daysSince: 4, cycle: { ...cycle, days: 30, low: 24, high: 38 }, status: "early" as const, averageAmount: 250 };
  const overall = { ...cycle, days: 8, low: 4, high: 12, sigma: 0.45 };
  const apart: ForecastCustomer = { occasions: 17, daysSince: 4, cycle: overall, stillWithUs: 0.97, averageTicket: 150, valueTicket: 150, status: "early", services: [beard, haircut] };
  const beardOnly = sum(expectedVisits(9, beard.cycle, 0.97, 12, 30));
  const haircutOnly = sum(expectedVisits(4, haircut.cycle, 0.97, 5, 30));
  ok(Math.abs(sum(customerVisits(apart, 30)) - (beardOnly + haircutOnly)) < 0.01, `beard trims and haircuts on different days: both rhythms are counted (${sum(customerVisits(apart, 30)).toFixed(2)} = ${beardOnly.toFixed(2)} + ${haircutOnly.toFixed(2)})`);
  // The same two services always had together are one visit, not two.
  const together: ForecastCustomer = { ...apart, occasions: 12, services: [beard, { ...haircut, occasions: 12 }] };
  eq(sum(customerVisits(together, 30)).toFixed(4), sum(expectedVisits(4, overall, 0.97, 12, 30)).toFixed(4), "always together: one rhythm, their own");
  // A service had once is not a rhythm yet.
  const once: ForecastCustomer = { ...apart, occasions: 13, services: [beard, { ...haircut, occasions: 1 }] };
  eq(sum(customerVisits(once, 30)).toFixed(4), sum(expectedVisits(4, overall, 0.97, 13, 30)).toFixed(4), "a service had once doesn't split the customer in two");
  // No services known (older stored answers): the customer's own rhythm.
  eq(sum(customerVisits({ ...apart, services: undefined }, 30)).toFixed(4), sum(expectedVisits(4, overall, 0.97, 17, 30)).toFixed(4), "without the services, the overall rhythm");
  // The register's count makes a customer a known regular.
  ok(sum(customerVisits({ ...apart, services: undefined, occasions: 1, knownVisits: 20 }, 60)) > sum(customerVisits({ ...apart, services: undefined, occasions: 1 }, 60)), "20 visits in the register count for more than 1 bill");
}

/* -------------------- Staff needed: this year's salon, this team --------- */
{
  // A salon that was quiet a year ago (2 staff, 6 visits a day) and is busy now (3 staff, 18 a day).
  const staffDays = new Map<string, { staff: Set<string>; visits: number }>();
  for (let ago = 300; ago > 84; ago--) staffDays.set(day(ago), { staff: new Set(["Sonu", "Raju"]), visits: 6 });
  for (let ago = 84; ago >= 1; ago--) staffDays.set(day(ago), { staff: new Set(["Sonu", "Raju", "Imran"]), visits: 18 });
  eq(visitsPerStaffDay(staffDays), 3, "over all its history one person seems to handle 3 customers a day");
  eq(visitsPerStaffDay(staffDays, day(84)), 6, "going by the last 12 weeks it is 6: that is the salon next week's staffing is for");
  eq(teamSize(staffDays, day(84)), 3, "and the team is 3");
  // Too few recent days with staff on the bills: fall back to all of them rather than say nothing.
  const fewRecent = new Map(staffDays);
  for (let ago = 84; ago >= 6; ago--) fewRecent.delete(day(ago));
  eq(visitsPerStaffDay(fewRecent, day(84)), 3, "five recent days are too few to go by: the whole history is used");
  eq(teamSize(fewRecent, day(84)), null, "and the team size is not guessed from five days");
  eq(teamSize(new Map(), day(84)), null, "no staff on any bill: no team size");

  // The forecast never asks for more staff than the team has.
  const daily = series(60, (ago) => ({ visits: ago % 7 === 0 ? 30 : 16, sales: ago % 7 === 0 ? 7500 : 4000 })).map((p) => ({ ...p, warmup: true }));
  const plain = forecast({ customers: [], daily, today: TODAY, perStaff: 6 });
  const capped = forecast({ customers: [], daily, today: TODAY, perStaff: 6, team: 3 });
  const busiest = plain.days.slice(0, 7).reduce((a, d) => ((d.staffNeeded ?? 0) > (a.staffNeeded ?? 0) ? d : a));
  ok((busiest.staffNeeded ?? 0) >= 5, `without the team size the busiest day asks for ${busiest.staffNeeded} staff`);
  const same = capped.days.find((d) => d.date === busiest.date)!;
  eq([same.staffNeeded, same.full], [3, true], "with a team of 3 it says 3, and marks the day as needing everyone");
  ok(capped.days.every((d) => (d.staffNeeded ?? 0) <= 3), "no day asks for more people than the salon has");
  const normal = capped.days.find((d) => !d.full)!;
  ok(normal.staffNeeded === 3 || normal.staffNeeded === 2 ? normal.full === undefined : true, "a day the team can handle is not marked");
  eq(capped.next7, plain.next7, "the customers and ₹ expected are the same: only the staffing advice changes");
  eq(forecast({ customers: [], daily, today: TODAY, perStaff: 6, team: 0 }).days[0].staffNeeded, plain.days[0].staffNeeded, "a nonsense team size is ignored");
  eq(insightForecast({ customers: [], daily, perStaff: 6, team: 3 }, TODAY).days.every((d) => (d.staffNeeded ?? 0) <= 3), true, "screens get the capped figure");
  // The team size survives being stored and read back.
  const b = analyzeBusiness({ customers: [], visits: [], ctx: { now: NOW, timeZone: "Asia/Kolkata", salonType: "salon" } });
  const row = toSnapshotRow("biz", TODAY, { ...b, team: 4 }, NOW.toISOString(), {});
  eq(rebuildBusinessInsight(b.customers, JSON.parse(JSON.stringify(row.summary))).team, 4, "the team size is kept with the stored answers");
  eq(rebuildBusinessInsight(b.customers, { ...JSON.parse(JSON.stringify(row.summary)), team: undefined }).team, null, "answers stored before this read as 'not known'");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
