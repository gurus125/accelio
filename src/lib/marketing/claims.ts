/**
 * Every claim the website makes about Accelio, in one place, each with the
 * reason it can be made. Numbers come from the product's own constants, so
 * a change in the product changes the website (scripts/claims-tests.ts
 * checks that, and that no claim uses words Accelio can't back up).
 *
 * The rule: a claim is something the product does, a limit it enforces, or
 * a target it is built and measured against. No customer counts, no
 * promised results, no awards, no testimonials. Real stories go in the
 * stories slot once there are real ones.
 *
 * Pure: safe to import anywhere.
 */

import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { STAFF_FIX_MINUTES } from "@/lib/counter/fix";
import { PLANS, formatPlanPrice } from "@/lib/billing/plans";
import { FREE_MONTH_DAYS, FREE_MONTH_OUTREACH_CAP, FREE_MONTH_START_WINDOW_DAYS } from "@/lib/billing/free-month";
import { TEMPLATE_LANGUAGES } from "@/lib/templates/catalog";
import { SCREEN_LANGUAGES } from "@/lib/i18n/ui-labels";
import { RECOMMENDATION_CONTACT_COOLDOWN_DAYS } from "@/lib/recommendations/constants";
import { WIN_BACK_MAX_TRIES } from "@/lib/intelligence/win-back";
import { FEEDBACK_COOLDOWN_DAYS } from "@/lib/feedback/feedback";
import { DEFAULT_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { WARMUP_DAYS, WARMUP_DAYS_LONG } from "@/lib/intelligence/history";
import { DAYS_FOR_REAL_NUMBER } from "@/lib/proof/real-number";
import { OFFER_TYPE_LABELS } from "@/lib/offers/planner";

export type ClaimArea = "counter" | "whatsapp" | "proof" | "intelligence" | "trust" | "price";

export interface Claim {
  id: string;
  area: ClaimArea;
  /** The big number or word. */
  big: string;
  /** For the animated counter: the number inside `big`, with what goes before and after it. */
  count?: { to: number; prefix?: string; suffix?: string };
  /** The claim in one line. */
  text: string;
  /** Hindi, for the pages that show both. */
  hi?: string;
  /** How Accelio can say this. Shown under "How we can say this". */
  basis: string;
}

/**
 * Automated checks run on every change (the sum of the checks in
 * scripts/*-tests.ts, each run in 4 time zones). Rounded down; raise it
 * when it grows, never above the real count.
 */
export const AUTOMATED_CHECKS = 2000;
export const TEST_TIME_ZONES = 4;

const starter = PLANS.starter;
const growth = PLANS.growth;
const LANGUAGE_NAMES: Record<(typeof TEMPLATE_LANGUAGES)[number], string> = { en: "English", hi: "Hindi", hinglish: "Hinglish", bn: "Bengali" };
export const MESSAGE_LANGUAGES = TEMPLATE_LANGUAGES.map((l) => LANGUAGE_NAMES[l]);
const oneIn = Math.round(100 / DEFAULT_HOLDOUT_PERCENT);
const OFFER_TYPES = Object.keys(OFFER_TYPE_LABELS);

export const CLAIMS: Claim[] = [
  /* ------------------------------ Counter ------------------------------ */
  {
    id: "bill-regular",
    area: "counter",
    big: `${BILL_TARGET_SECONDS.repeat} seconds`,
    count: { to: BILL_TARGET_SECONDS.repeat, suffix: " seconds" },
    text: `Built to bill a regular in under ${BILL_TARGET_SECONDS.repeat} seconds.`,
    hi: `पुराने ग्राहक का बिल ${BILL_TARGET_SECONDS.repeat} सेकंड में।`,
    basis: `Type 4 digits of the phone number, tap their usual services, save. ${BILL_TARGET_SECONDS.repeat} seconds is the target the counter is built and measured against, and your own bill times are shown in the Day report.`,
  },
  {
    id: "bill-new",
    area: "counter",
    big: `${BILL_TARGET_SECONDS.new} seconds`,
    count: { to: BILL_TARGET_SECONDS.new, suffix: " seconds" },
    text: `Built to bill a new customer in under ${BILL_TARGET_SECONDS.new} seconds: a number and a name.`,
    basis: `A new customer needs a phone number and a name (and gender in a parlour or unisex salon). ${BILL_TARGET_SECONDS.new} seconds is the target; the Day report shows how long your staff really take.`,
  },
  {
    id: "free-counter",
    area: "price",
    big: "₹0",
    text: "The billing counter is free, for as many customers as you have.",
    hi: "बिलिंग काउंटर हमेशा मुफ़्त।",
    basis: "The Free plan has no customer limit and no time limit: billing, customer history, the day-end report and sharing a bill from your own WhatsApp. You pay for WhatsApp sent by Accelio, GST invoices and separate staff logins.",
  },
  {
    id: "offline",
    area: "counter",
    big: "No internet? Keep billing.",
    text: "If the internet drops, bills are saved on the phone and sent when it is back, with the real bill time.",
    hi: "इंटरनेट बंद हो तब भी बिल बनते रहें।",
    basis: "The counter screen is kept on the phone, and each bill waits there until the counter is next open with internet. The bill keeps the time it was really made. Offline, a customer's card shows their name and number only.",
  },
  {
    id: "no-double-bills",
    area: "counter",
    big: "No double bills",
    text: "A double tap on Save, or a retry on bad network, never makes two bills.",
    basis: "Every bill carries its own one-time reference, and the database refuses a second bill with the same one.",
  },
  {
    id: "fix-bill",
    area: "counter",
    big: `${STAFF_FIX_MINUTES} minutes`,
    count: { to: STAFF_FIX_MINUTES, suffix: " minutes" },
    text: `The last bill can be cancelled and billed again for ${STAFF_FIX_MINUTES} minutes, with a reason.`,
    basis: `A mistake at the counter is corrected on the spot. Fixed bills and discounts are counted per staff member in the owner's "money leaks" view, so an unusual number stands out.`,
  },
  {
    id: "any-phone",
    area: "counter",
    big: "Any Android phone",
    text: "Made and checked for cheap phones and slow mobile data.",
    basis: "Every page has a size limit that is checked before each release, the counter the tightest of all. Large buttons, one-hand use, and it can be added to the home screen like an app.",
  },

  /* ------------------------------ WhatsApp ----------------------------- */
  {
    id: "own-rhythm",
    area: "whatsapp",
    big: "Their own rhythm",
    text: "Each customer is reminded when they are due by their own gap, not on one date for everyone.",
    hi: "हर ग्राहक को उसके अपने समय पर याद दिलाया जाता है।",
    basis: "Accelio measures the gaps between each customer's visits for each service (a haircut every 4 weeks, a beard trim every 10 days), starting from the usual gap for the service and relying mostly on their own from the fourth visit. One reminder at a time, when the first of their services falls due.",
  },
  {
    id: "languages",
    area: "whatsapp",
    big: `${TEMPLATE_LANGUAGES.length} languages`,
    count: { to: TEMPLATE_LANGUAGES.length, suffix: " languages" },
    text: `Messages in ${MESSAGE_LANGUAGES.slice(0, -1).join(", ")} and ${MESSAGE_LANGUAGES[MESSAGE_LANGUAGES.length - 1]}.`,
    basis: `Bills, reminders, offers and the owner's updates are written in each of the ${TEMPLATE_LANGUAGES.length} languages; you pick one for your salon. Screens are in English with Hindi or Bengali labels alongside (${SCREEN_LANGUAGES.length} choices).`,
  },
  {
    id: "no-spam",
    area: "whatsapp",
    big: `${WIN_BACK_MAX_TRIES} tries, then stop`,
    count: { to: WIN_BACK_MAX_TRIES, suffix: " tries, then stop" },
    text: `Accelio's own reminders never go to a number messaged in the last ${RECOMMENDATION_CONTACT_COOLDOWN_DAYS} days, and after ${WIN_BACK_MAX_TRIES} reminders it stops until they visit.`,
    hi: "कोई स्पैम नहीं।",
    basis: `Built into Accelio's reminders and smart offers: a ${RECOMMENDATION_CONTACT_COOLDOWN_DAYS}-day gap for one number, at most ${WIN_BACK_MAX_TRIES} reminders for one absence, and a rating request at most once in ${FEEDBACK_COOLDOWN_DAYS} days. Campaigns and messages you choose to send yourself are not held back, and a WhatsApp bill goes with each bill.`,
  },
  {
    id: "consent",
    area: "trust",
    big: "Only if they said yes",
    text: "Reminders and offers go only to customers recorded as having agreed. A reply of STOP ends them.",
    hi: "रिमाइंडर और ऑफ़र सिर्फ़ उन्हीं को जो हाँ कह चुके हैं।",
    basis: "A customer agrees by tapping Yes on the WhatsApp bill, by messaging you, or by telling your staff, who tick it at the counter. A yes is saved with its date and where it came from, and every send checks it. A reply of just STOP or UNSUBSCRIBE is recorded and honoured until they opt in again.",
  },
  {
    id: "discreet",
    area: "whatsapp",
    big: "Discreet",
    text: "For parlours: a reminder never names the service.",
    basis: 'With discreet reminders on, a message says "time for your next visit" and nothing about what the visit was for.',
  },
  {
    id: "official-whatsapp",
    area: "trust",
    big: "Official WhatsApp",
    text: "Sent through WhatsApp's own Business platform, from your salon's number.",
    basis: "Accelio uses the WhatsApp Business Platform and message templates that WhatsApp approves, not the unofficial apps that can get a number blocked.",
  },

  /* ------------------------------- Proof ------------------------------- */
  {
    id: "holdback",
    area: "proof",
    big: `1 in ${oneIn} kept aside`,
    text: `About 1 in ${oneIn} customers who are due gets no reminder, on purpose, so the money is measured and not guessed.`,
    hi: "पैसा अंदाज़े से नहीं, नाप कर दिखाया जाता है।",
    basis: `${DEFAULT_HOLDOUT_PERCENT}% of due customers are picked at random and not reminded. The return rate of the reminded group minus that of the group kept aside is what the reminders really did. You can change the share, or switch it off.`,
  },
  {
    id: "estimate-labelled",
    area: "proof",
    big: "Labelled “estimated”",
    text: "The money-back report labels its ₹ an estimate, and shows the numbers behind it.",
    basis: "The money-back report shows both groups, how many came back in each and what they spent. With fewer than 20 customers in a group the number carries a warning that it can swing; with nobody kept aside there is no number.",
  },
  {
    id: "offer-results",
    area: "proof",
    big: "After the discount",
    text: "An offer's result is what it left you after the discount and the messages, not sales.",
    basis: "Each offer is compared with customers kept aside. The discount that went to people who would have come anyway, and the cost of the messages, are taken off. \"Worked\" is said only when chance is an unlikely explanation (about 9 in 10).",
  },

  /* ---------------------------- Intelligence --------------------------- */
  {
    id: "offer-kinds",
    area: "intelligence",
    big: `${OFFER_TYPES.length} kinds of offer`,
    count: { to: OFFER_TYPES.length, suffix: " kinds of offer" },
    text: "Accelio picks the offer, the customers and the smallest discount that still works.",
    basis: `From your bills it plans up to ${OFFER_TYPES.length} kinds of offer (win back, second visit, slow day, add-on, bring back a service, festival, thank-you, prepaid pack), each customer in at most one, and drops any that would not pay for itself.`,
  },
  {
    id: "says-not-yet",
    area: "intelligence",
    big: "Says “not yet”",
    text: "Comparisons that need more of your own days show the date they will be ready.",
    hi: "जब तक पता नहीं, Accelio अंदाज़ा नहीं लगाता।",
    basis: `A week-on-week comparison needs 5 weeks of bills. Insights and the monthly report wait ${WARMUP_DAYS} days (${WARMUP_DAYS_LONG} for parlours and unisex salons) before counting anyone as new, because in the first weeks a first bill is usually an old customer. ₹ figures before then are marked as starting estimates. Your own "₹ you're losing" number appears after ${DAYS_FOR_REAL_NUMBER} days of bills, or on day one if you bring your register.`,
  },
  {
    id: "checks-itself",
    area: "intelligence",
    big: "Checks itself",
    text: "Accelio compares its own forecast with what happened, every week, and shows you how close it was.",
    basis: "Each morning's forecast for the next 7 days is kept and later compared with the customers who came. A separate test replays your last 60 days to see how many customers came within 5 days of the predicted date. Both are on your Insights page.",
  },
  {
    id: "where-lost",
    area: "intelligence",
    big: "Where, and how sure",
    text: "Finds where more customers than usual don't come back in time, and says when the pattern could be chance.",
    basis: "After visits with one staff member, after one service, on the busiest days: each visit is compared with visits in the same months by similar customers, and the bar rises with the number of things compared. \"Clear\" is said only when the gap is too big to be chance.",
  },
  {
    id: "why-on-every-number",
    area: "intelligence",
    big: "A “why” on every number",
    text: "Most Insights cards and every customer page explain how their number was worked out.",
    basis: "They carry a \"Why?\" that explains the method, the comparison and the assumptions behind the number.",
  },

  /* -------------------------------- Trust ------------------------------ */
  {
    id: "your-data",
    area: "trust",
    big: "Your list stays yours",
    text: "Download your customer list at any time. Each salon sees only its own data.",
    basis: "The customer list exports to a spreadsheet in one tap. Every table in the database is locked to the salon it belongs to, and the app shows staff only the pages their role allows (owner, manager, counter staff).",
  },
  {
    id: "tested",
    area: "trust",
    big: `${AUTOMATED_CHECKS.toLocaleString("en-IN")}+ checks`,
    count: { to: AUTOMATED_CHECKS, suffix: "+ checks" },
    text: `Accelio has over ${AUTOMATED_CHECKS.toLocaleString("en-IN")} automated checks, each run in ${TEST_TIME_ZONES} time zones.`,
    basis: "Bills, GST, reminders, limits, the money-back maths and every part of Accelio Intelligence are covered by tests we run before a release. Time zones matter because a bill at 11:50 pm must land on the right day.",
  },

  /* -------------------------------- Price ------------------------------ */
  {
    id: "starter-price",
    area: "price",
    big: `${formatPlanPrice(starter)} a month`,
    text: `${starter.name}: WhatsApp bills and reminders, with ${starter.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")} messages included.`,
    basis: `The ${starter.name} plan is ${formatPlanPrice(starter)} a month and includes ${starter.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")} WhatsApp messages. ${growth.name} is ${formatPlanPrice(growth)} with ${growth.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")}. More messages are a paid top-up.`,
  },
  {
    id: "free-month",
    area: "price",
    big: `${FREE_MONTH_DAYS} days free`,
    count: { to: FREE_MONTH_DAYS, suffix: " days free" },
    text: `One free month of reminders: ${FREE_MONTH_DAYS} days from your first reminder. No card, no UPI.`,
    basis: `The ${FREE_MONTH_DAYS} days start when your first reminder goes out, with up to ${FREE_MONTH_OUTREACH_CAP} reminders and offers, once per salon. Send your first reminder within ${FREE_MONTH_START_WINDOW_DAYS} days of starting it. If you don't continue, your bills and customers stay.`,
  },
];

export function claim(id: string): Claim {
  const found = CLAIMS.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown claim: ${id}`);
  return found;
}

export function claimsFor(...areas: ClaimArea[]): Claim[] {
  return CLAIMS.filter((c) => areas.includes(c.area));
}

/**
 * Words the website must not use about Accelio, because nothing in the
 * product can back them up (yet). Checked against every claim and every
 * page's text in scripts/claims-tests.ts.
 */
export const UNBACKED_WORDS = [
  "guarantee",
  "guaranteed",
  "#1",
  "no. 1",
  "number one",
  "best in india",
  "trusted by",
  "award",
  "certified",
  "bank-grade",
  "100% secure",
  "risk-free",
  "double your",
  "triple your",
  "instant results",
];
