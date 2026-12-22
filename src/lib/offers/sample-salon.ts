/**
 * A made-up unisex salon (about 130 customers, 10 months of bills) for the
 * smart-offers tests and the website's live example. Deterministic: the
 * same date always gives the same salon. Pure (no Supabase).
 */

import { analyzeBusiness, type BusinessInsight } from "@/lib/intelligence/business";
import { serviceKeyFor, type IntelContext, type IntelCustomer, type IntelVisit } from "@/lib/intelligence/engine";
import { businessDateKey, type DateKey } from "@/lib/dates";
import type { PlannerService } from "./planner";

const FIRST = ["Amit", "Rohit", "Vikram", "Sourav", "Arjun", "Rahul", "Deb", "Imran", "Karan", "Sanjay", "Ravi", "Manoj", "Aditya", "Nikhil", "Sumit", "Pritam", "Ankit", "Faizan", "Tanmoy", "Joy"];
const FIRST_F = ["Priya", "Riya", "Sneha", "Ananya", "Puja", "Moumita", "Ayesha", "Neha", "Tania", "Rimi", "Shreya", "Payel", "Isha", "Sana", "Debolina", "Kavya"];
const LAST = ["Das", "Sharma", "Roy", "Khan", "Gupta", "Paul", "Singh", "Ghosh", "Sen", "Verma", "Bose", "Ali"];

export const SAMPLE_PRICE_LIST: [string, number][] = [
  ["Haircut", 200],
  ["Beard trim", 100],
  ["Facial", 600],
  ["Hair spa", 900],
  ["Head massage", 120],
  ["Hair colour", 800],
  ["Threading", 50],
  ["Manicure", 400],
];

export interface SampleSalon {
  now: Date;
  today: DateKey;
  customers: IntelCustomer[];
  visits: IntelVisit[];
  insight: BusinessInsight;
  services: PlannerService[];
}

/** The sample salon as of `now` (12 noon in Kolkata works best). */
export function sampleSalon(now: Date = new Date("2026-12-13T06:30:00Z")): SampleSalon {
  const NOW = now;
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const customers: IntelCustomer[] = [];
  const visits: IntelVisit[] = [];
  let phoneN = 0;
  let nameN = 0;
  function addCustomer(id: string, gender: IntelCustomer["gender"] = "male", extra: Partial<IntelCustomer> = {}): void {
    phoneN++;
    nameN++;
    const first = gender === "female" ? FIRST_F[nameN % FIRST_F.length] : FIRST[nameN % FIRST.length];
    const name = `${first} ${LAST[(nameN * 7) % LAST.length]}`;
    customers.push({ id, name, phone: `+9198300${String(10000 + phoneN).slice(-5)}`, gender, canMessage: true, lastMessagedAt: null, ...extra });
  }
  function addVisit(id: string, ago: number, service: string, amount: number, discounted = false): void {
    let at = new Date(NOW.getTime() - ago * 86400000);
    at.setUTCHours(5 + Math.floor(rand() * 8), 0, 0, 0);
    // Tuesday is this salon's quiet day: most Tuesday visits really happen on Wednesday.
    if (at.getUTCDay() === 2 && rand() < 0.85) at = new Date(at.getTime() + 86400000);
    if (at > NOW) at = new Date(NOW.getTime() - 86400000);
    visits.push({ customerId: id, at: at.toISOString(), service, amount, billId: `${id}-${ago}-${service}`, staff: rand() < 0.5 ? "Sonu" : "Raju", discounted });
  }

  // 30 haircut regulars every ~28 days; 20 of them usually add a beard trim (haircut -> beard trim pair).
  for (let i = 0; i < 30; i++) {
    const id = `reg${i}`;
    addCustomer(id);
    const offset = Math.floor(rand() * 20);
    for (let ago = offset + 2; ago < 300; ago += 26 + Math.floor(rand() * 5)) {
      addVisit(id, ago, "Haircut", 200);
      if (i < 20 && rand() < 0.8) addVisit(id, ago, "Beard trim", 100);
    }
  }
  // 6 big spenders who come every ~3 weeks (gold), some drifting lately.
  for (let i = 0; i < 6; i++) {
    const id = `gold${i}`;
    addCustomer(id, i % 2 ? "female" : "male");
    const lastAgo = i < 4 ? 40 + i * 3 : 5;
    for (let ago = lastAgo; ago < 300; ago += 20) addVisit(id, ago, "Hair spa", i < 4 && ago === lastAgo ? 300 : 900);
  }
  // 25 slipping regulars: came monthly, last visit 55–80 days ago.
  for (let i = 0; i < 25; i++) {
    const id = `slip${i}`;
    addCustomer(id);
    const last = 55 + Math.floor(rand() * 25);
    for (let ago = last; ago < 300; ago += 28) addVisit(id, ago, "Haircut", 250);
  }
  // 15 lost: came monthly, then stopped 150–250 days ago.
  for (let i = 0; i < 15; i++) {
    const id = `lost${i}`;
    addCustomer(id);
    const last = 150 + Math.floor(rand() * 100);
    for (let ago = last; ago < 330; ago += 30) addVisit(id, ago, "Haircut", 220);
  }
  // 10 deal-seekers: always on an offer, also slipping.
  for (let i = 0; i < 10; i++) {
    const id = `deal${i}`;
    addCustomer(id);
    for (let ago = 60 + i; ago < 300; ago += 30) addVisit(id, ago, "Haircut", 150, true);
  }
  // 20 new customers: one visit 9–25 days ago.
  for (let i = 0; i < 20; i++) {
    const id = `new${i}`;
    addCustomer(id, i % 2 ? "female" : "male");
    addVisit(id, 9 + Math.floor(rand() * 16), "Haircut", 250);
  }
  // Facial is fading: 18 women had facials monthly until ~4 months ago, then mostly stopped.
  for (let i = 0; i < 18; i++) {
    const id = `fac${i}`;
    addCustomer(id, "female");
    for (let ago = 95 + i; ago < 300; ago += 30) addVisit(id, ago, "Facial", 600);
    addVisit(id, 20 + i, "Threading", 50);
  }
  // Not reachable: no consent, messaged 3 days ago, "do not remind".
  addCustomer("noconsent", "male", { canMessage: false });
  for (const ago of [70, 100, 130]) addVisit("noconsent", ago, "Haircut", 200);
  addCustomer("recent", "male", { lastMessagedAt: new Date(NOW.getTime() - 3 * 86400000).toISOString() });
  for (const ago of [70, 100, 130]) addVisit("recent", ago, "Haircut", 200);

  const ctx: IntelContext = { now: NOW, timeZone: "Asia/Kolkata", salonType: "unisex" };
  const insight = analyzeBusiness({ customers, visits, ctx });
  const services: PlannerService[] = SAMPLE_PRICE_LIST.map(([name, price]) => ({ name, price, key: serviceKeyFor(name, { salonType: "unisex" }) }));
  return { now: NOW, today: businessDateKey(NOW, "Asia/Kolkata"), customers, visits, insight, services };
}
