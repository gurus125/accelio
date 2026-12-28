/**
 * Questions owners ask, with answers that say what the product does
 * today. Numbers come from the product's constants, like the claims.
 * Plain strings, so the same text feeds the page and the search-engine
 * data. Pure.
 */

import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { STAFF_FIX_MINUTES } from "@/lib/counter/fix";
import { PLANS, formatPlanPrice } from "@/lib/billing/plans";
import { FREE_MONTH_DAYS, FREE_MONTH_OUTREACH_CAP } from "@/lib/billing/free-month";
import { RECOMMENDATION_CONTACT_COOLDOWN_DAYS } from "@/lib/recommendations/constants";
import { WIN_BACK_MAX_TRIES } from "@/lib/intelligence/win-back";
import { DEFAULT_HOLDOUT_PERCENT, MAX_HOLDOUT_PERCENT } from "@/lib/proof/holdout";
import { DAYS_FOR_REAL_NUMBER, REGISTER_CUSTOMERS_FOR_REAL_NUMBER } from "@/lib/proof/real-number";
import { MESSAGE_LANGUAGES } from "@/lib/marketing/claims";

export interface Faq {
  q: string;
  a: string;
}
export interface FaqGroup {
  id: string;
  title: string;
  hi: string;
  items: Faq[];
}

const starter = PLANS.starter;
const growth = PLANS.growth;
const messages = (n: number | null) => (n == null ? "unlimited" : n.toLocaleString("en-IN"));
const languages = `${MESSAGE_LANGUAGES.slice(0, -1).join(", ")} and ${MESSAGE_LANGUAGES[MESSAGE_LANGUAGES.length - 1]}`;

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "start",
    title: "Getting started",
    hi: "शुरुआत",
    items: [
      {
        q: "What do I need to start?",
        a: "An Android phone or tablet with internet. Sign up, pick men's salon, unisex salon or beauty parlour, and Accelio fills in a price list and usual return days that you can edit. Your first bill takes about a minute.",
      },
      {
        q: "Do I need a computer or a printer?",
        a: "No. Accelio runs in the browser on any Android phone or tablet, and on a computer if you have one. Bills go to the customer on WhatsApp. A printer is optional: GST invoices can be printed on A4 or a thermal printer.",
      },
      {
        q: "Can I bring my old register or customer list?",
        a: `Yes. Upload an Excel or CSV file with names, phone numbers and last visit dates. Accelio shows who is overdue at once, and with ${REGISTER_CUSTOMERS_FOR_REAL_NUMBER} or more customers in the file you see your own "₹ you're losing" number on day one. Without a file, that number comes after ${DAYS_FOR_REAL_NUMBER} days of bills.`,
      },
      {
        q: "How soon is it useful?",
        a: "Billing and the day-end report work from the first bill. Reminders work from day one too, using the usual gap for each service, and switch to each customer's own rhythm once Accelio has seen them twice. Comparisons such as this week against your usual week wait for 5 weeks of bills, and Accelio shows the date each one will be ready.",
      },
      {
        q: "My staff don't type much English.",
        a: "They mostly type phone digits. Screen labels come in English, Hindi and Bengali, a regular's usual services are one tap each, and Help has short how-to videos with captions in all three languages. There is a practice bill to try before the first real one.",
      },
      {
        q: "I already use billing software. Do I have to switch?",
        a: "No. Keep your software and use Accelio for the customers: upload your customer file from time to time, or put the Accelio QR at the counter so customers join on WhatsApp, and log visits with a quick tap. Accelio does the reminders and the proof.",
      },
    ],
  },
  {
    id: "counter",
    title: "Billing counter",
    hi: "बिलिंग काउंटर",
    items: [
      {
        q: "How fast is a bill, really?",
        a: `The counter is built and measured against two targets: a regular in under ${BILL_TARGET_SECONDS.repeat} seconds (4 digits of the phone number, tap the usual services, save) and a new customer in under ${BILL_TARGET_SECONDS.new} seconds (number and name). Your Day report shows how long your own staff take, so you can see it for yourself.`,
      },
      {
        q: "What if the internet stops?",
        a: "Keep billing. The counter opens without internet, saves each bill on the phone, and sends them when the internet is back. Each bill keeps the time it was really made.",
      },
      {
        q: "What if staff tap Save twice, or bill the wrong thing?",
        a: `A second tap never makes a second bill. A wrong bill can be fixed by staff for ${STAFF_FIX_MINUTES} minutes and by the owner for 24 hours, with a reason. Every fixed bill is counted in the owner's money-leaks view.`,
      },
      {
        q: "Can one bill be paid partly in cash and partly by UPI?",
        a: "Yes. A bill can be split across cash, UPI and card, and the day report counts each part. Add your UPI ID in Settings and the counter shows a QR with the amount already filled in.",
      },
      {
        q: "Does Accelio make GST invoices?",
        a: "Yes, on the paid plans and in the free month. Add your GSTIN once: every bill gets a numbered invoice (CGST and SGST, or IGST for a business customer in another state), numbers never skip within a financial year, and there is a monthly report with a file for your CA. Composition-scheme salons get a bill of supply. The free plan gives a simple receipt.",
      },
      {
        q: "Can my staff see my sales?",
        a: `Only what you allow. Counter staff see the billing screen, the day report without staff-wise sales, and Help. Managers also see customers and can run offers. Insights, money reports and settings are for the owner. Staff logins come with the paid plans (${starter.limits.maxStaff} on ${starter.name}, ${growth.limits.maxStaff} on ${growth.name}).`,
      },
      {
        q: "Does it do appointments, stock or salaries?",
        a: "No. Accelio does three things: bill fast, bring customers back, and prove what that earned. It does not have an appointment calendar, inventory or payroll.",
      },
    ],
  },
  {
    id: "whatsapp",
    title: "WhatsApp reminders",
    hi: "WhatsApp रिमाइंडर",
    items: [
      {
        q: "Do messages come from my own number?",
        a: "From your salon's WhatsApp Business number, connected to Accelio through WhatsApp's official Business Platform. We help you set it up; Meta's approval usually takes a few days, and billing works fully in the meantime. On the free plan you can share each bill from your own WhatsApp.",
      },
      {
        q: "Will my customers get spammed?",
        a: `No. Reminders and offers go only to customers who said yes. One number gets at most one reminder or offer in ${RECOMMENDATION_CONTACT_COOLDOWN_DAYS} days, a customer who has stopped coming gets at most ${WIN_BACK_MAX_TRIES} tries, and there is a daily limit for the salon. Anyone can reply STOP and Accelio stops messaging them.`,
      },
      {
        q: "What does a reminder say?",
        a: `A short, polite line with the customer's name and your salon's name, asking them to reply to book. It comes in ${languages}. In a parlour you can switch on discreet reminders, which never name the service.`,
      },
      {
        q: "Who decides when a message goes out?",
        a: "You do. Each morning Accelio sends you a WhatsApp with how many customers are due and what they are worth; tap Send reminders, or Not today. If you prefer, switch on automations and reminders go on their own, inside the same limits.",
      },
      {
        q: "How many messages do I get?",
        a: `${starter.name} includes ${messages(starter.limits.maxWhatsappMessagesPerMonth)} WhatsApp messages a month and ${growth.name} includes ${messages(growth.limits.maxWhatsappMessagesPerMonth)}. If you need more, you buy a top-up. Accelio also tells you which reminders are worth a message and which customers would come anyway.`,
      },
      {
        q: "Does a chatbot talk to my customers?",
        a: "No. Messages are fixed wordings that WhatsApp has approved and that you can read before anything is sent. When a customer replies, the reply comes to you.",
      },
    ],
  },
  {
    id: "proof",
    title: "Money and proof",
    hi: "पैसा और सबूत",
    items: [
      {
        q: "How do you know a reminder brought the customer back?",
        a: `Some customers would have come anyway. So about ${DEFAULT_HOLDOUT_PERCENT}% of the customers who are due, picked at random, get no reminder. Accelio compares how many of the reminded group came back with how many of the group kept aside did. Only the difference is counted as money the reminders brought.`,
      },
      {
        q: "Isn't keeping customers aside losing money?",
        a: `A little, and it is what makes the number true: without it, every customer who returns would be counted as "recovered", including the ones who were coming anyway. You can change the share (up to ${MAX_HOLDOUT_PERCENT}%) or set it to zero in Settings; with zero, Accelio stops showing a measured number.`,
      },
      {
        q: "Why does every figure say \"estimated\"?",
        a: "Because it is a comparison of two groups, not a receipt. The report shows both groups, how many came back in each and what they spent, so you can check the sum yourself. When a group is too small to tell, Accelio says so instead of showing a number.",
      },
      {
        q: "What if an offer didn't work?",
        a: "The result says so. An offer's result is what it left after the discount and the messages, and Accelio calls it \"Worked\", \"Promising, not proven\" or \"Cost more than it earned\". The next plan learns from it.",
      },
      {
        q: "What is the free \"₹ you're losing\" check?",
        a: "A calculator on this website: enter your customers a day and your average bill, and it estimates what regulars who drift away cost you in a month, with the steps shown. No sign-up. You can also upload a customer list for a closer figure.",
      },
    ],
  },
  {
    id: "price",
    title: "Plans and price",
    hi: "प्लान और कीमत",
    items: [
      {
        q: "Is billing really free?",
        a: "Yes. The Free plan has no time limit, no customer limit and needs no card. It includes the billing counter, customer history, the day-end report and sharing a bill from your own WhatsApp.",
      },
      {
        q: "What do the paid plans add?",
        a: `${starter.name} (${formatPlanPrice(starter)} a month): WhatsApp bills sent from your salon's number, reminders, the owner's morning and evening WhatsApp, the money-back report and GST invoices, with ${messages(starter.limits.maxWhatsappMessagesPerMonth)} messages and ${starter.limits.maxStaff} staff logins. ${growth.name} (${formatPlanPrice(growth)} a month): wallet cashback and stamp cards, slow-day and festival offers, ${messages(growth.limits.maxWhatsappMessagesPerMonth)} messages and ${growth.limits.maxStaff} staff logins.`,
      },
      {
        q: "Can I try reminders before paying?",
        a: `Yes. There is one free month of reminders: ${FREE_MONTH_DAYS} days that start when your first reminder goes out, with up to ${FREE_MONTH_OUTREACH_CAP} reminders and offers. No card, no UPI. Accelio tells you each week how many customers came back.`,
      },
      {
        q: "What happens if I stop paying?",
        a: "You go back to the Free plan. Billing keeps working and nothing is removed: your customers, bills and history stay.",
      },
    ],
  },
  {
    id: "data",
    title: "Data and privacy",
    hi: "डेटा और निजता",
    items: [
      {
        q: "Who can see my customers?",
        a: "Only you and the staff you add, each within their role. Every salon's data is kept apart in the database itself. We do not sell personal data, and we do not use your customer list for our own marketing.",
      },
      {
        q: "Where is the data kept?",
        a: "With our cloud providers, primarily in India (Mumbai region) where they offer it. The Privacy page lists every provider and what each one handles.",
      },
      {
        q: "Can I take my customer list out?",
        a: "Yes, at any time. The customer list downloads as a spreadsheet file in one tap.",
      },
      {
        q: "How is my customers' consent handled?",
        a: "The WhatsApp bill asks each customer whether they want reminders and offers. Their answer, the date and how it was given are saved with the customer, and every send checks it. A customer who replies STOP is never sent a reminder or offer again.",
      },
      {
        q: "Does Accelio use AI on my customers?",
        a: "Accelio's predictions are arithmetic on your own bills, and every number shows what it was worked out from. No chatbot talks to your customers. If you switch it on, AI can help you word an offer; it is never given customers' phone numbers.",
      },
    ],
  },
];

export const ALL_FAQS: Faq[] = FAQ_GROUPS.flatMap((g) => g.items);

export function faqsFor(...ids: string[]): Faq[] {
  return FAQ_GROUPS.filter((g) => ids.includes(g.id)).flatMap((g) => g.items);
}

/** schema.org FAQPage data for search engines. */
export function faqJsonLd(items: Faq[]): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  }).replace(/</g, "\\u003c");
}
