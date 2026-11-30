"use client";

import * as React from "react";
import { BarChart3, Check, FileText, Gift, MessageCircle, Receipt, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

type TabId = "counter" | "whatsapp" | "owner" | "proof" | "loyalty" | "reports";

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; title: string; points: string[] }[] = [
  {
    id: "counter",
    label: "Billing counter",
    icon: Receipt,
    title: "A counter your staff learn in one bill",
    points: [
      "Type 4 digits of the phone number: the customer, their usual services and notes appear.",
      "One tap for what they had last time. Staff per service, discount, cash / UPI / card or split.",
      "UPI QR with the amount filled in. No wrong amounts.",
      "Keeps billing when the internet drops; sends everything when it's back.",
      "Wrong bill? Fix it within 10 minutes, everything is put right.",
    ],
  },
  {
    id: "whatsapp",
    label: "WhatsApp reminders",
    icon: MessageCircle,
    title: "The right message, to the right person, on the right day",
    points: [
      "Every customer gets their bill on WhatsApp, with a Yes / No for reminders and offers.",
      "Accelio learns each customer's own rhythm: haircut every 4 weeks, threading every 18 days.",
      "Reminders in English, हिन्दी, Hinglish or বাংলা, from your salon's number.",
      "Discreet mode for parlours: the message never names the service.",
      "Only people who said Yes are messaged, and STOP always works.",
    ],
  },
  {
    id: "owner",
    label: "Your morning message",
    icon: Sun,
    title: "Run the salon from one WhatsApp chat",
    points: [
      "9 am: who is due today and what they're worth. Tap Send reminders.",
      "8:30 pm: today's sales, cash vs UPI, and who came back after a reminder.",
      "Quiet Tuesday? \"Fill my slow day\" sends an offer to customers who are due anyway.",
      "Alerts when something looks unusual, only to you.",
    ],
  },
  {
    id: "proof",
    label: "Money-back proof",
    icon: BarChart3,
    title: "Proof, not promises",
    points: [
      "Every day a small share of due customers (20%) is not reminded, on purpose.",
      "Accelio compares who came back in each group, so you see what reminders really earned.",
      "Shown as ₹ and customers, clearly marked as an estimate.",
    ],
  },
  {
    id: "loyalty",
    label: "Wallet & stamps",
    icon: Gift,
    title: "Small rewards regulars notice",
    points: [
      "Cashback in the customer's wallet after each visit, with an expiry you choose.",
      "Stamp card: \"6th visit 20% off\", shown on every WhatsApp bill.",
      "A reminder before their cashback expires brings them back.",
    ],
  },
  {
    id: "reports",
    label: "Reports & GST",
    icon: FileText,
    title: "Closing time in one tap",
    points: [
      "Day report: total sales, cash / UPI / card, sales per staff, top services, new vs returning.",
      "GST invoices with numbers that never skip (paid plans), printed or on WhatsApp.",
      "Monthly GST report your CA can open in Excel.",
    ],
  },
];

/** Homepage: what Accelio does, one feature at a time, with a picture of the screen. */
export function FeatureTabs() {
  const [active, setActive] = React.useState<TabId>("counter");
  const tab = TABS.find((t) => t.id === active) ?? TABS[0];

  return (
    <section id="features" className="scroll-mt-20 border-y border-border/70 bg-gradient-to-b from-brand-50/40 to-white py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-700">
            See it
          </span>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Everything a busy counter needs</h2>
          <p className="mt-3 text-lg text-muted-foreground">Tap to see each part.</p>
        </div>

        <div role="tablist" aria-label="Accelio features" className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-auto sm:flex-wrap sm:justify-center sm:overflow-visible">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={t.id === active}
              aria-controls="feature-panel"
              onClick={() => setActive(t.id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                t.id === active ? "border-brand-600 bg-brand-600 text-white shadow-md" : "border-border bg-white text-foreground hover:bg-muted"
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>

        <div id="feature-panel" role="tabpanel" aria-labelledby={`tab-${tab.id}`} className="mt-8 grid items-center gap-10 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <h3 className="text-2xl font-semibold tracking-tight">{tab.title}</h3>
            <ul className="mt-5 space-y-3">
              {tab.points.map((p) => (
                <li key={p} className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-50">
                    <Check className="h-3.5 w-3.5 text-success-600" strokeWidth={3} />
                  </span>
                  <span className="text-muted-foreground">{p}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="order-1 flex justify-center lg:order-2">
            <Screen id={tab.id} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------- Mock screens (examples) -------------------- */

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("w-full max-w-sm rounded-3xl border border-border bg-white p-4 shadow-xl", className)}>{children}</div>;
}

function Bubble({ children, me = false }: { children: React.ReactNode; me?: boolean }) {
  return (
    <div className={cn("max-w-[85%] rounded-xl px-3 py-2 text-[13px] leading-snug shadow-sm", me ? "ml-auto bg-[#d9fdd3]" : "bg-white")}>{children}</div>
  );
}

function ChatButton({ children }: { children: React.ReactNode }) {
  return <div className="mt-1.5 rounded-lg bg-white py-2 text-center text-[13px] font-medium text-[#0b8a75] shadow-sm">{children}</div>;
}

function Chat({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-border shadow-xl">
      <div className="flex items-center gap-2 bg-[#0b6b5d] px-4 py-3 text-white">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">{name[0]}</span>
        <span className="text-sm font-semibold">{name}</span>
      </div>
      <div className="space-y-2 bg-[#efe7de] p-4">{children}</div>
    </div>
  );
}

function Screen({ id }: { id: TabId }) {
  if (id === "counter")
    return (
      <Card>
        <div className="flex items-center justify-between">
          <p className="font-semibold">New bill / नया बिल</p>
          <span className="rounded-full bg-success-50 px-2 py-0.5 text-xs font-semibold text-success-600">7 s</span>
        </div>
        <div className="mt-3 rounded-2xl border border-border p-3">
          <p className="font-semibold">Ananya Das</p>
          <p className="text-xs text-muted-foreground">Last visit 26 days ago · 14 visits</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-success-50 px-2 py-0.5 text-success-600">Wallet ₹50</span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">Stamps 4 of 6</span>
            <span className="rounded-full bg-muted px-2 py-0.5">Prefers Rahul</span>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          {["Haircut ₹250", "Hair spa ₹600"].map((s) => (
            <span key={s} className="rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white">{s}</span>
          ))}
          <span className="rounded-xl border border-border px-3 py-2 text-xs">Threading ₹40</span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-xs">
          {["Cash", "UPI", "Card", "Split"].map((m) => (
            <span key={m} className={cn("rounded-lg border py-2", m === "UPI" ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-border")}>{m}</span>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-success-500 py-3 text-center text-sm font-semibold text-white">Save bill · ₹800</div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">Example</p>
      </Card>
    );
  if (id === "whatsapp")
    return (
      <Chat name="Style Studio">
        <Bubble>
          Hi Ananya, thank you for visiting! Bill: Haircut ₹250, Hair spa ₹600. Total ₹800 (₹50 from wallet). Stamps: 5 of 6.
          Would you like reminders and offers?
          <ChatButton>Yes, send offers</ChatButton>
          <ChatButton>No thanks</ChatButton>
        </Bubble>
        <Bubble me>Yes, send offers</Bubble>
        <p className="py-1 text-center text-[11px] text-slate-500">4 weeks later</p>
        <Bubble>Hi Ananya, it&apos;s been about 4 weeks since your last visit. Shall we keep a slot for you this week? Reply to book.</Bubble>
      </Chat>
    );
  if (id === "owner")
    return (
      <Chat name="Accelio">
        <Bubble>
          Good morning Subrata. <strong>11 customers</strong> are due today, worth about <strong>₹6,400</strong>.
          <ChatButton>Send reminders</ChatButton>
          <ChatButton>Not today</ChatButton>
        </Bubble>
        <Bubble me>Send reminders</Bubble>
        <Bubble>Done: 9 sent. 2 kept aside to measure what reminders bring in.</Bubble>
        <p className="py-1 text-center text-[11px] text-slate-500">8:30 pm</p>
        <Bubble>Today: 23 bills, ₹14,200 (cash ₹6,100 · UPI ₹8,100). 4 came back after a reminder: about ₹2,300.</Bubble>
      </Chat>
    );
  if (id === "proof")
    return (
      <Card>
        <p className="font-semibold">Money back · last 90 days</p>
        <p className="text-xs text-muted-foreground">Example</p>
        {[
          { label: "Reminded", value: 41, tone: "bg-success-500" },
          { label: "Not reminded (kept aside)", value: 22, tone: "bg-slate-300" },
        ].map((r) => (
          <div key={r.label} className="mt-4">
            <div className="flex justify-between text-sm">
              <span>{r.label}</span>
              <span className="font-semibold">{r.value}% came back</span>
            </div>
            <div className="mt-1.5 h-3 rounded-full bg-muted">
              <div className={`h-3 rounded-full ${r.tone}`} style={{ width: `${r.value * 2}%` }} />
            </div>
          </div>
        ))}
        <div className="mt-5 rounded-2xl bg-success-50 p-4">
          <p className="text-sm text-success-600">Brought back by reminders (estimated)</p>
          <p className="text-3xl font-semibold text-success-600">₹14,300</p>
          <p className="text-xs text-muted-foreground">61 customers came back after a reminder</p>
        </div>
      </Card>
    );
  if (id === "loyalty")
    return (
      <Card>
        <p className="font-semibold">Riya Sen</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-success-50 p-3">
            <p className="text-xs text-success-600">Wallet</p>
            <p className="text-2xl font-semibold text-success-600">₹60</p>
            <p className="text-[11px] text-muted-foreground">use by 28 Jan</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-3">
            <p className="text-xs text-amber-700">Stamp card</p>
            <p className="mt-1 text-xl tracking-widest text-amber-600">●●●●●○</p>
            <p className="text-[11px] text-muted-foreground">next visit 20% off</p>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-slate-900 py-2.5 text-center text-sm font-medium text-white">✓ ₹60 used on this bill</div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">Example</p>
      </Card>
    );
  return (
    <Card>
      <p className="font-semibold">Day report · today</p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ["Cash", "₹4,200"],
          ["UPI", "₹5,100"],
          ["Card", "₹500"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-muted/60 p-2">
            <p className="text-[11px] text-muted-foreground">{k}</p>
            <p className="font-semibold">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-1.5 text-sm">
        {[
          ["Rahul", "₹4,850"],
          ["Bapi", "₹3,300"],
          ["Moumita", "₹1,650"],
        ].map(([k, v]) => (
          <p key={k} className="flex justify-between">
            <span className="text-muted-foreground">{k}</span>
            <span className="font-medium">{v}</span>
          </p>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-dashed border-border p-2.5 text-xs">
        <p className="font-semibold">TAX INVOICE · INV/26-27/0128</p>
        <p className="text-muted-foreground">Taxable ₹761.90 · CGST ₹19.05 · SGST ₹19.05 · Total ₹800</p>
      </div>
      <p className="mt-2 text-center text-[11px] text-muted-foreground">Example</p>
    </Card>
  );
}
