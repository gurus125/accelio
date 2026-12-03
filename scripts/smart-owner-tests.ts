/**
 * Smart owner: busy hours, money leaks, monthly report and monthly target.
 * Run with `npm test`.
 */
import { busyHours, busyLevel, hourLabel, hourRangeLabel, type HourCell } from "@/lib/intelligence/busy-hours";
import { moneyLeaks, type StaffDayRow } from "@/lib/intelligence/money-leaks";
import { monthlyReport, monthName, parseMonthlyTarget, recoveredText, suggestedTarget, targetLine, targetPace, type PeriodSummary } from "@/lib/intelligence/monthly";
import { leakAlertLine } from "@/lib/intelligence/owner-lines";
import { addDaysToDateKey } from "@/lib/dates";

let passed = 0;
let failed = 0;
function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else {
    failed++;
    console.log(`FAIL: ${label}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}
function ok(cond: boolean, label: string) {
  eq(cond, true, label);
}

/* ------------------------------ Busy hours ------------------------------ */

eq(hourLabel(0), "12 am", "midnight label");
eq(hourLabel(12), "12 pm", "noon label");
eq(hourLabel(14), "2 pm", "2 pm label");
eq(hourRangeLabel(14, 17), "2–5 pm", "same-half range");
eq(hourRangeLabel(11, 13), "11 am–1 pm", "range across noon");

{
  // A salon open 10am–8pm, Mon–Sun, closed Tuesday. Evenings and weekends are
  // busy; Wednesday 2–5 pm is nearly empty.
  const cells: HourCell[] = [];
  for (let d = 0; d < 7; d++) {
    if (d === 2) continue; // closed Tuesday
    for (let h = 10; h < 20; h++) {
      let perWeek = h >= 17 ? 4 : 2;
      if (d === 0 || d === 6) perWeek += 2;
      if (d === 3 && h >= 14 && h < 17) perWeek = 0;
      cells.push({ weekday: d, hour: h, bills: perWeek * 8 });
    }
  }
  const b = busyHours(cells, 8);
  ok(b.enough, "enough data for the map");
  eq([b.openFrom, b.openTo], [10, 20], "open hours found from bills");
  eq(b.closedDays, [2], "Tuesday looks closed");
  eq(b.quietSlots[0]?.weekday, 3, "quietest slot is Wednesday");
  eq([b.quietSlots[0]?.fromHour, b.quietSlots[0]?.toHour], [14, 17], "Wednesday 2–5 pm");
  eq(b.quietSlots[0]?.emptierPct, 100, "an empty slot is 100% emptier");
  ok((b.quietSlots[0]?.text ?? "").startsWith("Wed 2–5 pm"), `slot text: ${b.quietSlots[0]?.text}`);
  eq(b.busiest?.weekday === 0 || b.busiest?.weekday === 6, true, "busiest is a weekend");
  eq(b.quietestDay?.weekday, 3, "Wednesday is the quietest open day");
  eq(b.grid[6][18], 6, "grid holds bills per week");
  eq(busyLevel(b.peak, b.peak), 4, "peak is level 4");
  eq(busyLevel(0, b.peak), 0, "empty is level 0");
}
{
  const few = busyHours([{ weekday: 1, hour: 11, bills: 10 }], 8);
  eq(few.enough, false, "too few bills -> no map");
  ok((few.reason ?? "").includes("80"), "reason says how many bills are needed");
  eq(busyHours([{ weekday: 1, hour: 11, bills: 500 }], 2).enough, false, "under 3 weeks -> no map");
}

/* ------------------------------ Money leaks ----------------------------- */

{
  const today = "2026-12-03";
  const rows: StaffDayRow[] = [];
  // 8 usual weeks: Raju and Sima give ~5% discount, a fixed bill every other week.
  for (let i = 7; i < 63; i++) {
    const date = addDaysToDateKey(today, -i);
    for (const staff of ["Raju", "Sima"]) {
      rows.push({ staff, date, gross: 2000, net: 1900, bills: 6, bigDiscountBills: 0, fixedBills: i % 14 === 0 ? 1 : 0, fixedAmount: 0 });
    }
  }
  // This week: Raju gives 20% off and 4 bills are fixed; Sima is normal.
  for (let i = 0; i < 7; i++) {
    const date = addDaysToDateKey(today, -i);
    rows.push({ staff: "Raju", date, gross: 2000, net: 1600, bills: 6, bigDiscountBills: i < 4 ? 1 : 0, fixedBills: i < 4 ? 1 : 0, fixedAmount: 300 });
    rows.push({ staff: "Sima", date, gross: 2000, net: 1900, bills: 6, bigDiscountBills: 0, fixedBills: 0, fixedAmount: 0 });
  }
  // A new person this week with heavy discounts (compared with the team).
  rows.push({ staff: "Neel", date: today, gross: 3000, net: 2000, bills: 5, bigDiscountBills: 3, fixedBills: 0, fixedAmount: 0 });
  const l = moneyLeaks(rows, today);
  eq(l.from, "2026-11-27", "week starts 6 days back");
  const raju = l.staff.find((s) => s.staff === "Raju");
  eq(raju?.discount, 2800, "Raju's discount this week");
  eq(Math.round((raju?.discountShare ?? 0) * 100), 20, "Raju gave 20%");
  eq(Math.round((raju?.usualDiscountShare ?? 0) * 100), 5, "Raju usually gives 5%");
  const kinds = l.alerts.map((a) => `${a.staff}:${a.kind}`).sort();
  eq(kinds, ["Neel:big_discounts", "Neel:high_discount", "Raju:high_discount", "Raju:many_fixes"], "alerts for Raju and the new person only");
  ok(l.alerts.every((a) => a.why.length > 10), "every alert says why");
  ok(!l.alerts.some((a) => a.staff === "Sima"), "Sima normal -> no alert");
  eq(moneyLeaks([], today).alerts, [], "no data -> no alerts");
}
eq(leakAlertLine({ staff: "Raju", kind: "high_discount" }, "en"), "⚠️ Worth a look: Raju gave much more discount than usual this week. Details in the app (Insights).", "leak line English");
ok(leakAlertLine({ staff: "Raju", kind: "many_fixes" }, "bn").includes("Raju"), "leak line Bengali names the staff");

/* ----------------------------- Monthly report ---------------------------- */

const summary = (over: Partial<PeriodSummary> = {}): PeriodSummary => ({
  sales: 120000,
  bills: 400,
  customers: 300,
  new_customers: 40,
  returning_customers: 260,
  discount: 3000,
  fixed_bills: 2,
  by_staff: [
    { staff: "Not assigned", amount: 1000, bills: 3 },
    { staff: "Sima", amount: 50000, bills: 160 },
    { staff: "Raju", amount: 69000, bills: 237 },
  ],
  top_services: [{ service: "Haircut", count: 220, amount: 55000 }],
  ...over,
});
{
  const r = monthlyReport({
    month: "2026-11",
    today: "2026-12-01",
    current: summary(),
    previous: summary({ sales: 100000, bills: 380, customers: 290, new_customers: 50 }),
    recovered: { amount: 8400, customers: 21, confidence: "ok" },
    atRisk: { regulars: 6, monthlyAmount: 4200 },
    nextMonthSales: 118000,
    target: 150000,
  });
  ok(r.finished, "November is finished on 1 Dec");
  eq(r.label, "November 2026", "month label");
  eq(r.sales.pct, 20, "sales up 20%");
  eq(r.newCustomers.pct, -20, "new customers down 20%");
  eq(r.averageBill.value, 300, "average bill");
  eq(r.bestStaff?.staff, "Raju", "best staff (Not assigned ignored)");
  eq(r.target, { amount: 150000, reachedPct: 80 }, "target reached 80%");
  ok(r.highlights[0].includes("₹1,20,000") && r.highlights[0].includes("up 20%"), `first highlight: ${r.highlights[0]}`);
  ok(r.highlights.some((h) => h.includes("₹8,400") && h.includes("estimated")), "recovered ₹ is labelled estimated");
  ok(r.highlights.some((h) => h.includes("6 regulars")), "regulars at risk");
}
{
  const r = monthlyReport({
    month: "2026-12",
    today: "2026-12-10",
    current: summary(),
    previous: null,
    recovered: { amount: null, customers: null, confidence: "none" },
    atRisk: { regulars: 0, monthlyAmount: 0 },
    nextMonthSales: null,
    target: null,
  });
  eq(r.finished, false, "this month is not finished");
  eq(r.sales.pct, null, "no earlier month -> no change");
  ok(r.highlights.some((h) => h.includes("shows once")), "explains when ₹ recovered will show");
  eq(r.target, null, "no target");
}
eq(monthName("2026-11", "en"), "November", "month name en");
eq(monthName("2026-11", "hi"), "नवंबर", "month name hi");
eq(monthName("2026-11", "bn"), "নভেম্বর", "month name bn");
eq(recoveredText(8400, "ok", "en"), "about ₹8,400 brought back (estimated)", "recovered text en");
eq(recoveredText(null, "none", "hi"), "अभी मापा नहीं गया", "not measured hi");

/* ----------------------------- Monthly target ---------------------------- */

eq(parseMonthlyTarget("2,00,000"), 200000, "Indian commas");
eq(parseMonthlyTarget("₹ 150000"), 150000, "rupee sign");
eq(parseMonthlyTarget("2 lakh"), 200000, "lakh");
eq(parseMonthlyTarget("1.5L"), 150000, "1.5L");
eq(parseMonthlyTarget("80k"), 80000, "80k");
eq(parseMonthlyTarget(""), null, "empty clears");
eq(parseMonthlyTarget("abc"), "invalid", "words refused");
eq(parseMonthlyTarget("500"), "invalid", "too small refused");
eq(suggestedTarget(118400), 131000, "last month + 10%, rounded up to ₹1,000");
eq(suggestedTarget(2000), null, "no suggestion on tiny sales");

{
  // 30-day month, day 11: 10 full days gone. Steady pace = 1/3 of target.
  const p = targetPace({ target: 150000, month: "2026-11", today: "2026-11-11", salesBeforeToday: 40000, salesToday: 2000 });
  eq(p?.done, 42000, "done includes today");
  eq(p?.daysLeft, 20, "20 days left incl. today");
  eq(p?.expectedByNow, 50000, "steady pace by end of yesterday");
  eq(p?.status, "behind", "40k vs 50k -> behind");
  eq(p?.perDay, 5500, "(150k − 40k) / 20 = 5,500 a day");
  ok((p?.text ?? "").includes("Need ₹5,500 a day for the next 20 days"), `text: ${p?.text}`);
  eq(targetPace({ target: 150000, month: "2026-11", today: "2026-11-11", salesBeforeToday: 56000 })?.status, "ahead", "ahead of pace");
  eq(targetPace({ target: 150000, month: "2026-11", today: "2026-11-11", salesBeforeToday: 47000 })?.status, "on_track", "within 10% -> on pace");
  eq(targetPace({ target: 150000, month: "2026-11", today: "2026-11-29", salesBeforeToday: 151000 })?.status, "reached", "reached");
  eq(targetPace({ target: 150000, month: "2026-11", today: "2026-11-01", salesBeforeToday: 0 })?.status, "on_track", "first day -> on pace");
  eq(targetPace({ target: 0, month: "2026-11", today: "2026-11-11", salesBeforeToday: 1 }), null, "no target -> null");
  const line = targetLine(p!, "hi");
  ok(line.includes("₹5,500") && line.includes("20"), `Hindi target line: ${line}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
