import type { Metadata } from "next";
import {
  BarChart3,
  BellRing,
  Brain,
  CalendarClock,
  CreditCard,
  FileText,
  Gift,
  HeartHandshake,
  IndianRupee,
  Languages,
  LineChart,
  MessageCircle,
  Package,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Upload,
  Users,
  WifiOff,
} from "lucide-react";
import { Band, ClaimGrid, ClaimMarquee, CtaBand, LoopDiagram, PageHero, PageLink, PageShell, delay } from "@/components/marketing/blocks";
import { CLAIMS, claim } from "@/lib/marketing/claims";
import { PLANS, formatPlanPrice } from "@/lib/billing/plans";

export const metadata: Metadata = {
  title: "Features: billing counter, WhatsApp reminders, proof of money",
  description:
    "Everything Accelio does for a salon or beauty parlour: a free billing counter, WhatsApp reminders on each customer's own rhythm, smart offers, owner updates on WhatsApp, GST invoices and a report that proves the money.",
  alternates: { canonical: "/features" },
  openGraph: { title: "Everything Accelio does | Accelio", description: "The billing counter, bringing customers back, money and insights, and setup. Each feature in one line." },
};

/** Free: works on the free counter. Paid: needs Starter or Growth (Accelio sends WhatsApp for you, GST invoices, staff logins). Growth: listed under Growth on the pricing page. */
type Feature = { icon: React.ComponentType<{ className?: string }>; title: string; text: string; plan: "Free" | "Paid" | "Growth" };

const GROUPS: { id: string; title: string; hi: string; intro: string; href?: string; features: Feature[] }[] = [
  {
    id: "counter",
    title: "The counter",
    hi: "काउंटर",
    intro: "What your staff use all day. Free, for as many customers as you have.",
    href: "/features/billing-counter",
    features: [
      { icon: Receipt, title: "Phone-number billing", text: "Type 4 digits, tap the usual services, save. New customer: number and name.", plan: "Free" },
      { icon: WifiOff, title: "Works without internet", text: "Bills are kept on the phone and sent when the internet is back.", plan: "Free" },
      { icon: QrCode, title: "UPI QR with the amount", text: "The customer scans and pays the exact bill. No typing the amount.", plan: "Free" },
      { icon: CreditCard, title: "Split payment", text: "Part cash, part UPI, part card, each counted in the day report.", plan: "Free" },
      { icon: BarChart3, title: "Day-end report", text: "Sales, cash against UPI against card, per staff, top services, new against returning.", plan: "Free" },
      { icon: Users, title: "Customer card", text: "Last visit, usual services, preferred staff, notes such as the colour shade.", plan: "Free" },
      { icon: HeartHandshake, title: "Family on one number", text: "Several people on one phone, each with their own history and reminders.", plan: "Free" },
      { icon: FileText, title: "GST invoices", text: "Numbered invoices, print or WhatsApp, and a monthly file for your CA.", plan: "Paid" },
    ],
  },
  {
    id: "comeback",
    title: "Bring them back",
    hi: "ग्राहक वापस लाएँ",
    intro: "What happens after the bill, on WhatsApp, without anyone remembering to do it.",
    href: "/features/whatsapp-reminders",
    features: [
      { icon: MessageCircle, title: "WhatsApp bill", text: "The bill goes to the customer's WhatsApp and asks if they want reminders.", plan: "Paid" },
      { icon: BellRing, title: "Reminders on their own rhythm", text: "Each customer is reminded when they are due by their own gap.", plan: "Paid" },
      { icon: Languages, title: "Four languages", text: "English, Hindi, Hinglish and Bengali, and discreet wording for parlours.", plan: "Paid" },
      { icon: Star, title: "Feedback and Google reviews", text: "A rating request after a visit (switch it on in Settings); happy customers get your Google review link, low ratings are flagged to you.", plan: "Paid" },
      { icon: Sparkles, title: "Smart offers", text: "Which offer, to whom, at the smallest discount that works, with results after the discount.", plan: "Paid" },
      { icon: CalendarClock, title: "Fill my slow day", text: "Pick a quiet day and send an offer to customers who are due.", plan: "Paid" },
      { icon: Gift, title: "Wallet cashback and stamp cards", text: "Set the ₹ per visit or the free Nth visit; progress shows on the WhatsApp bill.", plan: "Free" },
      { icon: Package, title: "Packages and memberships", text: "Sell prepaid sessions and use one at the counter; the balance shows on the customer card.", plan: "Free" },
    ],
  },
  {
    id: "money",
    title: "Money and insights",
    hi: "पैसा और समझ",
    intro: "For the owner only. What the salon earned, what it is losing, and what to do this week.",
    href: "/features/proof-of-money",
    features: [
      { icon: IndianRupee, title: "Money-back report", text: "Reminded against kept aside: the ₹ reminders really brought, labelled estimated.", plan: "Paid" },
      { icon: MessageCircle, title: "Owner updates on WhatsApp", text: "Morning: how many are due. Evening: the day's visits and sales. On the 1st: the month.", plan: "Paid" },
      { icon: Brain, title: "Accelio Intelligence", text: "Who is due, who is slipping, where customers are lost, next week's forecast.", plan: "Free" },
      { icon: Target, title: "Monthly target", text: "Set a target and see the pace on the home screen and in Insights.", plan: "Free" },
      { icon: LineChart, title: "Why sales moved", text: "Returning visits, new customers, or average bill: the exact split.", plan: "Free" },
      { icon: ShieldCheck, title: "Money leaks per staff", text: "Discounts and fixed bills counted per staff member, so an unusual number stands out. Owner only.", plan: "Free" },
    ],
  },
  {
    id: "setup",
    title: "Setup",
    hi: "सेटअप",
    intro: "Getting going, and keeping control as the team grows.",
    features: [
      { icon: Upload, title: "Bring your register", text: "Upload an Excel or CSV file and see who is overdue on day one.", plan: "Free" },
      { icon: Receipt, title: "Ready price lists", text: "Men's salon, unisex or parlour: services, prices and return days filled in, yours to edit.", plan: "Free" },
      { icon: Users, title: "Staff logins with roles", text: `Owner, manager, counter staff: each sees only their part. ${PLANS.starter.limits.maxStaff} logins on ${PLANS.starter.name}, ${PLANS.growth.limits.maxStaff} on ${PLANS.growth.name}.`, plan: "Paid" },
      { icon: Languages, title: "Help in your language", text: "How-to videos with English, Hindi and Bengali captions, a practice bill, a printable counter card.", plan: "Free" },
    ],
  },
];

const PLAN_TONE: Record<Feature["plan"], string> = { Free: "bg-success-50 text-success-600", Paid: "bg-brand-50 text-brand-700", Growth: "bg-amber-50 text-amber-800" };

export default function FeaturesPage() {
  const total = GROUPS.reduce((a, g) => a + g.features.length, 0);
  return (
    <PageShell>
      <PageHero
        eyebrow="Features"
        title="Everything Accelio does,"
        accent="one line each."
        sub={`${total} features in four groups, the way the app's own menu is laid out: the counter, bringing customers back, money and insights, and setup. "Free" works on the free counter; "Paid" needs ${PLANS.starter.name} or ${PLANS.growth.name}: WhatsApp sent by Accelio, GST invoices, staff logins.`}
        hi="काउंटर, ग्राहक वापसी, पैसा और समझ, सेटअप।"
        points={[`Free: the whole counter`, `${PLANS.starter.name}: ${formatPlanPrice(PLANS.starter)} a month`, `${PLANS.growth.name}: ${formatPlanPrice(PLANS.growth)} a month`]}
        secondary={{ href: "/pricing", label: "See plans" }}
      />
      <ClaimMarquee claims={CLAIMS} />

      <Band eyebrow="The idea" title="Every feature serves one loop" sub="Accelio is built around billing faster, bringing customers back and seeing the money.">
        <LoopDiagram />
      </Band>

      {GROUPS.map((g, gi) => (
        <Band key={g.id} id={g.id} tone={gi % 2 === 0 ? "tint" : "white"} eyebrow={`${g.features.length} features`} title={<>{g.title} <span className="text-xl font-normal text-muted-foreground" lang="hi">· {g.hi}</span></>} sub={g.intro}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {g.features.map((f, i) => (
              <div key={f.title} className="mv-up flex h-full flex-col rounded-2xl border border-border bg-white p-4 shadow-card" style={delay(i % 8, 70)}>
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <f.icon className="h-5 w-5" />
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${PLAN_TONE[f.plan]}`}>{f.plan}</span>
                </div>
                <p className="mt-3 font-semibold leading-snug">{f.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
          {g.href && (
            <p className="mv-up mt-6 text-center" style={delay(4)}>
              <a href={g.href} className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-700 hover:underline">
                How {g.title.toLowerCase()} works, in detail →
              </a>
            </p>
          )}
        </Band>
      ))}

      <Band eyebrow="In detail" title="Three pages worth reading">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PageLink href="/features/billing-counter" icon={Receipt} title="The billing counter" text="The 8-second bill and everything that keeps it running." index={0} />
          <PageLink href="/features/whatsapp-reminders" icon={BellRing} title="WhatsApp reminders" text="Who gets a message, when, and the limits." index={1} />
          <PageLink href="/features/proof-of-money" icon={BarChart3} title="Proof of money" text="Measured against customers kept aside." index={2} />
          <PageLink href="/intelligence" icon={Brain} title="Accelio's mind" text="Live examples of what it works out." index={3} />
        </div>
      </Band>

      <Band tone="dark" eyebrow="What we can stand behind" title="Six lines, each with its reason">
        <ClaimGrid dark claims={[claim("bill-regular"), claim("offline"), claim("no-spam"), claim("holdback"), claim("checks-itself"), claim("tested")]} />
      </Band>

      <CtaBand />
    </PageShell>
  );
}
