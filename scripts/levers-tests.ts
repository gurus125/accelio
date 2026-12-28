/**
 * The owner's big questions: sales bridge, value concentration, keeping new
 * customers, growth levers and the what-if. Run with `npm test`.
 */
import { sampleSalon } from "@/lib/offers/sample-salon";
import { growthLevers, newCustomerKeeping, salesBridge, simBase, simulate, valueConcentration } from "@/lib/intelligence/levers";
import { serviceKeyFor, type CustomerInsight } from "@/lib/intelligence/engine";
import type { DailyPoint } from "@/lib/intelligence/owner";
import type { BusyHours } from "@/lib/intelligence/busy-hours";
import { SAMPLE_PRICE_LIST } from "@/lib/offers/sample-salon";
import { brainBrief } from "@/lib/intelligence/brain";
import { customerAdvice } from "@/lib/intelligence/advice";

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

/* ------------------------------ Sales bridge ----------------------------- */

function days(n: number, f: (i: number) => Omit<DailyPoint, "date">): DailyPoint[] {
  return Array.from({ length: n }, (_, i) => ({ date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`, ...f(i) }));
}
{
  // 28 usual days: 10 visits (2 new) at ₹300 = ₹3,000 a day. Last 7: 8 visits (2 new) at ₹350.
  const daily = [...days(28, () => ({ sales: 3000, visits: 10, newCustomers: 2 })), ...days(7, () => ({ sales: 2800, visits: 8, newCustomers: 2 }))];
  const b = salesBridge(daily)!;
  eq(b.usual, 21000, "usual week = 4-week average");
  eq(b.week, 19600, "this week's sales");
  eq(b.change, -1400, "change");
  eq(b.drivers.reduce((s, d) => s + d.amount, 0), b.change, "drivers add up exactly to the change");
  const ret = b.drivers.find((d) => d.key === "returning_visits")!;
  const bill = b.drivers.find((d) => d.key === "average_bill")!;
  eq(ret.amount, -4200, "14 fewer returning visits × ₹300");
  eq(bill.amount, 2800, "56 visits × ₹50 bigger bill");
  eq(b.drivers[0].key, "returning_visits", "biggest driver first");
  ok(b.headline.includes("down") && b.headline.includes("regulars coming back"), `headline names the reason (${b.headline})`);
  ok(/[\u0900-\u097F]/.test(b.headlineHi), "Hindi headline");
  ok(ret.fix?.href === "/opportunities", "returning visits down → remind who's due");
  const steady = salesBridge(days(35, () => ({ sales: 3000, visits: 10, newCustomers: 2 })))!;
  ok(steady.headline.includes("about the same"), "steady week says so");
  eq(salesBridge(days(20, () => ({ sales: 3000, visits: 10, newCustomers: 2 }))), null, "under 5 weeks of days → no bridge");
}

/* --------------------------- Value concentration -------------------------- */

const s = sampleSalon(new Date("2026-12-13T06:30:00Z"));
{
  const v = valueConcentration(s.insight.customers)!;
  ok(v.topShare > 0.2 && v.topShare < 1, `top 20% bring more than 20% (${Math.round(v.topShare * 100)}%)`);
  eq(v.topCount, Math.round(v.customers * 0.2), "top 20% count");
  ok(v.topAtRisk >= 0 && v.topAtRiskNames.length <= 5, "late top customers listed (max 5 names)");
  ok(v.text.includes("%"), "plain sentence");
  eq(valueConcentration(s.insight.customers.slice(0, 5)), null, "needs 10+ paying customers");
}

/* ---------------------------- Keeping new customers ------------------------ */

function cust(id: string, firstDate: string, occasions: number): CustomerInsight {
  return { customer: { id, name: id, phone: "+919800000000", gender: null, canMessage: true, lastMessagedAt: null }, firstDate, occasions } as unknown as CustomerInsight;
}
{
  const list: CustomerInsight[] = [];
  // Jul–Sep: 10 first-timers a month, 3 come back. Oct: 10 first-timers, 6 come back. Dec: too recent.
  for (const [m, back] of [["07", 3], ["08", 3], ["09", 3], ["10", 6]] as [string, number][]) {
    for (let i = 0; i < 10; i++) list.push(cust(`${m}-${i}`, `2026-${m}-10`, i < back ? 2 : 1));
  }
  for (let i = 0; i < 10; i++) list.push(cust(`12-${i}`, "2026-12-01", 1));
  const k = newCustomerKeeping(list, "2026-12-20");
  eq(k.months.map((m) => m.month), ["2026-07", "2026-08", "2026-09", "2026-10"], "only months with time to come back (not Nov/Dec)");
  eq(k.latest?.rate, 0.6, "latest month: 6 of 10");
  eq(Math.round((k.average ?? 0) * 100), 30, "earlier months: 30%");
  eq(k.trend, "better", "keeping new customers better");
  ok((k.text ?? "").includes("60%"), "says the latest rate");
  eq(newCustomerKeeping([], "2026-12-13").trend, null, "nothing to compare → no trend");
}

/* ------------------------------ Growth levers ------------------------------ */

{
  const prices = new Map<string, number>();
  for (const [name, price] of SAMPLE_PRICE_LIST) prices.set(serviceKeyFor(name, { salonType: "unisex" }), price);
  const busy = { enough: true, quietestDay: { weekday: 2, billsPerWeek: 2, vsAveragePct: 60 } } as unknown as BusyHours;
  const { levers, total } = growthLevers({
    today: s.today,
    customers: s.insight.customers,
    daily: s.insight.daily,
    pairs: s.insight.pairs,
    trends: s.insight.serviceTrends,
    prices,
    busy,
    measuredUplift: null,
    firstReturnRate: s.insight.salon.firstReturn?.returnRate ?? 0.4,
  });
  ok(levers.length >= 3, `at least 3 levers (got ${levers.map((l) => l.key).join(", ")})`);
  ok(levers.every((l) => l.monthly > 0 && l.basis.length > 20 && l.how.length > 10), "each lever has ₹, how and basis");
  ok(levers.every((l, i, a) => i === 0 || a[i - 1].monthly >= l.monthly), "biggest lever first");
  eq(total, levers.reduce((t, l) => t + l.monthly, 0), "total = sum of levers");
  ok(levers.some((l) => l.key === "win_back"), "late regulars lever");
  ok(levers.some((l) => l.key === "quiet_day" && l.title.includes("Tuesday")), "quiet Tuesday lever");
  const addOn = levers.find((l) => l.key === "add_on");
  if (addOn) ok(/Beard trim/i.test(addOn.title) || /beard/i.test(addOn.title), `add-on is the cheaper service (${addOn.title})`);
  const measured = growthLevers({ today: s.today, customers: s.insight.customers, daily: s.insight.daily, pairs: [], trends: [], prices, busy: null, measuredUplift: 0.3, firstReturnRate: 0.4 });
  const wbMeasured = measured.levers.find((l) => l.key === "win_back");
  ok(!!wbMeasured && wbMeasured.basis.includes("measured"), "measured reminder effect used and said");
}

/* --------------------------------- What-if --------------------------------- */

{
  const base = { monthlySales: 90000, monthlyVisits: 300, monthlyNew: 30, averageBill: 300, firstReturnRate: 0.4, regularYearValue: 3600 };
  const none = simulate(base, { extraReturningVisits: 0, billChange: 0, extraNewCustomers: 0 });
  eq(none.monthlyGain, 0, "no change → no gain");
  const r = simulate(base, { extraReturningVisits: 10, billChange: 20, extraNewCustomers: 5 });
  // 10 × ₹320 + 300 × ₹20 + 5 × ₹320 + 5 × 0.4 × ₹300
  eq(r.monthlyGain, 3200 + 6000 + 1600 + 600, "what-if adds up");
  eq(r.yearlyGain, r.monthlyGain * 12, "a year = 12 months");
  eq(r.monthlySales, 90000 + r.monthlyGain, "new monthly sales");
  const sb = simBase(s.insight.daily, 0.4, s.insight.customers)!;
  ok(sb.monthlySales > 0 && sb.averageBill > 0 && sb.monthlyVisits > 0, "what-if base from the salon's last 90 days");
  eq(simBase(s.insight.daily.slice(0, 10), 0.4, s.insight.customers), null, "too few days → no what-if");
}

/* ------------------------- In Accelio's weekly plan ------------------------- */

{
  const down = salesBridge([...days(28, () => ({ sales: 3000, visits: 10, newCustomers: 2 })), ...days(7, () => ({ sales: 2000, visits: 7, newCustomers: 2 }))])!;
  const lever = { key: "win_back" as const, title: "Bring back 12 late regulars", titleHi: "x", monthly: 4200, how: "h", basis: "b", href: "/offers" };
  const brief = brainBrief({ today: s.today, insight: s.insight, offers: null, target: null, busy: null, bridge: down, levers: [lever] });
  const sales = brief.actions.find((a) => a.kind === "sales");
  ok(!!sales && sales.title.includes("down"), "sales down 10%+ becomes an action");
  ok(!!sales && sales.why.some((w) => w.includes("Regulars coming back")), "…with the reasons");
  ok(!!sales && sales.href === "/opportunities", "…and the best fix (remind who's due)");
  ok(brief.watch.some((w) => w.includes("Biggest growth lever") && w.includes("₹4,200")), "biggest growth lever in good-to-know");
  const up = salesBridge([...days(28, () => ({ sales: 3000, visits: 10, newCustomers: 2 })), ...days(7, () => ({ sales: 4000, visits: 12, newCustomers: 4 }))])!;
  const good = brainBrief({ today: s.today, insight: s.insight, offers: null, target: null, busy: null, bridge: up });
  ok(!good.actions.some((a) => a.kind === "sales") && good.watch.some((w) => w.startsWith("Sales up")), "sales up → good news, not an action");
  const mgr = brainBrief({ today: s.today, insight: s.insight, offers: null, target: null, busy: null, bridge: down, levers: [lever], role: "manager" });
  ok(!mgr.actions.some((a) => a.kind === "sales") && !mgr.watch.some((w) => w.includes("lever")), "managers don't see sales or levers");
}

/* ----------------------------- Customer advice ----------------------------- */

{
  const byId = (id: string) => s.insight.customers.find((c) => c.customer.id === id)!;
  const slip = byId("slip0");
  const plan = { key: "win_back", title: "Win back regulars who stopped coming", offerTextEn: "10% off your next visit, till 27 Dec", expected: { net: 600 } as never, customerIds: ["slip0"] };
  const inOffer = customerAdvice(slip, plan);
  eq(inOffer.tone, "offer", "in this week's offer → says so");
  ok(inOffer.action?.href === "/offers#win_back", "links to the offer");
  const noConsent = customerAdvice(byId("noconsent"), null);
  eq(noConsent.tone, "info", "no consent → can't WhatsApp");
  ok(noConsent.lines[0].includes("Yes button"), "says how to get consent");
  const blocked = customerAdvice({ ...slip, override: { kind: "do_not_remind", until: null } }, plan);
  eq(blocked.tone, "stop", "owner said don't remind → stop, even if in an offer");
  const anyway = customerAdvice({ ...slip, returnThisWeek: 0.7, status: "due", segment: "regular", override: null }, null);
  eq(anyway.tone, "wait", "coming this week anyway → no offer needed");
  ok(anyway.headline.includes("70%"), "says how likely");
  const gold = s.insight.customers.find((c) => c.segment === "gold" && c.status !== "early" && c.status !== "due_soon")!;
  if (gold) {
    const g = customerAdvice({ ...gold, returnThisWeek: 0.1, warnings: [{ kind: "gaps_longer", text: "Gaps getting longer", severity: 2 }] }, null);
    eq(g.tone, "care", "drifting gold → call them yourself");
    ok(g.action?.href.startsWith("tel:") ?? false, "with a call button");
  }
  const lost = customerAdvice({ ...slip, status: "lost", segment: "lost", returnThisWeek: 0, override: null }, null);
  eq(lost.tone, "stop", "lost → last try, then stop");
  const none = customerAdvice({ ...slip, occasions: 0 }, null);
  eq(none.headline, "No visits yet", "no visits");
  ok([inOffer, noConsent, anyway, lost].every((a) => /[\u0900-\u097F]/.test(a.headlineHi)), "Hindi headlines");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
