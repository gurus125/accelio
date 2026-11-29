/**
 * Accuracy test from the command line: `npm run backtest` (simulated salon)
 * or `npm run backtest -- path/to/visits.csv` with columns
 * customer,date,service,amount (one row per service line; customer can be a
 * name or phone; date as YYYY-MM-DD). Prints how well Accelio would have
 * predicted the last 60 days. Use it on a pilot salon's export (names and
 * phones removed is fine) to tune the engine against real data.
 */
import { readFileSync } from "node:fs";
import { generateDemoSalon } from "../src/lib/demo/generate";
import { runBacktest, describeBacktest } from "../src/lib/intelligence/backtest";
import type { IntelCustomer, IntelVisit } from "../src/lib/intelligence/engine";

const file = process.argv[2];
const horizon = Number(process.env.HORIZON ?? 60);
let customers: IntelCustomer[] = [];
let visits: IntelVisit[] = [];
let now = new Date();

if (file) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const col = (name: string) => header.indexOf(name);
  const [ci, di, si, ai] = [col("customer"), col("date"), col("service"), col("amount")];
  if (ci < 0 || di < 0) throw new Error("CSV needs at least 'customer' and 'date' columns.");
  const ids = new Map<string, string>();
  let latest = 0;
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((c) => c.trim());
    const key = cells[ci];
    if (!key || !cells[di]) continue;
    if (!ids.has(key)) ids.set(key, `c${ids.size}`);
    const at = new Date(`${cells[di]}T06:30:00Z`);
    if (!Number.isFinite(at.getTime())) continue;
    latest = Math.max(latest, at.getTime());
    visits.push({ customerId: ids.get(key) as string, at: at.toISOString(), service: si >= 0 ? cells[si] || null : null, amount: ai >= 0 ? Number(cells[ai]) || null : null, billId: null, staff: null });
  }
  customers = Array.from(ids.values()).map((id) => ({ id, name: id, phone: "", gender: null, canMessage: true, lastMessagedAt: null }));
  now = new Date(latest + 86400000);
} else {
  now = new Date("2026-11-29T12:00:00Z");
  const demo = generateDemoSalon(Number(process.env.N ?? 2000), now, Number(process.env.SEED ?? 42));
  customers = demo.customers.map((c) => ({ id: c.key, name: c.name, phone: c.phone, gender: c.gender, canMessage: c.whatsappConsent, lastMessagedAt: null }));
  visits = demo.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff }));
}

const t = Date.now();
const r = runBacktest({ customers, visits, ctx: { now, timeZone: "Asia/Kolkata", salonType: "unisex" }, horizonDays: horizon });
const pct = (n: number | null) => (n == null ? "—" : `${(n * 100).toFixed(1)}%`);
console.log(describeBacktest(r));
console.log(`customers scored ${r.customersScored}, came back ${r.returned} (${Date.now() - t} ms)`);
console.log(`within ±${r.toleranceDays} days: ${pct(r.dateHitRate)} (plain cycle: ${pct(r.baseHitRate ?? null)}) | in range: ${pct(r.rangeCoverage)} | median miss: ${r.medianErrorDays ?? "—"} days`);
console.log(`AUC ${r.auc?.toFixed(3) ?? "—"} | Brier ${r.brier?.toFixed(3) ?? "—"}`);
console.log("calibration (said -> came):");
for (const b of r.calibration) console.log(`  ${b.label.padEnd(9)} n=${String(b.customers).padStart(5)}  said ${pct(b.predicted).padStart(6)}  came ${pct(b.actual).padStart(6)}`);
console.log("by status at cutoff:");
for (const s of r.byStatus) console.log(`  ${s.status.padEnd(9)} n=${String(s.customers).padStart(5)}  came back ${pct(s.customers ? s.returned / s.customers : null)}`);
