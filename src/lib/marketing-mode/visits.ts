/**
 * Marketing mode: for salons that keep their own billing software. Their
 * visits arrive as a daily file upload (any software's export), quick
 * visits typed at the counter, and WhatsApp QR check-ins. Pure.
 */

import { normalizeIndianMobile } from "@/lib/phone";
import { normalizeAmount, normalizeDate } from "@/lib/import/normalize";

export type BillingMode = "accelio" | "external";
export function billingMode(value: string | null | undefined): BillingMode {
  return value === "external" ? "external" : "accelio";
}

/* ---------------------------- File upload ---------------------------- */

export type VisitField = "phone" | "name" | "date" | "service" | "amount";
export type VisitMapping = Partial<Record<VisitField, string>>;

const SYNONYMS: Record<VisitField, string[]> = {
  phone: ["phone", "mobile", "mobile no", "mobile number", "phone number", "contact", "contact no", "customer mobile", "customer phone", "number"],
  name: ["name", "customer", "customer name", "client", "client name", "guest name"],
  date: ["date", "bill date", "invoice date", "visit date", "billed on", "created at", "date time", "datetime"],
  service: ["service", "services", "item", "items", "service name", "product", "description", "particulars"],
  amount: ["amount", "total", "bill amount", "net amount", "grand total", "net total", "paid", "amount paid", "invoice amount"],
};

/** Best guess of which column is which (owners can change it). */
export function suggestVisitMapping(headers: string[]): VisitMapping {
  const out: VisitMapping = {};
  const used = new Set<string>();
  for (const field of Object.keys(SYNONYMS) as VisitField[]) {
    const hit = headers.find((h) => !used.has(h) && SYNONYMS[field].includes(h.trim().toLowerCase().replace(/[_.]+/g, " ").replace(/\s+/g, " ")));
    if (hit) {
      out[field] = hit;
      used.add(hit);
    }
  }
  return out;
}

export function mappingReady(m: VisitMapping): boolean {
  return Boolean(m.phone && m.date);
}

/** Dates from Indian billing software are day-first: 05/06/2026 is 5 June. Also accepts "05-06-2026 14:32". */
export function parseVisitDate(raw: string | undefined): string | null {
  const s = (raw ?? "").trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?(\s*[AaPp][Mm])?.*$/, "");
  const r = normalizeDate(s);
  if (r.status === "ok") return r.value;
  if (r.status === "ambiguous") {
    const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (m) {
      const day = Number(m[1]);
      const month = Number(m[2]);
      const d = new Date(Date.UTC(Number(m[3]), month - 1, day));
      if (d.getUTCMonth() === month - 1 && d.getUTCDate() === day) return d.toISOString().slice(0, 10);
    }
  }
  const short = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/.exec(s);
  if (short) return parseVisitDate(`${short[1]}/${short[2]}/20${short[3]}`);
  return null;
}

export interface UploadedVisit {
  rowNumber: number;
  phone: string;
  name: string | null;
  date: string;
  service: string | null;
  amount: number | null;
  ref: string;
}

export interface VisitRowProblem {
  rowNumber: number;
  reason: string;
}

/** Same visit, same fingerprint: uploading a file twice never adds a visit twice. */
export function visitRef(phone: string, date: string, service: string | null, amount: number | null): string {
  return `up|${phone}|${date}|${(service ?? "").trim().toLowerCase().slice(0, 60)}|${amount ?? ""}`;
}

/** Turns file rows into visits; rows that can't be read are reported, not guessed. */
export function readVisitRows(rows: Record<string, string>[], mapping: VisitMapping, today: string): { visits: UploadedVisit[]; problems: VisitRowProblem[] } {
  const visits: UploadedVisit[] = [];
  const problems: VisitRowProblem[] = [];
  rows.forEach((row, i) => {
    const rowNumber = i + 2; // header is row 1
    const phone = normalizeIndianMobile(mapping.phone ? row[mapping.phone] : "");
    if (!phone) {
      problems.push({ rowNumber, reason: "No valid 10-digit mobile number (walk-in or guest?)" });
      return;
    }
    const date = parseVisitDate(mapping.date ? row[mapping.date] : "");
    if (!date) {
      problems.push({ rowNumber, reason: "Couldn't read the date" });
      return;
    }
    if (date > today) {
      problems.push({ rowNumber, reason: "Date is in the future" });
      return;
    }
    const service = mapping.service ? row[mapping.service]?.trim() || null : null;
    const amountResult = mapping.amount ? normalizeAmount(row[mapping.amount]) : null;
    const amount = amountResult && amountResult.value != null && amountResult.value >= 0 ? Math.round(amountResult.value * 100) / 100 : null;
    const name = mapping.name ? row[mapping.name]?.trim().replace(/\s+/g, " ").slice(0, 80) || null : null;
    visits.push({ rowNumber, phone, name, date, service: service?.slice(0, 80) ?? null, amount, ref: visitRef(phone, date, service, amount) });
  });
  return { visits, problems };
}

/* --------------------------- Stale-data guard ------------------------- */

/** In marketing mode, reminders pause once the newest visit data is older than this. */
export const STALE_AFTER_HOURS = 36;

export function visitDataIsStale(lastVisitDataAt: string | null | undefined, now: Date = new Date(), hours = STALE_AFTER_HOURS): boolean {
  if (!lastVisitDataAt) return true;
  return now.getTime() - new Date(lastVisitDataAt).getTime() > hours * 3_600_000;
}

/** "3 hours ago" / "2 days ago" for the dashboard. */
export function agoText(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "never";
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/* ----------------------------- QR to join ----------------------------- */

/** The message the QR fills in. Sending it is the customer's own yes. */
export function joinMessage(businessName: string): string {
  return `JOIN ${businessName}: please send me reminders and offers`;
}

/** wa.me link for the QR (the salon's WhatsApp number, digits only). */
export function joinLink(displayPhone: string | null | undefined, businessName: string): string | null {
  const digits = (displayPhone ?? "").replace(/\D/g, "");
  const n = digits.length === 10 ? `91${digits}` : digits.length >= 11 ? digits : null;
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(joinMessage(businessName))}` : null;
}

/** A customer message asking to join ("JOIN …", जॉइन, জয়েন). */
export function isJoinMessage(text: string | null | undefined): boolean {
  if (!text) return false;
  return /^\s*(join\b|जॉइन|জয়েন)/i.test(text.trim());
}

type Lang = "en" | "hi" | "hinglish" | "bn";
export function welcomeText(lang: Lang, businessName: string): string {
  switch (lang) {
    case "hi":
      return `${businessName} में आपका स्वागत है! 🙏 अब आपको यहीं रिमाइंडर और ऑफ़र मिलेंगे। बंद करने के लिए STOP लिखें।`;
    case "hinglish":
      return `${businessName} mein welcome! 🙏 Ab aapko yahin reminders aur offers milenge. Band karne ke liye STOP likhein.`;
    case "bn":
      return `${businessName}-এ স্বাগতম! 🙏 এখন থেকে এখানেই রিমাইন্ডার আর অফার পাবেন। বন্ধ করতে STOP লিখুন।`;
    default:
      return `Welcome to ${businessName}! 🙏 You'll get reminders and offers here. Reply STOP any time to stop.`;
  }
}

/* ------------------------- JOIN safety limits ------------------------ */

/** At most this many JOIN welcomes per salon per hour (a QR shared online can't run up the bill). */
export const JOIN_WELCOME_HOURLY_CAP = 30;

/**
 * Whether to send the JOIN welcome: once per customer ever, and within the
 * salon's hourly cap. (Repeat JOINs still check in and record consent.)
 */
export function shouldSendJoinWelcome(input: { alreadyWelcomed: boolean; welcomesLastHour: number; cap?: number }): boolean {
  if (input.alreadyWelcomed) return false;
  return input.welcomesLastHour < (input.cap ?? JOIN_WELCOME_HOURLY_CAP);
}

