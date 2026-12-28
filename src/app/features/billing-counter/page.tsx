import type { Metadata } from "next";
import { BarChart3, BellRing, CreditCard, FileText, Hand, History, QrCode, RotateCcw, Search, ShieldCheck, UserPlus, Users, Wrench, Zap } from "lucide-react";
import { Band, ClaimGrid, CtaBand, FaqList, PageHero, PageLink, PageShell, Step, delay } from "@/components/marketing/blocks";
import { BillTimeline, CompareTable, DayReportMock, OfflineStrip } from "@/components/marketing/visuals";
import { CountUp } from "@/components/marketing/motion/count-up";
import { claim, claimsFor } from "@/lib/marketing/claims";
import { faqsFor } from "@/lib/marketing/faqs";
import { BILL_TARGET_SECONDS } from "@/lib/counter/easy";
import { STAFF_FIX_MINUTES } from "@/lib/counter/fix";

export const metadata: Metadata = {
  title: "Free billing counter for salons: a regular's bill in 8 seconds",
  description:
    "A billing counter made for a salon's front desk: phone-number search, one-tap usual services, UPI QR with the amount, split payment, offline billing, GST invoices and a day-end report. Free, for unlimited customers.",
  alternates: { canonical: "/features/billing-counter" },
  openGraph: { title: "The billing counter | Accelio", description: "Type 4 digits, tap the usual, save. Free for unlimited customers, and it keeps working without internet." },
};

const TARGETS = [
  { to: BILL_TARGET_SECONDS.repeat, unit: "seconds", label: "A regular", hi: "पुराना ग्राहक", text: "4 digits, usual services, save." },
  { to: BILL_TARGET_SECONDS.new, unit: "seconds", label: "A new customer", hi: "नया ग्राहक", text: "Phone number and name (and gender in a parlour or unisex salon)." },
  { to: BILL_TARGET_SECONDS.guest, unit: "seconds", label: "A guest", hi: "बिना नंबर", text: "No number? Bill as Guest." },
];

const CARD = [
  { icon: History, title: "Last visit", text: "When they last came and what they had." },
  { icon: Zap, title: "Usual services, one tap each", text: "And “repeat last bill” for the customer who always has the same." },
  { icon: Users, title: "Preferred staff", text: "The counter remembers who served them." },
  { icon: FileText, title: "Notes", text: "The colour shade, the blade number, the allergy. Whatever you would otherwise forget." },
  { icon: CreditCard, title: "Wallet, stamps and packages", text: "Cashback to use, stamps collected, prepaid sessions left." },
  { icon: Hand, title: "Family on one number", text: "A mother and two children on one phone, each with their own history." },
];

const SAFETY = [
  { icon: ShieldCheck, title: "A double tap never makes two bills", text: "Every bill has its own one-time reference. The database refuses a second bill with the same one, even on a bad network that retries." },
  { icon: Wrench, title: `Fix a wrong bill for ${STAFF_FIX_MINUTES} minutes`, text: "Wrong service, price, customer or payment: staff cancel and bill again, with a reason. The button is on the counter for the last bill saved there." },
  { icon: BarChart3, title: "Fixes and discounts are counted", text: "The owner sees, per staff member, how many bills were fixed, how much discount was given and how many bills had 30% or more off." },
];

export default function BillingCounterPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="The billing counter"
        title="Built for a regular's bill in"
        accent={`${BILL_TARGET_SECONDS.repeat} seconds. Free.`}
        sub="Built for an 8-second bill, and unlike the register it remembers who came, what they had and when they should be back. Free for as many customers as you have."
        hi={claim("bill-regular").hi}
        aside={<BillTimeline />}
        points={["Unlimited customers", "No card to start", "Any Android phone or tablet"]}
        secondary={{ href: "/how-it-works", label: "How Accelio works" }}
      />

      <Band eyebrow="The targets" title="Built against a stopwatch" sub="These are the times the counter is designed and checked against. Your Day report shows how long your own staff really take.">
        <div className="grid gap-4 sm:grid-cols-3">
          {TARGETS.map((t, i) => (
            <div key={t.label} className="mv-up rounded-2xl border border-border bg-white p-6 text-center shadow-card" style={delay(i)}>
              <p className="text-5xl font-semibold tracking-tight text-brand-700">
                <CountUp to={t.to} />
              </p>
              <p className="text-sm font-medium text-muted-foreground">{t.unit}</p>
              <p className="mt-3 text-lg font-semibold">
                {t.label}{" "}
                <span className="text-sm font-normal text-muted-foreground" lang="hi">
                  · {t.hi}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{t.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="tint" eyebrow="What staff see" title="Type four digits, tap the name, the card opens" sub="Search starts at 4 digits of the number, or two letters of the name. The customer list is kept on the phone, so there is no waiting for the network.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CARD.map((c, i) => (
            <div key={c.title} className="mv-up flex gap-3 rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i, 70)}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <c.icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-semibold">{c.title}</span>
                <span className="block text-sm text-muted-foreground">{c.text}</span>
              </span>
            </div>
          ))}
        </div>
      </Band>

      <section className="container">
        <Step
          n={1}
          title="Find the customer"
          hi="फ़ोन के 4 अंक या नाम।"
          visual={
            <div className="mx-auto max-w-sm rounded-3xl border border-border bg-white p-5 shadow-xl">
              <div className="flex items-center gap-2 rounded-xl border-2 border-brand-500 px-3 py-3 text-lg font-semibold tracking-widest">
                <Search className="h-5 w-5 text-brand-600" /> 4471
              </div>
              <ul className="mt-3 space-y-2">
                {[
                  ["Rohit Das", "98300 44712 · 27 days ago · Haircut + Beard trim"],
                  ["Ananya Sen", "98744 71203 · 41 days ago · Hair spa"],
                ].map(([name, sub], i) => (
                  <li key={name} className={`mv-up rounded-xl border p-3 ${i === 0 ? "border-brand-300 bg-brand-50/60" : "border-border"}`} style={delay(i + 1, 200)}>
                    <p className="font-semibold">{name}</p>
                    <p className="text-sm text-muted-foreground">{sub}</p>
                  </li>
                ))}
              </ul>
              <p className="mv-up mt-3 flex items-center gap-2 rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground" style={delay(3, 200)}>
                <UserPlus className="h-4 w-4" /> New customer: type the name, done
              </p>
            </div>
          }
          facts={["Any 4 digits of the number in a row, or the start of the name.", "A new customer needs a number and a name (and gender in a parlour or unisex salon).", "No number? Bill as Guest."]}
        >
          <p>Customers say a few digits of their number; staff type them. Matching names appear as the fourth digit goes in; tap one and the card opens.</p>
        </Step>

        <Step
          n={2}
          flip
          title="Take the money any way they pay"
          hi="कैश, UPI, कार्ड, या तीनों।"
          visual={
            <div className="mx-auto max-w-sm rounded-3xl border border-border bg-white p-5 shadow-xl">
              <p className="text-sm text-muted-foreground">Total · कुल</p>
              <p className="text-4xl font-semibold tracking-tight">₹1,300</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm font-semibold">
                {[
                  ["Cash", "₹500", "bg-emerald-50 text-emerald-700"],
                  ["UPI", "₹800", "bg-brand-50 text-brand-700"],
                  ["Card", "₹0", "bg-muted text-muted-foreground"],
                ].map(([label, amount, tone], i) => (
                  <div key={label} className={`mv-pop rounded-xl p-3 ${tone}`} style={delay(i + 1, 160)}>
                    <p className="text-xs font-medium">{label}</p>
                    <p>{amount}</p>
                  </div>
                ))}
              </div>
              <div className="mv-up mt-4 flex items-center gap-3 rounded-2xl border border-border p-3" style={delay(4, 160)}>
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <QrCode className="h-9 w-9" />
                </span>
                <p className="text-sm">
                  <span className="block font-semibold">Scan to pay ₹800</span>
                  <span className="text-muted-foreground">The QR carries the amount. Nobody types it.</span>
                </p>
              </div>
            </div>
          }
          facts={["Cash, UPI and card on one bill, each part counted in the day report.", "UPI QR with the exact amount (add your UPI ID in Settings).", "Discount, staff per service, wallet and stamps on the same screen."]}
        >
          <p>Part cash and part UPI is normal at a salon counter. Accelio splits one bill across them and the evening cash count still matches.</p>
        </Step>

        <Step
          n={3}
          title="Keep billing when the internet stops"
          hi={claim("offline").hi}
          visual={<OfflineStrip />}
          facts={["If the internet drops, keep billing.", "Bills wait on the phone and go up when the counter is next open with internet.", "Each keeps its real time, so the day report stays right."]}
        >
          <p>The network drops in every market at some point in the day. The counter does not stop: bills are kept on the phone and sent when the connection returns.</p>
        </Step>

        <Step n={4} flip title="Close the day in one screen" hi="दिन का हिसाब एक स्क्रीन पर।" visual={<DayReportMock />} facts={["Total sales, and cash against UPI against card.", "Sales per staff member and top services.", "New customers against returning ones, and your bill times."]}>
          <p>At closing, the day report replaces the adding-up: what came in, how it was paid, who billed it. The owner gets the day&apos;s visits and sales on WhatsApp in the evening.</p>
        </Step>
      </section>

      <Band tone="amber" eyebrow="Mistakes and trust" title="Made for a real counter, where people make mistakes">
        <div className="grid gap-4 md:grid-cols-3">
          {SAFETY.map((s, i) => (
            <div key={s.title} className="mv-up rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i)}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <s.icon className="h-5 w-5" />
              </span>
              <p className="mt-4 text-lg font-semibold leading-snug">{s.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="Register or Accelio" title="The same line, written once" sub="What a paper register line gives you, and what the same few seconds give you in Accelio.">
        <CompareTable
          columns={["Paper register", "Accelio counter"]}
          rows={[
            { label: "Record the bill", cells: [true, true] },
            { label: "Find a customer's last visit", cells: ["Turn pages", "4 digits"] },
            { label: "Know who is due back this week", cells: [false, true] },
            { label: "Day's cash, UPI and card totals", cells: ["Add up by hand", "Already added"] },
            { label: "Keeps billing when the internet drops", cells: [true, true] },
            { label: "Bill on the customer's WhatsApp", cells: [false, "Free: share it yourself. Paid: sent for you"] },
            { label: "Reminder when they are due", cells: [false, "Paid plans"] },
            { label: "Cost", cells: ["A register and a pen", "₹0"] },
          ]}
        />
      </Band>

      <Band tone="tint" eyebrow="For salons that need it" title="GST invoices, without a second software" sub="On the paid plans and in the free month.">
        <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-2">
          {[
            ["Set up once", "GSTIN (checked for mistakes), legal name, address, rate, and whether your prices include GST."],
            ["An invoice with every bill", "Numbered without gaps for each financial year. Composition-scheme salons get a bill of supply."],
            ["Business customers", "Add their GSTIN: CGST and SGST in your state, IGST for another state."],
            ["For your CA", "A monthly GST report and a file to download. Invoices are locked; a wrong one is cancelled with a credit note."],
          ].map(([title, text], i) => (
            <div key={title} className="mv-up rounded-2xl border border-border bg-white p-5 shadow-card" style={delay(i)}>
              <p className="font-semibold">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow="In short" title="What we say about the counter, and why we can">
        <ClaimGrid claims={claimsFor("counter")} />
      </Band>

      <Band tone="tint" eyebrow="What the bill starts" title="The counter is step one">
        <div className="grid gap-4 sm:grid-cols-3">
          <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="Then: reminders" text="Every bill teaches Accelio when that customer is due back." index={0} />
          <PageLink href="/features/proof-of-money" icon={BarChart3} title="Then: proof" text="See what the reminders brought, measured against customers kept aside." index={1} />
          <PageLink href="/how-it-works" icon={RotateCcw} title="The whole loop" text="Bill, learn, remind, return, proof: each step explained." index={2} />
        </div>
      </Band>

      <Band eyebrow="Questions" title="About the counter" narrow>
        <FaqList items={faqsFor("counter")} />
      </Band>

      <CtaBand title="Bill your next customer on Accelio." sub="Free counter, unlimited customers. It takes a few minutes to set up." />
    </PageShell>
  );
}
