/**
 * Realistic simulated Kolkata salon data: used for the demo salon and for
 * performance checks. Deterministic (seeded). Pure.
 */

export interface DemoCustomer {
  key: string;
  name: string;
  phone: string;
  gender: "female" | "male";
  whatsappConsent: boolean;
}

export interface DemoVisit {
  customerKey: string;
  /** ISO timestamp */
  at: string;
  service: string;
  amount: number;
  staff: string;
}

export interface DemoData {
  customers: DemoCustomer[];
  visits: DemoVisit[];
  services: { name: string; price: number; returnDays: number }[];
  staff: string[];
}

const FIRST_F = ["Ananya", "Priya", "Moumita", "Riya", "Sneha", "Payel", "Ishita", "Rupsa", "Shreya", "Oindrila", "Tanushree", "Puja", "Madhurima", "Debolina", "Sohini", "Arpita", "Sayani", "Trisha", "Ankita", "Mousumi"];
const FIRST_M = ["Rohit", "Arjun", "Sourav", "Debjit", "Abhishek", "Kunal", "Ritam", "Subhajit", "Arindam", "Sayan", "Anirban", "Tathagata", "Rajdeep", "Sumit", "Aritra", "Soumya", "Pritam", "Indranil", "Biswajit", "Rahul"];
const LAST = ["Das", "Sen", "Ghosh", "Basu", "Saha", "Mukherjee", "Chatterjee", "Roy", "Pal", "Dey", "Banerjee", "Bose", "Sarkar", "Dutta", "Nandi", "Mitra", "Biswas", "Majumdar", "Kundu", "Sinha"];

const WOMEN_MENU: [string, number, number][] = [
  ["Threading (eyebrows)", 50, 18], ["Upper lip", 30, 18], ["Facial", 800, 32], ["Clean-up", 500, 22], ["Waxing (full arms)", 300, 26], ["Hair spa", 900, 35], ["Haircut (women)", 400, 50], ["Manicure", 500, 24],
];
const MEN_MENU: [string, number, number][] = [
  ["Haircut", 200, 30], ["Beard trim", 100, 12], ["Hair colour", 500, 42], ["Head massage", 150, 25], ["Facial", 700, 35],
];

export const DEMO_STAFF = ["Mitali", "Rina", "Rahul", "Bapi"];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * `count` customers with up to ~18 months of visits before `now`: regulars
 * on their own rhythm, some who drift away, some one-time visitors, slow
 * Tuesdays, women/men menus, staff mostly sticking to their customers.
 */
export function generateDemoSalon(count: number, now: Date, seed = 42): DemoData {
  const r = rng(seed);
  const customers: DemoCustomer[] = [];
  const visits: DemoVisit[] = [];
  for (let i = 0; i < count; i++) {
    const female = r() < 0.55;
    const name = `${(female ? FIRST_F : FIRST_M)[Math.floor(r() * 20)]} ${LAST[Math.floor(r() * 20)]}`;
    // Demo numbers: 10 digits starting with 9; the demo business can never send WhatsApp.
    const phone = `+919${String(100000000 + ((i * 7919 + 12345) % 900000000)).padStart(9, "0")}`;
    const key = `d${i}`;
    customers.push({ key, name, phone, gender: female ? "female" : "male", whatsappConsent: r() < 0.75 });

    const menu = female ? WOMEN_MENU : MEN_MENU;
    const loyalty = r();
    const churnAfter = loyalty < 0.15 ? 0 : loyalty < 0.35 ? 30 + r() * 200 : loyalty < 0.45 ? 200 + r() * 250 : 99999;
    const joinedDaysAgo = 20 + Math.floor(r() * 520);
    const staffPool = female ? ["Mitali", "Rina"] : ["Rahul", "Bapi"];
    const myStaff = staffPool[Math.floor(r() * 2)];
    for (let m = 0; m < menu.length; m++) {
      const [service, price, cycle] = menu[m];
      if (m > 0 && r() < 0.55) continue;
      const personal = cycle * (0.8 + r() * 0.5);
      let ago = joinedDaysAgo - Math.floor(r() * personal);
      let lived = 0;
      let first = true;
      while (ago > 0 && (first || lived < churnAfter)) {
        first = false;
        const at = new Date(now.getTime() - ago * 86400000);
        if (at.getUTCDay() === 2 && r() < 0.6) {
          ago -= 1;
          continue;
        }
        at.setUTCHours(r() < 0.6 ? 12 : 5, Math.floor(r() * 60), 0, 0);
        visits.push({ customerKey: key, at: at.toISOString(), service, amount: price, staff: r() < 0.8 ? myStaff : staffPool[Math.floor(r() * 2)] });
        const gap = Math.max(3, Math.round(personal * (0.75 + r() * 0.5) * (r() < 0.1 ? 2 : 1)));
        ago -= gap;
        lived += gap;
      }
    }
  }
  const services = [...WOMEN_MENU, ...MEN_MENU]
    .filter((s, i, all) => all.findIndex((x) => x[0] === s[0]) === i)
    .map(([name, price, returnDays]) => ({ name, price, returnDays }));
  return { customers, visits, services, staff: DEMO_STAFF };
}
