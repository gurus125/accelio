/**
 * Busy-hours map: which days and hours are full and which are empty, from
 * bill times (business time zone). Finds the quiet slots worth filling with
 * a slow-slot offer, and the quietest day (a good staff day off). Pure.
 */

export interface HourCell {
  /** 0 = Sunday … 6 = Saturday, in the business time zone. */
  weekday: number;
  /** 0–23, in the business time zone. */
  hour: number;
  /** Bills in this weekday-hour over the whole window. */
  bills: number;
}

export interface QuietSlot {
  weekday: number;
  fromHour: number;
  /** Exclusive. */
  toHour: number;
  /** Average bills per week in this slot. */
  billsPerWeek: number;
  /** 0–100: how much emptier than the busiest hours. */
  emptierPct: number;
  text: string;
}

export interface BusyHours {
  enough: boolean;
  /** Why there isn't a map yet, when `enough` is false. */
  reason: string | null;
  weeks: number;
  totalBills: number;
  openFrom: number;
  /** Exclusive. */
  openTo: number;
  /** grid[weekday][hour] = average bills per week. */
  grid: number[][];
  /** Average bills per week in the busiest hours (top 10% of open cells). */
  peak: number;
  busiest: { weekday: number; hour: number; billsPerWeek: number } | null;
  quietSlots: QuietSlot[];
  /** The open day with the fewest bills: a good day for staff to be off. */
  quietestDay: { weekday: number; billsPerWeek: number; vsAveragePct: number } | null;
  /** Weekdays with no bills at all (probably closed). */
  closedDays: number[];
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const MIN_BILLS_FOR_MAP = 80;
export const MIN_WEEKS_FOR_MAP = 3;

/** "2 pm", "12 pm", "9 am". */
export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? "am" : "pm";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve} ${suffix}`;
}

/** "2–5 pm", "11 am–1 pm". */
export function hourRangeLabel(from: number, to: number): string {
  const a = hourLabel(from);
  const b = hourLabel(to);
  const [an, as] = a.split(" ");
  const [bn, bs] = b.split(" ");
  return as === bs ? `${an}–${bn} ${bs}` : `${a}–${b}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function busyHours(cells: HourCell[], weeks: number, slotHours = 3): BusyHours {
  const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  let total = 0;
  for (const c of cells) {
    if (c.weekday < 0 || c.weekday > 6 || c.hour < 0 || c.hour > 23) continue;
    grid[c.weekday][c.hour] += Number(c.bills) || 0;
    total += Number(c.bills) || 0;
  }
  const empty: BusyHours = {
    enough: false,
    reason: null,
    weeks,
    totalBills: total,
    openFrom: 10,
    openTo: 20,
    grid: grid.map((row) => row.map(() => 0)),
    peak: 0,
    busiest: null,
    quietSlots: [],
    quietestDay: null,
    closedDays: [],
  };
  if (weeks < MIN_WEEKS_FOR_MAP) return { ...empty, reason: `Needs ${MIN_WEEKS_FOR_MAP} weeks of bills at the counter.` };
  if (total < MIN_BILLS_FOR_MAP) return { ...empty, reason: `Needs at least ${MIN_BILLS_FOR_MAP} bills at the counter (${total} so far).` };

  const perWeek = grid.map((row) => row.map((n) => n / weeks));

  // Open hours: every hour that has at least 1.5% of all bills, from the first to the last.
  const hourTotals = Array.from({ length: 24 }, (_, h) => grid.reduce((s, row) => s + row[h], 0));
  const busyEnough = hourTotals.map((n) => n >= total * 0.015);
  let openFrom = busyEnough.indexOf(true);
  let openTo = busyEnough.lastIndexOf(true) + 1;
  if (openFrom < 0) {
    openFrom = 10;
    openTo = 20;
  }

  const dayTotals = grid.map((row) => row.reduce((s, n) => s + n, 0));
  const closedDays = dayTotals.map((n, d) => (n < total * 0.02 ? d : -1)).filter((d) => d >= 0);
  const openDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !closedDays.includes(d));

  const openCells: { weekday: number; hour: number; v: number }[] = [];
  for (const d of openDays) for (let h = openFrom; h < openTo; h++) openCells.push({ weekday: d, hour: h, v: perWeek[d][h] });
  const sorted = [...openCells].sort((a, b) => b.v - a.v);
  const topN = Math.max(1, Math.round(sorted.length * 0.1));
  const peak = sorted.slice(0, topN).reduce((s, c) => s + c.v, 0) / topN;
  const busiestCell = sorted[0] ?? null;

  // The quietest `slotHours` block inside open hours, per open day.
  const width = Math.min(slotHours, Math.max(1, openTo - openFrom));
  const candidates: QuietSlot[] = [];
  for (const d of openDays) {
    let best: { from: number; avg: number } | null = null;
    for (let h = openFrom; h + width <= openTo; h++) {
      let sum = 0;
      for (let k = 0; k < width; k++) sum += perWeek[d][h + k];
      const avg = sum / width;
      if (!best || avg < best.avg) best = { from: h, avg };
    }
    if (!best || peak <= 0) continue;
    const emptierPct = Math.round((1 - best.avg / peak) * 100);
    if (emptierPct < 50) continue;
    candidates.push({
      weekday: d,
      fromHour: best.from,
      toHour: best.from + width,
      billsPerWeek: round1(best.avg * width),
      emptierPct,
      text: `${WEEKDAY_SHORT[d]} ${hourRangeLabel(best.from, best.from + width)} is about ${emptierPct}% emptier than your busy hours.`,
    });
  }
  const quietSlots = candidates.sort((a, b) => b.emptierPct - a.emptierPct || a.billsPerWeek - b.billsPerWeek).slice(0, 3);

  let quietestDay: BusyHours["quietestDay"] = null;
  if (openDays.length >= 2) {
    const avgDay = openDays.reduce((s, d) => s + dayTotals[d], 0) / openDays.length / weeks;
    const qd = openDays.reduce((a, b) => (dayTotals[b] < dayTotals[a] ? b : a));
    const billsPerWeek = dayTotals[qd] / weeks;
    quietestDay = { weekday: qd, billsPerWeek: round1(billsPerWeek), vsAveragePct: avgDay > 0 ? Math.round((1 - billsPerWeek / avgDay) * 100) : 0 };
  }

  return {
    enough: true,
    reason: null,
    weeks,
    totalBills: total,
    openFrom,
    openTo,
    grid: perWeek.map((row) => row.map(round1)),
    peak: round1(peak),
    busiest: busiestCell ? { weekday: busiestCell.weekday, hour: busiestCell.hour, billsPerWeek: round1(busiestCell.v) } : null,
    quietSlots,
    quietestDay,
    closedDays,
  };
}

/** 0–4 shade level for a cell (0 = empty, 4 = as busy as the peak). */
export function busyLevel(value: number, peak: number): 0 | 1 | 2 | 3 | 4 {
  if (peak <= 0 || value <= 0) return 0;
  const r = value / peak;
  if (r >= 0.8) return 4;
  if (r >= 0.55) return 3;
  if (r >= 0.3) return 2;
  return 1;
}
