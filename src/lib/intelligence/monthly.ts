/**
 * The monthly proof report and the monthly sales target. Pure.
 *
 *  - monthlyReport(): a month in numbers against the month before: sales,
 *    customers, new customers, ₹ brought back by reminders (estimated, from
 *    the hold-back comparison), best staff, top services, regulars at risk,
 *    and a forecast for the next month.
 *  - targetPace(): how far the salon is towards the owner's monthly target
 *    and what it needs per day from here.
 */

import { addDaysToDateKey, daysBetweenDateKeys, type DateKey } from "@/lib/dates";
import { addMonths, isMonthKey, monthDateKeys, monthLabel } from "@/lib/gst/report";

export { addMonths, isMonthKey, monthDateKeys, monthLabel };

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** The month a date falls in ("2026-12-03" → "2026-12"). */
export function monthOf(date: DateKey): string {
  return date.slice(0, 7);
}

/* ------------------------------ Monthly report ------------------------------ */

/** What period_summary() returns for one period. */
export interface PeriodSummary {
  sales: number;
  bills: number;
  customers: number;
  new_customers: number;
  returning_customers: number;
  discount: number;
  fixed_bills: number;
  by_staff: { staff: string; amount: number; bills: number }[];
  top_services: { service: string; count: number; amount: number }[];
}

export interface MonthlyReportInput {
  month: string;
  /** Today's date in the business time zone (to know if the month is finished). */
  today: DateKey;
  current: PeriodSummary;
  previous: PeriodSummary | null;
  /** From the hold-back comparison; null when there's no baseline yet. */
  recovered: { amount: number | null; customers: number | null; confidence: "none" | "low" | "ok" };
  atRisk: { regulars: number; monthlyAmount: number };
  /** Expected sales for the next 30 days (from the forecast), if known. */
  nextMonthSales: number | null;
  target: number | null;
  /**
   * End of the salon's first weeks on Accelio, if known. Until then a first
   * bill is usually an old customer, so a month that starts before this day
   * can't report "new customers".
   */
  warmupUntil?: DateKey | null;
  /**
   * Every warm-up (after the first bills, and after bills started again
   * following a long break), as [from, until). When given, a month can't
   * report "new customers" if it overlaps one.
   */
  warmups?: { from: DateKey; until: DateKey }[];
}

export interface Change {
  value: number;
  previous: number | null;
  /** Percent change, null when there's nothing to compare with. */
  pct: number | null;
}

export interface MonthlyReport {
  month: string;
  label: string;
  finished: boolean;
  sales: Change;
  bills: Change;
  customers: Change;
  newCustomers: Change;
  /** The month includes the salon's first weeks on Accelio: "new" here means first bill on Accelio, mostly old customers. */
  newIncludesOld: boolean;
  returningCustomers: number;
  averageBill: Change;
  discount: number;
  fixedBills: number;
  recovered: MonthlyReportInput["recovered"];
  bestStaff: { staff: string; amount: number; bills: number } | null;
  staff: { staff: string; amount: number; bills: number }[];
  topServices: { service: string; count: number; amount: number }[];
  atRisk: MonthlyReportInput["atRisk"];
  nextMonthSales: number | null;
  target: { amount: number; reachedPct: number } | null;
  /** Plain-language highlights, most important first. */
  highlights: string[];
}

function change(value: number, previous: number | null | undefined): Change {
  const prev = previous == null ? null : Number(previous);
  return {
    value,
    previous: prev,
    pct: prev && prev > 0 ? Math.round(((value - prev) / prev) * 100) : null,
  };
}

function changeWords(c: Change): string {
  if (c.pct == null) return "";
  if (c.pct === 0) return " (same as last month)";
  return c.pct > 0 ? ` (up ${c.pct}% on last month)` : ` (down ${Math.abs(c.pct)}% on last month)`;
}

export function monthlyReport(input: MonthlyReportInput): MonthlyReport {
  const { current: cur, previous: prev } = input;
  const { end } = monthDateKeys(input.month);
  const finished = input.today >= end;
  const avg = cur.bills > 0 ? cur.sales / cur.bills : 0;
  const prevAvg = prev && prev.bills > 0 ? prev.sales / prev.bills : null;
  const staff = [...(cur.by_staff ?? [])].filter((s) => s.staff && s.staff !== "Not assigned").sort((a, b) => b.amount - a.amount);
  const { start } = monthDateKeys(input.month);
  const prevStart = monthDateKeys(addMonths(input.month, -1)).start;
  const inWarmup = (from: DateKey, to: DateKey) =>
    input.warmups && input.warmups.length > 0 ? input.warmups.some((w) => from < w.until && to > w.from) : input.warmupUntil != null && from < input.warmupUntil;
  const newIncludesOld = inWarmup(start, end);
  // Last month's "new" was inflated by old customers' first bills: comparing against it would show a false drop.
  const prevNewIncludesOld = inWarmup(prevStart, start);
  const report: MonthlyReport = {
    month: input.month,
    label: monthLabel(input.month),
    finished,
    sales: change(Math.round(Number(cur.sales) || 0), prev?.sales),
    bills: change(Number(cur.bills) || 0, prev?.bills),
    customers: change(Number(cur.customers) || 0, prev?.customers),
    newCustomers: change(Number(cur.new_customers) || 0, prevNewIncludesOld ? null : prev?.new_customers),
    newIncludesOld,
    returningCustomers: Number(cur.returning_customers) || 0,
    averageBill: change(Math.round(avg), prevAvg == null ? null : Math.round(prevAvg)),
    discount: Math.round(Number(cur.discount) || 0),
    fixedBills: Number(cur.fixed_bills) || 0,
    recovered: input.recovered,
    bestStaff: staff[0] ?? null,
    staff,
    topServices: (cur.top_services ?? []).slice(0, 5),
    atRisk: input.atRisk,
    nextMonthSales: input.nextMonthSales,
    target: input.target && input.target > 0 ? { amount: input.target, reachedPct: Math.round((Number(cur.sales) / input.target) * 100) } : null,
    highlights: [],
  };

  const h: string[] = [];
  h.push(`Sales ${rupees(report.sales.value)} from ${report.bills.value} bills${changeWords(report.sales)}.`);
  if (report.recovered.amount != null && report.recovered.amount > 0) {
    h.push(`Reminders brought back about ${rupees(report.recovered.amount)} (estimated, compared with customers who weren't reminded).`);
  } else if (report.recovered.confidence === "none") {
    h.push("₹ brought back by reminders shows once some due customers have been reminded and a few held back for comparison.");
  }
  h.push(
    newIncludesOld
      ? `${report.customers.value} customers came in: ${report.newCustomers.value} billed on Accelio for the first time (in your first weeks most of them are your old customers) and ${report.returningCustomers} returning.`
      : `${report.customers.value} customers came in: ${report.newCustomers.value} new and ${report.returningCustomers} returning.`
  );
  if (report.target) {
    h.push(
      report.target.reachedPct >= 100
        ? `Target reached: ${report.target.reachedPct}% of ${rupees(report.target.amount)}.`
        : `${report.target.reachedPct}% of your ${rupees(report.target.amount)} target.`
    );
  }
  if (report.bestStaff) h.push(`Top staff: ${report.bestStaff.staff} with ${rupees(report.bestStaff.amount)}.`);
  if (report.topServices[0]) h.push(`Most popular: ${report.topServices[0].service} (${report.topServices[0].count} times).`);
  if (report.atRisk.regulars > 0) h.push(`${report.atRisk.regulars} regulars are slipping away, about ${rupees(report.atRisk.monthlyAmount)} a month at risk.`);
  if (report.nextMonthSales != null && report.nextMonthSales > 0) h.push(`Next 30 days: about ${rupees(report.nextMonthSales)} expected.`);
  report.highlights = h;
  return report;
}

/* ------------------------------ Monthly target ------------------------------ */

export interface TargetPace {
  target: number;
  done: number;
  /** 0–100+, share of the target reached. */
  pct: number;
  remaining: number;
  /** Days left in the month, today included. */
  daysLeft: number;
  /** ₹ needed per day from today to reach the target (0 when reached). */
  perDay: number;
  /** Where a steady pace would be by the end of yesterday. */
  expectedByNow: number;
  status: "reached" | "ahead" | "on_track" | "behind";
  text: string;
  why: string;
}

/**
 * `salesBeforeToday` is the month's sales up to the end of yesterday;
 * `salesToday` is today's so far (counted in "done" but the per-day need
 * is worked out over the days left, today included).
 */
export function targetPace(input: { target: number; month: string; today: DateKey; salesBeforeToday: number; salesToday?: number }): TargetPace | null {
  const target = Number(input.target);
  if (!Number.isFinite(target) || target <= 0) return null;
  const { start, end } = monthDateKeys(input.month);
  const daysInMonth = daysBetweenDateKeys(start, end);
  const today = input.today < start ? start : input.today >= end ? addDaysToDateKey(end, -1) : input.today;
  const daysGone = daysBetweenDateKeys(start, today); // full days before today
  const daysLeft = Math.max(1, daysBetweenDateKeys(today, end));
  const done = Math.round((Number(input.salesBeforeToday) || 0) + (Number(input.salesToday) || 0));
  const remaining = Math.max(0, Math.round(target - done));
  const expectedByNow = Math.round((target * daysGone) / daysInMonth);
  const before = Number(input.salesBeforeToday) || 0;
  const perDay = remaining > 0 ? Math.ceil(Math.max(0, target - before) / daysLeft / 10) * 10 : 0;
  const pct = Math.round((done / target) * 100);
  let status: TargetPace["status"];
  if (done >= target) status = "reached";
  else if (daysGone === 0) status = "on_track";
  else if (before >= expectedByNow * 1.05) status = "ahead";
  else if (before >= expectedByNow * 0.9) status = "on_track";
  else status = "behind";

  const text =
    status === "reached"
      ? `Target reached: ${rupees(done)} of ${rupees(target)} (${pct}%).`
      : `${rupees(done)} of ${rupees(target)} (${pct}%). Need ${rupees(perDay)} a day for the next ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`;
  const why =
    daysGone === 0
      ? "First day of the month: the daily need is the target spread over the whole month."
      : `A steady pace would be ${rupees(expectedByNow)} by the end of yesterday; you had ${rupees(before)}. ${
          status === "ahead" ? "Ahead of pace." : status === "on_track" ? "About on pace." : status === "behind" ? "Behind pace." : ""
        }`.trim();
  return { target, done, pct, remaining, daysLeft, perDay, expectedByNow, status, text, why };
}

/** One line for the owner's evening WhatsApp. */
export function targetLine(p: TargetPace, language: "en" | "hi" | "hinglish" | "bn"): string {
  const done = rupees(p.done);
  const target = rupees(p.target);
  const perDay = rupees(p.perDay);
  if (p.status === "reached") {
    if (language === "hi") return `🎯 इस महीने का टारगेट पूरा: ${done} / ${target}।`;
    if (language === "bn") return `🎯 এই মাসের টার্গেট পূরণ: ${done} / ${target}।`;
    if (language === "hinglish") return `🎯 Is mahine ka target poora: ${done} / ${target}.`;
    return `🎯 Monthly target reached: ${done} of ${target}.`;
  }
  if (language === "hi") return `🎯 टारगेट: ${target} में से ${done} (${p.pct}%)। बाकी ${p.daysLeft} दिन, रोज़ ${perDay} चाहिए।`;
  if (language === "bn") return `🎯 টার্গেট: ${target}-এর মধ্যে ${done} (${p.pct}%)। বাকি ${p.daysLeft} দিন, রোজ ${perDay} দরকার।`;
  if (language === "hinglish") return `🎯 Target: ${target} mein se ${done} (${p.pct}%). Baaki ${p.daysLeft} din, roz ${perDay} chahiye.`;
  return `🎯 Target: ${done} of ${target} (${p.pct}%). Need ${perDay} a day for the last ${p.daysLeft} day${p.daysLeft === 1 ? "" : "s"}.`;
}

/** Reads a typed target ("2,00,000", "200000", "2L", "1.5 lakh"). null = clear it; "invalid" = can't read. */
export function parseMonthlyTarget(input: string): number | null | "invalid" {
  const raw = input.trim().toLowerCase().replace(/[₹,\s]/g, "");
  if (raw === "" || raw === "0") return null;
  const m = raw.match(/^(\d+(?:\.\d+)?)(l|lakh|lakhs|lac|k|thousand)?$/);
  if (!m) return "invalid";
  const n = Number(m[1]) * (m[2] === "k" || m[2] === "thousand" ? 1_000 : m[2] ? 100_000 : 1);
  if (!Number.isFinite(n) || n < 1000 || n > 100_000_000) return "invalid";
  return Math.round(n);
}

/** A starting target: last month's sales plus 10%, rounded up to ₹1,000. */
export function suggestedTarget(lastMonthSales: number | null | undefined): number | null {
  const s = Number(lastMonthSales);
  if (!Number.isFinite(s) || s < 5000) return null;
  return Math.ceil((s * 1.1) / 1000) * 1000;
}

/* --------------------------- WhatsApp wording --------------------------- */

const MONTHS: Record<"en" | "hi" | "bn", string[]> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
};

/** "November" / "नवंबर" / "নভেম্বর" for "2026-11". */
export function monthName(month: string, language: "en" | "hi" | "hinglish" | "bn"): string {
  const i = Number(month.slice(5, 7)) - 1;
  const list = MONTHS[language === "hinglish" ? "en" : language];
  return list[i] ?? month;
}

/** The "Reminders: …" part of the monthly WhatsApp. */
/**
 * Added to the monthly WhatsApp report in a salon's first weeks. The approved
 * template says "{{n}} new customers" and can't be reworded, so the note
 * rides on the free-text part that follows it (no full stop at the end: the
 * template supplies it).
 */
export function firstWeeksNote(language: "en" | "hi" | "hinglish" | "bn"): string {
  if (language === "hi") return "। ध्यान दें: शुरुआती हफ़्तों में ज़्यादातर 'नए' ग्राहक आपके पुराने ग्राहक हैं, जिनका Accelio में पहला बिल बना";
  if (language === "bn") return "। মনে রাখুন: প্রথম কয়েক সপ্তাহে বেশিরভাগ 'নতুন' গ্রাহক আপনার পুরনো গ্রাহক, যাদের Accelio-তে প্রথম বিল হয়েছে";
  if (language === "hinglish") return ". Dhyan dein: shuruaati hafton mein zyadatar 'naye' customers aapke purane customers hain, jinka Accelio mein pehla bill bana";
  return ". Note: in your first weeks most of the 'new' customers are your old customers, billed in Accelio for the first time";
}

export function recoveredText(amount: number | null, confidence: "none" | "low" | "ok", language: "en" | "hi" | "hinglish" | "bn"): string {
  const money = amount != null ? `₹${Math.round(amount).toLocaleString("en-IN")}` : null;
  if (money == null || confidence === "none") {
    if (language === "hi") return "अभी मापा नहीं गया";
    if (language === "bn") return "এখনও মাপা হয়নি";
    if (language === "hinglish") return "abhi measure nahi hua";
    return "not measured yet";
  }
  if (language === "hi") return `लगभग ${money} वापस आए (अनुमान)`;
  if (language === "bn") return `প্রায় ${money} ফিরে এসেছে (আনুমানিক)`;
  if (language === "hinglish") return `lagbhag ${money} wapas aaye (estimate)`;
  return `about ${money} brought back (estimated)`;
}
