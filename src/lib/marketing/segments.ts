/**
 * The three kinds of shop Accelio is for, each with its own page
 * (/for/mens-salon, /for/unisex-salon, /for/beauty-parlour). Return days
 * come from the same presets the counter uses, so the page and the product
 * say the same thing. Pure.
 */

import { PRESET_SERVICES, type SalonType } from "@/lib/counter/presets";

export interface Segment {
  slug: "mens-salon" | "unisex-salon" | "beauty-parlour";
  salonType: SalonType;
  photo: "mens" | "unisex" | "parlour";
  name: string;
  hi: string;
  title: string;
  description: string;
  heroLine: string;
  pains: string[];
  highlights: { title: string; text: string }[];
  faqs: { q: string; a: string }[];
}

export const SEGMENTS: Segment[] = [
  {
    slug: "mens-salon",
    salonType: "salon",
    photo: "mens",
    name: "Men's salons",
    hi: "जेंट्स सैलून",
    title: "Accelio for men's salons: free billing that brings regulars back",
    description: "Free billing counter for men's salons. Knows when each customer is due for a haircut or beard trim and reminds them on WhatsApp.",
    heroLine: "Your regulars come every 3–5 weeks for a haircut and every 10 days for a beard. Accelio notices the day someone is late, and reminds them before they try the shop next door.",
    pains: [
      "A regular skips a month and nobody notices until he's gone for good.",
      "The register shows names, not who is due this week.",
      "Busy Sundays, empty Tuesdays.",
    ],
    highlights: [
      { title: "Haircut + beard in two taps", text: "His usual services are one tap. A regular's bill takes about 10 seconds." },
      { title: "Beard every 10 days, haircut every 4 weeks", text: "Accelio learns each customer's own rhythm per service, not one number for everyone." },
      { title: "Fill quiet weekdays", text: "\"Fill my slow day\" sends an offer only to customers who are due anyway." },
    ],
    faqs: [
      { q: "My customers are walk-ins, not appointments. Does it still work?", a: "Yes. Accelio is built for walk-in shops: it works from bills, not bookings." },
      { q: "Do I need a computer?", a: "No. Any Android phone at the counter is enough, even with weak internet." },
    ],
  },
  {
    slug: "unisex-salon",
    salonType: "unisex",
    photo: "unisex",
    name: "Unisex salons",
    hi: "यूनिसेक्स सैलून",
    title: "Accelio for unisex salons: one counter, every customer, every service",
    description: "Free billing counter for unisex salons with staff sales, day-end report and WhatsApp reminders for every service.",
    heroLine: "Haircuts, colour, threading, facials: every service has its own rhythm. Accelio keeps track of all of them for every customer, and tells you who to call today.",
    pains: [
      "Many services, many staff: hard to know who earned what.",
      "Colour clients disappear after one visit.",
      "Cash, UPI and card never quite match at closing.",
    ],
    highlights: [
      { title: "Sales per staff member", text: "Pick who did each service; the day report shows each person's sales." },
      { title: "Colour every 6 weeks, threading every 18 days", text: "Separate reminders per service, so customers hear about the right thing at the right time." },
      { title: "Closing in one tap", text: "Cash, UPI and card totals, top services and new vs returning customers." },
    ],
    faqs: [
      { q: "Can staff use it without a login each?", a: "Yes. Staff names are just labels on the bill; only the owner needs a login. Growth adds staff logins." },
      { q: "Does it make GST invoices?", a: "Yes, on paid plans: numbered GST invoices you can print or send on WhatsApp." },
    ],
  },
  {
    slug: "beauty-parlour",
    salonType: "parlour",
    photo: "parlour",
    name: "Beauty parlours",
    hi: "ब्यूटी पार्लर",
    title: "Accelio for beauty parlours: discreet reminders, more regulars",
    description: "Free billing counter for beauty parlours. Discreet WhatsApp reminders that never name the service, in English, Hindi or Bengali.",
    heroLine: "Threading every 2–3 weeks, waxing every month, a facial before every function. Accelio reminds each customer gently, and never names the service in the message.",
    pains: [
      "Customers don't want \"time for your waxing\" on their phone.",
      "Regulars try another parlour when you're full on a festival week.",
      "No time to call everyone who is due.",
    ],
    highlights: [
      { title: "Discreet mode", text: "Reminders say \"time for your next visit\", never the service." },
      { title: "In her language", text: "Messages in English, हिन्दी, Hinglish or বাংলা." },
      { title: "Wallet and stamp card", text: "Cashback and \"6th visit 20% off\" bring her back to you, not the parlour next door." },
    ],
    faqs: [
      { q: "Will my customers be messaged without asking?", a: "No. Only customers who say Yes get reminders and offers, and STOP always works." },
      { q: "Can I keep notes like colour shades or allergies?", a: "Yes, on the customer card. Staff see them at billing." },
    ],
  },
];

export function getSegment(slug: string): Segment | null {
  return SEGMENTS.find((s) => s.slug === slug) ?? null;
}

/** The services and return days shown on a segment page (from the counter's presets). */
export function segmentRhythm(segment: Segment, limit = 6): { name: string; days: number }[] {
  return PRESET_SERVICES[segment.salonType].slice(0, limit).map((s) => ({ name: s.name, days: s.returnDays }));
}
