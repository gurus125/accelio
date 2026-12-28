/**
 * Business intelligence, round 4:
 *  - where customers are being lost (a fair comparison, with a chance guard);
 *  - Accelio checks its own 7-day forecast against what happened.
 * Run with `npm test`.
 */
import { analyzeBusiness, insightForecast } from "@/lib/intelligence/business";
import type { IntelContext, IntelCustomer, IntelVisit } from "@/lib/intelligence/engine";
import { LEAK_MIN_FIRST_VISITS, LEAK_MIN_REGULAR_VISITS, findLeaks, type LeakCustomer } from "@/lib/intelligence/leaks";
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

/** A small seeded random number generator, so every run of the tests sees the same salons. */
function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface SimVisit {
  /** Days before today. */
  ago: number;
  /** 0 for a customer's first visit ever. */
  index: number;
  staff: string;
  service: string;
  discounted: boolean;
}

/**
 * A simulated salon for the leak finder. Each customer starts some day in
 * the last 400 and then comes again and again at about their own gap;
 * after each visit there is a chance (`leave`) that it was their last.
 * Half are old customers from the register, half are new ones Accelio saw
 * arrive. What the finder should and should not see is decided here, by
 * `leave`, and nowhere else.
 */
function salon(opts: {
  seed: number;
  customers?: number;
  /** Their usual gap in days. */
  gap?: (r: () => number) => number;
  /** How long ago they first came (default: any day in the last 400). */
  start?: (r: () => number, i: number) => number;
  staff?: (v: { ago: number; index: number; customer: number }, r: () => number) => string;
  service?: (v: { ago: number; index: number; customer: number; gap: number }, r: () => number) => string;
  discounted?: (v: { ago: number; index: number }, r: () => number) => boolean;
  /** The chance this visit is their last. */
  leave: (v: SimVisit) => number;
  /** Mark some customers as moved away (by index). */
  movedAway?: (i: number) => boolean;
}): LeakCustomer[] {
  const r = rng(opts.seed);
  const out: LeakCustomer[] = [];
  for (let i = 0; i < (opts.customers ?? 800); i++) {
    const gap = opts.gap ? opts.gap(r) : 24 + Math.floor(r() * 12);
    const isNew = r() < 0.5;
    let ago = opts.start ? opts.start(r, i) : 20 + Math.floor(r() * 380);
    const occasions: LeakCustomer["occasions"] = [];
    let index = 0;
    while (ago >= 1) {
      const staff = opts.staff ? opts.staff({ ago, index, customer: i }, r) : ["Sonu", "Raju", "Imran"][Math.floor(r() * 3)];
      const service = opts.service ? opts.service({ ago, index, customer: i, gap }, r) : r() < 0.6 ? "haircut_men" : "beard_trim";
      const discounted = opts.discounted ? opts.discounted({ ago, index }, r) : false;
      occasions.push({ date: day(ago), staff: staff ? [staff] : [], services: service ? [service] : [], ...(discounted ? { discounted: true } : {}) });
      const first = index === 0 && isNew;
      if (r() < opts.leave({ ago, index: first ? 0 : Math.max(1, index), staff, service, discounted })) break;
      ago -= Math.max(3, Math.round(gap * (0.85 + r() * 0.3)));
      index++;
    }
    out.push({ id: `c${i}`, occasions, windowDays: Math.round(gap * 1.45), tenure: isNew ? "new" : "existing", earlierVisits: isNew ? 0 : Math.floor(r() * 12), monthly: 250, ...(opts.movedAway?.(i) ? { movedAway: true } : {}) });
  }
  return out;
}
/** Nothing going on: a new customer does not return half the time, a regular 6% of the time, whoever serves them. */
const steady = (v: SimVisit) => (v.index === 0 ? 0.5 : 0.06);
const leaksOf = (customers: LeakCustomer[]) => findLeaks({ customers, today: TODAY, serviceLabel: label });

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
  // Too few visits to judge.
  const few = leaksOf(salon({ seed: 1, customers: 12, leave: steady }));
  eq([few.enough, few.leaks.length], [false, 0], "a dozen customers: nothing is claimed");
  ok(few.note.includes(String(LEAK_MIN_REGULAR_VISITS)) && few.note.includes(String(LEAK_MIN_FIRST_VISITS)), `and it says how many are needed (${few.note})`);
}
{
  // How a visit is judged: every visit old enough, on the same clock.
  const v = (ago: number, staff = "Sonu") => ({ date: day(ago), staff: [staff], services: ["haircut_men"] });
  const base = salon({ seed: 2, customers: 300, leave: steady });
  const judgedWith = (extra: LeakCustomer[]) => leaksOf([...base, ...extra]).judged;
  const zero = judgedWith([]);
  const added = (c: Partial<LeakCustomer> & Pick<LeakCustomer, "occasions">) => {
    const j = judgedWith([{ id: "x", windowDays: 40, tenure: "existing", earlierVisits: 0, monthly: 200, ...c }]);
    return [j.regulars - zero.regulars, j.firstVisits - zero.firstVisits];
  };
  eq(added({ occasions: [v(200), v(170), v(140), v(110), v(80), v(50), v(20)] }), [6, 0], "a regular with 7 visits is judged on the 6 whose time to return has passed (not the one 20 days ago)");
  eq(added({ occasions: [v(30)] }), [0, 0], "a visit still inside the return window can't be judged yet");
  eq(added({ occasions: [v(400), v(300)] }), [0, 0], "visits from over 9 months ago are old news");
  eq(added({ occasions: [v(150)], tenure: "new" }), [0, 1], "a new customer's first visit goes in the first-visit group");
  eq(added({ occasions: [v(150), v(120), v(90)], tenure: "new" }), [2, 1], "and stays there whatever came later: their later visits are a regular's");
  eq(added({ occasions: [v(150)], tenure: "unknown" }), [0, 0], "a first bill in the salon's first weeks is in neither group");
  eq(added({ occasions: [v(150)], tenure: "new", earlierVisits: 2 }), [1, 0], "visits known from the register count as earlier visits");
  eq(added({ occasions: [v(150)], windowDays: 0 }), [0, 0], "no return window known: not judged");
  eq(added({ occasions: [v(150), v(120)], movedAway: true }), [0, 0], "a customer the owner marked as moved away is left out altogether");
  // Came back in time, came back late, never came back.
  const rate = (occasions: LeakCustomer["occasions"]) => leaksOf([{ id: "only", windowDays: 40, tenure: "existing", earlierVisits: 3, monthly: 200, occasions }]).usual.regulars;
  eq(rate([v(150), v(120)]), 1 / 2, "back after 30 days: that visit kept them (the later one, with nothing after it, did not)");
  eq(rate([v(200), v(120)]), 2 / 2, "back after 80 days when 40 is their usual: late counts as not back in time");
}
{
  // The first-visit group measures first visits: about half of new customers return here, and the card must say so.
  for (const seed of [3, 4, 5]) {
    const rep = leaksOf(salon({ seed, leave: steady }));
    ok(rep.usual.firstVisits != null && Math.abs(rep.usual.firstVisits - 0.5) < 0.09, `seed ${seed}: about half of ${rep.judged.firstVisits} new customers did not come back (${Math.round((rep.usual.firstVisits ?? 0) * 100)}%), as in the salon`);
    ok(rep.usual.regulars != null && rep.usual.regulars > 0.04 && rep.usual.regulars < 0.14, `seed ${seed}: about 6% of regulars' visits are their last, plus the odd late return (${Math.round((rep.usual.regulars ?? 0) * 100)}%)`);
  }
}
{
  // Nothing is going on in any of these salons. Whoever serves them, customers leave at the same rate.
  // Each is a way the calendar could fool a check that judged lost and kept customers on different clocks.
  const quiet: [string, (seed: number) => LeakCustomer[]][] = [
    ["a steady salon", (seed) => salon({ seed, leave: steady })],
    ["a staff member on leave from 78 to 57 days ago", (seed) => salon({ seed, leave: steady, staff: (v, r) => (v.ago <= 78 && v.ago >= 57 ? ["Sonu", "Raju"][Math.floor(r() * 2)] : ["Sonu", "Raju", "Imran"][Math.floor(r() * 3)]) })],
    ["a staff member on leave from 95 to 45 days ago", (seed) => salon({ seed, leave: steady, staff: (v, r) => (v.ago <= 95 && v.ago >= 45 ? ["Sonu", "Raju"][Math.floor(r() * 2)] : ["Sonu", "Raju", "Imran"][Math.floor(r() * 3)]) })],
    ["a staff member who left 120 days ago", (seed) => salon({ seed, leave: steady, staff: (v, r) => (v.ago < 120 ? ["Sonu", "Raju"][Math.floor(r() * 2)] : ["Sonu", "Raju", "Imran"][Math.floor(r() * 3)]) })],
    ["a new hire 110 days ago", (seed) => salon({ seed, leave: steady, staff: (v, r) => (v.ago > 110 ? ["Sonu", "Raju"][Math.floor(r() * 2)] : ["Sonu", "Raju", "Nadeem"][Math.floor(r() * 3)]) })],
    ["half the first bills discounted for one month, 4 to 5 months ago", (seed) => salon({ seed, leave: steady, discounted: (v, r) => v.ago >= 120 && v.ago <= 150 && r() < 0.5 })],
    ["a salon that is shrinking (most customers started long ago)", (seed) => salon({ seed, leave: steady, start: (r) => 120 + Math.floor(Math.pow(r(), 0.5) * 280) })],
    ["threading every 15 days beside facials every 45", (seed) => salon({ seed, leave: steady, gap: (r) => (r() < 0.5 ? 15 : 45), service: (v) => (v.gap === 15 ? "threading" : "facial") })],
  ];
  for (const [what, make] of quiet) {
    const found: string[] = [];
    for (const seed of [11, 12, 13, 14, 15, 16]) for (const l of leaksOf(make(seed)).leaks) if (l.strength === "clear") found.push(`seed ${seed}: ${l.headline} (${l.lost} of ${l.n})`);
    eq(found, [], `${what}: nothing is called a clear leak in any of 6 runs`);
  }
}
{
  // How often does a salon with nothing going on get anything listed at all? About 1 in 10 is the promise for
  // "worth watching", 1 in 100 for "clear" (the bar rises with the number of comparisons made).
  let watched = 0;
  let clear = 0;
  let compared = 0;
  const runs = 60;
  for (let seed = 100; seed < 100 + runs; seed++) {
    const rep = leaksOf(salon({ seed, customers: 500, leave: steady }));
    compared += rep.compared ?? 0;
    if (rep.leaks.length) watched++;
    if (rep.leaks.some((l) => l.strength === "clear")) clear++;
  }
  ok(compared / runs >= 6, `about ${Math.round(compared / runs)} comparisons are made per salon`);
  ok(watched <= 9, `of ${runs} salons with nothing going on, ${watched} get something listed (the promise is about 1 in 10)`);
  ok(clear <= 2, `and ${clear} get a "clear" (the promise is about 1 in 100)`);
}
{
  // A real leak among regulars: after a visit with Raju a regular is three times as likely not to return.
  let found = 0;
  const sizes: number[] = [];
  for (const seed of [21, 22, 23, 24, 25, 26]) {
    const customers = salon({ seed, leave: (v) => (v.index === 0 ? 0.5 : v.staff === "Raju" ? 0.18 : 0.06) });
    const rep = leaksOf(customers);
    const leak = rep.leaks.find((l) => l.factor === "staff" && l.value === "Raju" && l.group === "regulars");
    if (leak) {
      found++;
      // The truth: Raju's visits lose 12 points more than the others'.
      sizes.push(leak.excess / leak.n);
      ok(leak.rate > leak.usualRate && leak.lost <= leak.n && leak.stillAway <= leak.lost && leak.excess >= 3, `seed ${seed}: the numbers hang together (${leak.lost} of ${leak.n}, usual ${Math.round(leak.usualRate * 100)}%, ${leak.excess} more, ${leak.stillAway} still away)`);
    }
    ok(!rep.leaks.some((l) => l.factor === "staff" && l.value !== "Raju" && l.strength === "clear"), `seed ${seed}: nobody else is called a clear leak`);
  }
  eq(found, 6, "it is found in 6 of 6 runs");
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  ok(mean > 0.08 && mean < 0.16, `and sized about right: ${Math.round(mean * 100)} points more than usual (the truth is 12, plus a few who came late)`);
}
{
  // A real leak among new customers: first served by Raju, 72% never return; by the others, 40%.
  let found = 0;
  const excessShare: number[] = [];
  for (const seed of [31, 32, 33, 34, 35, 36]) {
    const rep = leaksOf(salon({ seed, leave: (v) => (v.index === 0 ? (v.staff === "Raju" ? 0.72 : 0.4) : 0.06) }));
    const leak = rep.leaks.find((l) => l.group === "first_visits" && l.factor === "staff" && l.value === "Raju");
    if (!leak) continue;
    found++;
    excessShare.push(leak.excess / leak.n);
    ok(leak.rate > 0.6 && leak.rate < 0.85 && leak.usualRate > 0.3 && leak.usualRate < 0.52, `seed ${seed}: ${Math.round(leak.rate * 100)}% against a usual ${Math.round(leak.usualRate * 100)}% (the truth: 72% against 40%)`);
  }
  ok(found >= 5, `found in ${found} of 6 runs`);
  const mean = excessShare.reduce((a, b) => a + b, 0) / Math.max(1, excessShare.length);
  ok(mean > 0.22 && mean < 0.42, `the excess is about a third of his new customers (${Math.round(mean * 100)}%; the truth is 32%)`);
}
{
  // Wording, on a leak made by hand so every number can be followed: one stage, one period.
  const v = (ago: number, staff: string) => ({ date: day(ago), staff: [staff], services: ["haircut_men"] });
  const customers: LeakCustomer[] = [];
  const one = (id: string, staff: string, lost: "back" | "late" | "gone") =>
    customers.push({ id, windowDays: 40, tenure: "existing", earlierVisits: 5, monthly: 300, occasions: lost === "back" ? [v(70, staff), v(40, staff)] : lost === "late" ? [v(70, staff), v(20, "Sonu")] : [v(70, staff)] });
  for (let i = 0; i < 60; i++) one(`r${i}`, "Raju", i < 18 ? "gone" : i < 24 ? "late" : "back");
  for (let i = 0; i < 120; i++) one(`s${i}`, "Sonu", i < 12 ? "gone" : "back");
  const rep = leaksOf(customers);
  const leak = rep.leaks.find((l) => l.value === "Raju")!;
  // Raju's 60 visits 70 days ago: 24 not followed by a return in time (18 gone, 6 late). Sonu's 120: 12 gone.
  // The return visits (40 and 20 days ago) are too recent to be judged themselves.
  eq([leak.group, leak.factor, leak.n, leak.lost, leak.stillAway], ["regulars", "staff", 60, 24, 18], "60 of Raju's visits judged: 24 not followed by a return in time, 18 of those customers still away");
  eq(Math.round(leak.rate * 100), 40, "40% of his visits");
  eq(leak.excess, Math.round((leak.rate - leak.usualRate) * leak.n), "the excess is the gap times his visits, as one whole number");
  eq(leak.monthly, Math.round((leak.excess * (18 * 300)) / 24 / 10) * 10, "₹ counts only those who are still away (18 of the 24), not the ones who came late");
  ok(leak.headline === "After a visit with Raju, more regulars are late or lost" && /[\u0900-\u097F]/.test(leak.headlineHi), "headline in English and Hindi");
  ok(leak.detail.includes("After 60 visits by regulars with Raju") && leak.detail.includes("24 times (40%)") && leak.detail.includes("18 of the 24 have not been back since; the others came late"), `the detail says what was counted (${leak.detail})`);
  ok(leak.detail.includes(`about ${leak.excess} more than usual`) && leak.detail.includes("If they stay away") && leak.detail.includes("in the same months"), "with one figure for the excess, a conditional ₹, and the fair comparison named");
  ok(leak.advice.includes("where, not why"), "the advice says it shows where, not why");
  ok(!rep.leaks.some((l) => l.value === "Sonu"), "the staff member who keeps customers is not listed");
}
{
  // Like with like. Raju serves the newer customers (1 earlier visit: 3 in 10 leave whoever serves them);
  // Sonu serves the veterans (8+ visits: 1 in 20 leave). A plain comparison would blame Raju.
  const v = (ago: number, staff: string) => ({ date: day(ago), staff: [staff], services: ["haircut_men"] });
  const customers: LeakCustomer[] = [];
  const add = (id: string, staff: string, earlier: number, lost: boolean) =>
    customers.push({ id, windowDays: 40, tenure: "existing", earlierVisits: earlier, monthly: 250, occasions: lost ? [v(70, staff)] : [v(70, staff), v(40, staff)] });
  for (let i = 0; i < 90; i++) add(`rn${i}`, "Raju", 1, i % 10 < 3);
  for (let i = 0; i < 30; i++) add(`rv${i}`, "Raju", 9, i % 20 === 0);
  for (let i = 0; i < 30; i++) add(`sn${i}`, "Sonu", 1, i % 10 < 3);
  for (let i = 0; i < 90; i++) add(`sv${i}`, "Sonu", 9, i % 20 === 0);
  const raw = (staff: string) => {
    const mine = customers.filter((c) => c.occasions[0].staff[0] === staff);
    return mine.filter((c) => c.occasions.length === 1).length / mine.length;
  };
  ok(raw("Raju") > 0.2 && raw("Sonu") < 0.13, `plainly, Raju loses ${Math.round(raw("Raju") * 100)}% and Sonu ${Math.round(raw("Sonu") * 100)}%`);
  eq(leaksOf(customers).leaks.length, 0, "but new customers leave as often with Sonu and veterans as rarely with Raju: Raju is not blamed");
}
{
  // Visits with nothing fair to compare them with are left out of the count, the usual rate and the ₹.
  // Raju: 40 visits by customers with 1 earlier visit (20 lost) and 30 by veterans (12 lost).
  // Sonu: 150 visits by veterans (15 lost) and nobody with 1 earlier visit.
  const v = (ago: number, staff: string) => ({ date: day(ago), staff: [staff], services: ["haircut_men"] });
  const customers: LeakCustomer[] = [];
  const add = (id: string, staff: string, earlier: number, lost: boolean) =>
    customers.push({ id, windowDays: 40, tenure: "existing", earlierVisits: earlier, monthly: 250, occasions: lost ? [v(70, staff)] : [v(70, staff), v(40, staff)] });
  for (let i = 0; i < 40; i++) add(`rn${i}`, "Raju", 1, i < 20);
  for (let i = 0; i < 30; i++) add(`rv${i}`, "Raju", 9, i < 12);
  for (let i = 0; i < 150; i++) add(`sv${i}`, "Sonu", 9, i < 15);
  const leak = leaksOf(customers).leaks.find((l) => l.value === "Raju")!;
  eq([leak.n, leak.lost, Math.round(leak.usualRate * 100)], [30, 12, 10], "only his 30 veteran visits have a comparison: 12 lost against a usual 10%");
  eq(leak.excess, 9, "about 9 more than usual, not the 26 a count of all 70 would claim");
}
{
  // A staff member is compared with other staff, not with bills that name nobody.
  const v = (ago: number, staff: string | null) => ({ date: day(ago), staff: staff ? [staff] : [], services: ["haircut_men"] });
  const customers: LeakCustomer[] = [];
  const add = (id: string, staff: string | null, lost: boolean) =>
    customers.push({ id, windowDays: 40, tenure: "existing", earlierVisits: 5, monthly: 250, occasions: lost ? [v(70, staff)] : [v(70, staff), v(40, staff)] });
  for (let i = 0; i < 80; i++) add(`r${i}`, "Raju", i < 24);
  for (let i = 0; i < 80; i++) add(`s${i}`, "Sonu", i < 22);
  for (let i = 0; i < 300; i++) add(`n${i}`, null, i < 6);
  const rep = leaksOf(customers);
  eq(rep.leaks.filter((l) => l.factor === "staff").length, 0, "Raju (30%) and Sonu (28%) are alike; 300 bills with no staff on them (2% lost) don't make both look bad");
}
{
  // The staple service: nearly every visit includes a haircut, so there is no fair "rest" to compare it with.
  const rep = leaksOf(salon({ seed: 41, leave: (v) => (v.index === 0 ? 0.5 : v.service === "haircut_men" ? 0.14 : 0.04), service: (_v, r) => (r() < 0.85 ? "haircut_men" : "head_massage") }));
  ok(!rep.leaks.some((l) => l.factor === "service" && l.value === "Haircut"), "a service in more than 7 of 10 visits is never called a leak");
}
{
  // A first visit on a discount: half the first bills are discounted, and those customers return less (70% never, against 40%).
  let found = 0;
  for (const seed of [51, 52, 53, 54]) {
    const rep = leaksOf(salon({ seed, discounted: (v, r) => v.index === 0 && r() < 0.5, leave: (v) => (v.index === 0 ? (v.discounted ? 0.7 : 0.4) : 0.06) }));
    const leak = rep.leaks.find((l) => l.factor === "discounted");
    if (leak) {
      found++;
      eq([leak.group, leak.headline], ["first_visits", "New customers who first came on a discount come back less"], `seed ${seed}: a first-visit leak, in plain words`);
    }
    ok(!rep.leaks.some((l) => l.factor === "discounted" && l.group === "regulars"), `seed ${seed}: a regular's discount is never judged (it may be a reward, or an offer sent because they were slipping)`);
  }
  ok(found >= 3, `found in ${found} of 4 runs`);
}
{
  // Busy days: on days with far more visits than usual, new customers return less.
  const v = (ago: number) => ({ date: day(ago), staff: ["Sonu"], services: ["haircut_men"] });
  const customers: LeakCustomer[] = [];
  // 14 busy days, 10 new customers each (7 never return); 150 normal days, 2 each (1 in 3 never returns).
  for (let d = 0; d < 14; d++) for (let k = 0; k < 10; k++) customers.push({ id: `b${d}-${k}`, windowDays: 40, tenure: "new", earlierVisits: 0, monthly: 220, occasions: k < 7 ? [v(60 + d * 7)] : [v(60 + d * 7), v(60 + d * 7 - 25)] });
  for (let d = 0; d < 150; d++) {
    if (d % 7 === 0) continue;
    for (let k = 0; k < 2; k++) customers.push({ id: `n${d}-${k}`, windowDays: 40, tenure: "new", earlierVisits: 0, monthly: 220, occasions: (d + k) % 3 === 0 ? [v(60 + d)] : [v(60 + d), v(60 + d - 25)] });
  }
  const rep = leaksOf(customers);
  const busy = rep.leaks.find((l) => l.factor === "busy_day");
  ok(busy != null && busy.group === "first_visits" && busy.strength === "clear" && busy.rate > 0.6, `busy days: ${busy?.lost} of ${busy?.n} new customers did not return, clear`);
  ok(busy!.headline.includes("busiest days") && busy!.advice.includes("extra hand"), "with advice about waiting and an extra hand");
}
{
  // Never more than four, the clear ones first.
  const rep = leaksOf(salon({ seed: 61, customers: 1500, leave: (v) => (v.index === 0 ? (v.staff === "Raju" ? 0.8 : 0.4) : v.staff === "Raju" ? 0.25 : v.service === "beard_trim" ? 0.16 : 0.05) }));
  ok(rep.leaks.length >= 2 && rep.leaks.length <= 4, `${rep.leaks.length} leaks listed in a salon with several real ones (4 at most)`);
  ok(rep.leaks.every((l, i) => i === 0 || !(l.strength === "clear" && rep.leaks[i - 1].strength === "watch")), "clear ones come before the ones worth watching");
}

/* --------- The whole engine: bills in, a named leak and a plan out -------- */
{
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  const add = (id: string, visitsWith: [number, string][]) => {
    customers.push({ id, name: `Customer ${id}`, phone: `+9198${String(30000000 + customers.length)}`, gender: "male", canMessage: true, lastMessagedAt: null });
    for (const [ago, staff] of visitsWith) visits.push({ customerId: id, at: iso(ago), service: "Haircut", amount: 250, billId: `b-${id}-${ago}`, staff });
  };
  // A year of bills, a visit about every 30 days, served by Sonu or Raju in turn. After a visit with Raju,
  // one customer in four never returns; after Sonu, one in thirty.
  const r = rng(7);
  for (let i = 0; i < 260; i++) {
    const list: [number, string][] = [];
    let ago = 330 + Math.floor(r() * 30);
    let k = 0;
    while (ago >= 1) {
      const staff = (i + k) % 2 === 0 ? "Sonu" : "Raju";
      list.push([ago, staff]);
      if (r() < (staff === "Raju" ? 0.25 : 0.033)) break;
      ago -= 28 + Math.floor(r() * 5);
      k++;
    }
    add(`c${i}`, list);
  }
  const b = analyzeBusiness({ customers, visits, ctx });
  const rep = b.leaks!;
  ok(rep.enough && rep.judged.regulars > 400, `${rep.judged.regulars} visits by regulars judged from their bills`);
  const leak = rep.leaks[0];
  eq([leak?.value, leak?.factor, leak?.group, leak?.strength], ["Raju", "staff", "regulars", "clear"], "the engine names the leak: after visits with Raju");
  ok(leak.rate > 0.17 && leak.usualRate < 0.1, `${Math.round(leak.rate * 100)}% against a usual ${Math.round(leak.usualRate * 100)}% (the truth: 25% against 3%)`);
  ok(leak.monthly > 3000, `and prices it, if they stay away (₹${leak.monthly} a month)`);

  const brief = brainBrief({ today: TODAY, insight: b, offers: null, target: null, busy: null, role: "owner" });
  const move = brief.actions.find((a) => a.kind === "leak");
  ok(move != null && move.title.includes("Raju") && move.href === "/insights", "Accelio's plan for the week includes it for the owner");
  eq(move!.impact, null, "without adding its ₹ to 'to win this week': those customers are already late or gone");
  ok(!brief.headline.includes(String(leak.monthly.toLocaleString("en-IN"))), `so the week's headline does not count it (${brief.headline})`);
  ok(!brainBrief({ today: TODAY, insight: b, offers: null, target: null, busy: null, role: "manager" }).actions.some((a) => a.kind === "leak"), "but not for a manager (it names a staff member)");
  // A customer the owner marked as moved away is not held against whoever served them last.
  const gone = customers.filter((c) => visits.filter((v) => v.customerId === c.id).slice(-1)[0]?.staff === "Raju").slice(0, 40);
  const withOverrides = analyzeBusiness({ customers, visits, ctx: { ...ctx, overrides: new Map(gone.map((c) => [c.id, { kind: "moved_away" as const, until: null }])) } });
  ok((withOverrides.leaks?.judged.regulars ?? 0) < rep.judged.regulars, "customers marked 'moved away' are left out of the check");
  // "Worth watching" is a line under the plan, not a move.
  const watchOnly = { ...b, leaks: { ...rep, leaks: [{ ...leak, strength: "watch" as const }] } };
  const calm = brainBrief({ today: TODAY, insight: watchOnly, offers: null, target: null, busy: null, role: "owner" });
  ok(!calm.actions.some((a) => a.kind === "leak") && calm.watch.some((w) => w.startsWith("Worth watching") && w.includes("could still be chance") && w.includes(`about ${leak.excess} more than usual`)), "a leak that could be chance is only a 'worth watching' line");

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
  eq(Math.round((t.typicalMiss ?? 0) * 100), 10, "usually within 10% of the customers who came");
  eq(t.correction, 1, "misses on both sides: no correction");
  ok(t.text != null && t.text.includes("3 past weeks") && t.text.includes("within 10%"), `plain text (${t.text})`);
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
  ok(t.text!.includes("ran 17% low") && t.text!.includes("raised"), `and it says so, measured against who came: 70 forecast, 84 came (${t.text})`);
  // Ran high: lowered, but never by more than a fifth.
  const high = forecastTrack([8, 15, 22, 29].map((ago) => ({ day: day(ago), customers: 200, sales: 50000 })), daily, TODAY);
  eq(high.correction, 0.8, "a big over-forecast is corrected by at most 20%");
  ok(high.text!.includes("about double what came") && high.text!.includes("lowered"), `and says so in words that fit (${high.text})`);
  // Two checks are not enough to correct.
  eq(forecastTrack(stored.slice(0, 2), daily, TODAY).correction, 1, "two checks: no correction yet");
  eq(forecastTrack(stored.slice(0, 1), daily, TODAY).typicalMiss, null, "one check: no 'usually within' yet");
  ok(forecastTrack(stored.slice(0, 1), daily, TODAY).text!.includes("One forecast checked"), "and it says one has been checked");
  eq(forecastTrack([], daily, TODAY).text, null, "nothing stored: nothing to say");
}
{
  const daily = series(60, () => ({ visits: 10, sales: 2500 }));
  // The morning run was missed on the exact day: the day before will do.
  const t = forecastTrack([{ day: day(9), customers: 70, sales: 17500 }, { day: day(16), customers: 70, sales: 17500 }], daily, TODAY);
  eq(t.checks.map((c) => c.day), [day(9), day(16)], "a missed morning: the day before is used");
  eq(forecastTrack([{ day: day(8), customers: 70, sales: 17500 }, { day: day(14), customers: 70, sales: 17500 }], daily, TODAY).checks.map((c) => c.day), [day(8)], "two checks never share a day: a forecast whose week overlaps the next one is left out");
  // A week the salon was shut, and days not uploaded yet, say nothing about the forecast.
  const shut = series(70, (ago) => (ago >= 16 && ago <= 22 ? { visits: 0, sales: 0 } : { visits: 10, sales: 2500 }));
  const st = forecastTrack([8, 15, 22, 29, 36].map((ago) => ({ day: day(ago), customers: 70, sales: 17500 })), shut, TODAY);
  ok(!st.checks.some((c) => c.cameCustomers < 60) && st.correction === 1, `a closed week is not read as a miss (${st.checks.length} checks, correction ${st.correction})`);
  const weeklyOff = series(70, (ago) => (ago % 7 === 0 ? { visits: 0, sales: 0 } : { visits: 12, sales: 3000 }));
  eq(forecastTrack([8, 15, 22].map((ago) => ({ day: day(ago), customers: 72, sales: 18000 })), weeklyOff, TODAY).checks.length, 3, "a salon shut one day every week is still checked");
  const late = series(70, (ago) => (ago <= 20 ? { visits: 0, sales: 0 } : { visits: 10, sales: 2500 }));
  const lt = forecastTrack([8, 15, 22, 29, 36].map((ago) => ({ day: day(ago), customers: 70, sales: 17500 })), late, TODAY);
  ok(lt.checks.every((c) => c.cameCustomers === 70) && lt.correction === 1, "bills not uploaded for the last 20 days: those weeks wait, they are not 'came 0'");
  // One freak week does not move the correction.
  const freak = series(70, (ago) => (ago >= 23 && ago <= 29 ? { visits: 30, sales: 7500 } : { visits: 10, sales: 2500 }));
  eq(forecastTrack([8, 15, 22, 29, 36, 43].map((ago) => ({ day: day(ago), customers: 70, sales: 17500 })), freak, TODAY).correction, 1, "one freak week in six: no correction");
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
  ok(now.text!.includes("On its own the forecast runs 17% low") && now.text!.includes("raises it to match"), `and the card explains the standing correction (${now.text})`);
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
  ok(sum(customerVisits(apart, 30)) > beardOnly + 0.3 && sum(customerVisits(apart, 30)) <= beardOnly + haircutOnly + 0.01, `beard trims and haircuts on different days: both rhythms are counted (${sum(customerVisits(apart, 30)).toFixed(2)}, of ${beardOnly.toFixed(2)} + ${haircutOnly.toFixed(2)})`);
  // A service they stopped having long ago adds next to nothing, even though they still come for the other.
  const stopped: ForecastCustomer = { ...apart, services: [beard, { ...haircut, daysSince: 420, lastDate: day(420), occasions: 2 }] };
  ok(sum(customerVisits(stopped, 30)) < beardOnly + 0.03, `a haircut last had 14 months ago is not expected back just because the beard trims go on (${sum(customerVisits(stopped, 30)).toFixed(2)} against ${beardOnly.toFixed(2)})`);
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
  const helper = new Map(staffDays);
  helper.set(day(5), { staff: new Set(["Sonu", "Raju", "Imran", "Helper"]), visits: 18 });
  eq(teamSize(helper, day(84)), 3, "one day with a helper does not make it a team of 4");
  // Too few recent days with staff on the bills: fall back to all of them rather than say nothing.
  const fewRecent = new Map(staffDays);
  for (let ago = 84; ago >= 6; ago--) fewRecent.delete(day(ago));
  eq(visitsPerStaffDay(fewRecent, day(84)), 3, "five recent days are too few to go by: the whole history is used");
  eq(teamSize(fewRecent, day(84)), null, "and the team size is not guessed from five days");
  eq(teamSize(new Map(), day(84)), null, "no staff on any bill: no team size");

  // The forecast never asks for more staff than the team has.
  const daily = series(60, (ago) => ({ visits: ago % 7 === 0 ? 30 : 16, sales: ago % 7 === 0 ? 7500 : 4000 })).map((p) => ({ ...p, warmup: true }));
  const plain = forecast({ customers: [], daily, today: TODAY, perStaff: 6 });
  const capped = forecast({ customers: [], daily, today: TODAY, perStaff: 6, team: 3, perStaffBusy: 7 });
  const busiest = plain.days.slice(0, 7).reduce((a, d) => ((d.staffNeeded ?? 0) > (a.staffNeeded ?? 0) ? d : a));
  ok((busiest.staffNeeded ?? 0) >= 5, `without the team size the busiest day asks for ${busiest.staffNeeded} staff`);
  const same = capped.days.find((d) => d.date === busiest.date)!;
  eq([same.staffNeeded, same.full], [3, true], "with a team of 3 it says 3, and marks the day: 30 customers is more than 3 people have handled even on busy days (7 each)");
  ok(capped.days.filter((d) => d.full).length <= 5, "ordinary days are not marked, though they also need all three");
  ok(!forecast({ customers: [], daily, today: TODAY, perStaff: 6, team: 3 }).days.some((d) => d.full), "without knowing what the team has handled, nothing is called a stretch");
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
