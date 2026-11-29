/**
 * Performance check (not a test): `npm run bench:intelligence`.
 * Runs the intelligence engine on a simulated salon of N customers.
 */
import { generateDemoSalon } from "../src/lib/demo/generate";
import { analyzeBusiness } from "../src/lib/intelligence/business";

const N = Number(process.env.N ?? 5000);
const now = new Date("2026-11-29T12:00:00Z");
let t = Date.now();
const data = generateDemoSalon(N, now);
console.log(`generated ${data.customers.length} customers, ${data.visits.length} visits in ${Date.now() - t} ms`);
const customers = data.customers.map((c) => ({ id: c.key, name: c.name, phone: c.phone, gender: c.gender, canMessage: c.whatsappConsent, lastMessagedAt: null }));
const visits = data.visits.map((v) => ({ customerId: v.customerKey, at: v.at, service: v.service, amount: v.amount, billId: null, staff: v.staff }));
t = Date.now();
const insight = analyzeBusiness({ customers, visits, ctx: { now, timeZone: "Asia/Kolkata", salonType: "unisex" } });
console.log(`analyzeBusiness: ${Date.now() - t} ms (remind today ${insight.remindToday.length}, at risk ₹${Math.round(insight.monthlyAtRisk)})`);
