/**
 * Money leaks (owner only): discounts and fixed (cancelled) bills per staff
 * member, this week against their own usual and the team. Flags only big,
 * unusual changes, and always says why. Pure.
 *
 * A bill's discount is spread over its lines (line_total − net_amount), so
 * each line's discount belongs to the staff member on that line. A fixed
 * bill counts for every staff member on it.
 */

import { addDaysToDateKey, type DateKey } from "@/lib/dates";

export interface StaffDayRow {
  staff: string;
  date: DateKey;
  /** Before discount (sum of line totals), live bills only. */
  gross: number;
  /** After discount (sum of net amounts), live bills only. */
  net: number;
  bills: number;
  /** Live bills where this staff member's lines got 30%+ off. */
  bigDiscountBills: number;
  /** Bills with this staff member's lines that were fixed (cancelled). */
  fixedBills: number;
  fixedAmount: number;
}

export interface StaffMoney {
  staff: string;
  sales: number;
  discount: number;
  /** 0–1 share of gross given away this week. */
  discountShare: number;
  /** Their usual share over the 8 weeks before. */
  usualDiscountShare: number | null;
  bills: number;
  bigDiscountBills: number;
  fixedBills: number;
  /** Their usual fixed bills per week. */
  usualFixedPerWeek: number | null;
}

export interface LeakAlert {
  staff: string;
  kind: "high_discount" | "many_fixes" | "big_discounts";
  text: string;
  why: string;
}

export interface MoneyLeaks {
  /** First and last day of "this week" (the last 7 days, today included). */
  from: DateKey;
  to: DateKey;
  staff: StaffMoney[];
  alerts: LeakAlert[];
  team: { discountShare: number; usualDiscountShare: number | null; fixedBills: number };
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const USUAL_WEEKS = 8;
const MIN_USUAL_GROSS = 2000;

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function moneyLeaks(rows: StaffDayRow[], today: DateKey): MoneyLeaks {
  const from = addDaysToDateKey(today, -6);
  const usualFrom = addDaysToDateKey(from, -USUAL_WEEKS * 7);
  const names = Array.from(new Set(rows.map((r) => r.staff)));

  const staff: StaffMoney[] = names.map((name) => {
    const mine = rows.filter((r) => r.staff === name);
    const week = mine.filter((r) => r.date >= from && r.date <= today);
    const usual = mine.filter((r) => r.date >= usualFrom && r.date < from);
    const sum = (xs: StaffDayRow[], f: (r: StaffDayRow) => number) => xs.reduce((s, r) => s + (Number(f(r)) || 0), 0);
    const gross = sum(week, (r) => r.gross);
    const net = sum(week, (r) => r.net);
    const usualGross = sum(usual, (r) => r.gross);
    const usualNet = sum(usual, (r) => r.net);
    const usualDays = new Set(usual.map((r) => r.date));
    // Weeks this person actually worked (at least one bill), up to 8.
    const usualWeeks = Math.min(USUAL_WEEKS, Math.max(1, Math.round(usualDays.size / 6)));
    return {
      staff: name,
      sales: Math.round(net),
      discount: Math.round(gross - net),
      discountShare: gross > 0 ? (gross - net) / gross : 0,
      usualDiscountShare: usualGross >= MIN_USUAL_GROSS ? (usualGross - usualNet) / usualGross : null,
      bills: sum(week, (r) => r.bills),
      bigDiscountBills: sum(week, (r) => r.bigDiscountBills),
      fixedBills: sum(week, (r) => r.fixedBills),
      usualFixedPerWeek: usualDays.size >= 6 ? sum(usual, (r) => r.fixedBills) / usualWeeks : null,
    };
  });

  const weekRows = rows.filter((r) => r.date >= from && r.date <= today);
  const usualRows = rows.filter((r) => r.date >= usualFrom && r.date < from);
  const tGross = weekRows.reduce((s, r) => s + r.gross, 0);
  const tNet = weekRows.reduce((s, r) => s + r.net, 0);
  const uGross = usualRows.reduce((s, r) => s + r.gross, 0);
  const uNet = usualRows.reduce((s, r) => s + r.net, 0);
  const team = {
    discountShare: tGross > 0 ? (tGross - tNet) / tGross : 0,
    usualDiscountShare: uGross >= MIN_USUAL_GROSS ? (uGross - uNet) / uGross : null,
    fixedBills: weekRows.reduce((s, r) => s + r.fixedBills, 0),
  };
  const teamUsualShares = staff.map((s) => s.usualDiscountShare).filter((x): x is number => x != null);
  const teamTypical = median(teamUsualShares) ?? team.usualDiscountShare ?? 0.05;

  const alerts: LeakAlert[] = [];
  for (const s of staff) {
    // Compare with their own usual; a new person is compared with the team.
    const usualShare = s.usualDiscountShare ?? teamTypical;
    if (s.discount >= 300 && s.discountShare >= Math.max(0.08, usualShare * 2)) {
      alerts.push({
        staff: s.staff,
        kind: "high_discount",
        text: `${s.staff} gave ${rupees(s.discount)} in discounts this week (${pct(s.discountShare)} of their sales).`,
        why: `${s.usualDiscountShare != null ? "Their usual" : "The team's usual"} is about ${pct(usualShare)}. Flagged when it's at least double and over ₹300.`,
      });
    }
    const usualFixed = s.usualFixedPerWeek ?? 0.5;
    if (s.fixedBills >= 3 && s.fixedBills >= usualFixed * 2 + 1) {
      alerts.push({
        staff: s.staff,
        kind: "many_fixes",
        text: `${s.fixedBills} bills with ${s.staff} were fixed (cancelled) this week.`,
        why: `${usualFixed < 1 ? "Usually less than 1 a week" : `Usually about ${Math.round(usualFixed * 10) / 10} a week`}. A fixed bill takes the sale off the books, so it's worth a look.`,
      });
    }
    if (s.bigDiscountBills >= 3 && s.bigDiscountBills >= s.bills * 0.2) {
      alerts.push({
        staff: s.staff,
        kind: "big_discounts",
        text: `${s.bigDiscountBills} of ${s.staff}'s ${s.bills} bills this week had 30% or more off.`,
        why: "Flagged when at least 3 bills, and a fifth of their bills, had 30%+ off.",
      });
    }
  }

  return {
    from,
    to: today,
    staff: staff.sort((a, b) => b.sales - a.sales),
    alerts,
    team,
  };
}
