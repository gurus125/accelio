"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Minus, Plus, Search, Trash2, UserPlus, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { cn, formatINR, formatPhone } from "@/lib/utils";
import { computeBill, PAYMENT_MODE_LABELS, PAYMENT_MODES, type PaymentMode } from "@/lib/counter/bill";
import { parseCounterQuery } from "@/lib/counter/search";
import { requiresGender, type SalonType } from "@/lib/counter/presets";
import {
  counterCustomerCard,
  counterSearch,
  createCounterCustomer,
  saveBill,
  type CounterBillLine,
} from "@/lib/counter/actions";
import type { CounterCustomerCard, CounterSearchResult } from "@/lib/counter/queries";
import type { BillRow, ServiceRow, StaffMemberRow } from "@/types/database";

interface BillingCounterProps {
  services: ServiceRow[];
  staff: StaffMemberRow[];
  salonType: SalonType | null;
}

type Line = CounterBillLine & { key: string };
type Mode = "search" | "new" | "customer" | "guest";

const STORAGE_KEY = "accelio.counter.prefs";

function loadPrefs(): { paymentMode?: PaymentMode; staffId?: string } {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}
function savePrefs(prefs: { paymentMode?: PaymentMode; staffId?: string }) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadPrefs(), ...prefs }));
  } catch {
    // storage unavailable (private mode) — preferences just aren't remembered
  }
}

function daysAgoLabel(iso: string | null): string {
  if (!iso) return "No visits yet / पहली बार";
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

/**
 * Milestone 3 — the billing counter. Built for a cheap Android phone at a
 * busy counter: one column, big tap targets, nothing that needs a scroll
 * to find for a repeat customer (target ~10 seconds), and a new customer
 * needs only a name (+ gender at parlours/unisex) on top of the number
 * already typed (target ~20 seconds).
 */
export function BillingCounter({ services, staff, salonType }: BillingCounterProps) {
  const [mode, setMode] = React.useState<Mode>("search");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<CounterSearchResult[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [card, setCard] = React.useState<CounterCustomerCard | null>(null);
  const [lines, setLines] = React.useState<Line[]>([]);
  const [discountType, setDiscountType] = React.useState<"amount" | "percent">("amount");
  const [discountValue, setDiscountValue] = React.useState("");
  const [paymentMode, setPaymentMode] = React.useState<PaymentMode | null>(null);
  const [defaultStaffId, setDefaultStaffId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState<{ bill: BillRow; customerName: string | null } | null>(null);
  const [newName, setNewName] = React.useState("");
  const [newGender, setNewGender] = React.useState<"female" | "male" | "other" | null>(null);
  const [newConsent, setNewConsent] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const searchSeq = React.useRef(0);

  React.useEffect(() => {
    const prefs = loadPrefs();
    if (prefs.paymentMode) setPaymentMode(prefs.paymentMode);
    if (prefs.staffId && staff.some((s) => s.id === prefs.staffId)) setDefaultStaffId(prefs.staffId);
  }, [staff]);

  // Debounced search: phone after 4 digits, name after 2 letters.
  React.useEffect(() => {
    if (mode !== "search") return;
    const parsed = parseCounterQuery(query);
    if (!parsed) {
      setResults([]);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const t = setTimeout(async () => {
      const r = await counterSearch(query);
      if (seq !== searchSeq.current) return;
      setSearching(false);
      if (r.error !== undefined) setError(r.error);
      else setResults(r.results);
    }, 200);
    return () => clearTimeout(t);
  }, [query, mode]);

  const parsedQuery = parseCounterQuery(query);
  const typedPhone = parsedQuery?.kind === "phone" && parsedQuery.digits.length === 10 ? parsedQuery.digits : null;
  const needsGender = requiresGender(salonType);

  const staffForNewLine = (): string | null => card?.preferredStaff?.id ?? defaultStaffId ?? (staff.length === 1 ? staff[0].id : null);

  const addLine = (svc: { id: string | null; name: string; price: number }) => {
    setLines((prev) => [
      ...prev,
      { key: `${Date.now()}-${Math.random()}`, serviceId: svc.id, name: svc.name, unitPrice: svc.price, quantity: 1, staffId: staffForNewLine() },
    ]);
  };
  const updateLine = (key: string, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const discountNumber = Number(discountValue || 0);
  const totals = computeBill(
    lines.map((l) => ({ unitPrice: Number(l.unitPrice) || 0, quantity: l.quantity })),
    discountNumber > 0 ? { type: discountType, value: discountNumber } : null
  );

  const pickCustomer = async (customerId: string) => {
    setError(null);
    const r = await counterCustomerCard(customerId);
    if (r.error !== undefined) {
      setError(r.error);
      return;
    }
    setCard(r.card);
    setMode("customer");
    setResults([]);
  };

  const createNew = async () => {
    setError(null);
    const r = await createCounterCustomer({ name: newName, phone: typedPhone ?? query, gender: newGender, whatsappConsent: newConsent });
    if (r.error !== undefined) {
      setError(r.error);
      return;
    }
    await pickCustomer(r.customerId);
  };

  const reset = () => {
    setMode("search");
    setQuery("");
    setResults([]);
    setCard(null);
    setLines([]);
    setDiscountValue("");
    setNewName("");
    setNewGender(null);
    setNewConsent(false);
    setSaved(null);
    setError(null);
    setTimeout(() => searchRef.current?.focus(), 0);
  };

  const submit = async () => {
    if (!paymentMode) {
      setError("Choose how they paid: Cash, UPI or Card.");
      return;
    }
    setSaving(true);
    setError(null);
    const r = await saveBill({
      customerId: mode === "customer" ? card?.customer.id ?? null : null,
      lines: lines.map((l) => ({ serviceId: l.serviceId, name: l.name, unitPrice: Number(l.unitPrice) || 0, quantity: l.quantity, staffId: l.staffId, note: l.note })),
      discount: discountNumber > 0 ? { type: discountType, value: discountNumber } : null,
      paymentMode,
    });
    setSaving(false);
    if (r.error !== undefined) {
      setError(r.error);
      return;
    }
    savePrefs({ paymentMode });
    setSaved({ bill: r.bill, customerName: mode === "customer" ? card?.customer.name ?? null : null });
  };

  if (saved) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-4 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-success-600" />
        <h2 className="text-xl font-semibold">Bill #{saved.bill.bill_number} saved</h2>
        <p className="text-muted-foreground">
          {saved.customerName ?? "Guest"} · {formatINR(Number(saved.bill.total))} · {PAYMENT_MODE_LABELS[saved.bill.payment_mode]}
        </p>
        <Button size="lg" className="h-14 w-full text-base" onClick={reset} autoFocus>
          New bill / नया बिल
        </Button>
      </div>
    );
  }

  const billing = mode === "customer" || mode === "guest";

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4 pb-56 md:pb-40">
      <InlineError message={error} />

      {/* 1. Who is it? */}
      {mode === "search" && (
        <section className="space-y-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Phone or name / फ़ोन या नाम"
              aria-label="Search customer by phone or name"
              className="h-14 pl-10 text-lg"
              autoComplete="off"
            />
          </label>
          {searching && <p className="text-sm text-muted-foreground">Searching…</p>}
          <ul className="space-y-2">
            {results.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => pickCustomer(c.id)}
                  className="flex min-h-14 w-full items-center justify-between rounded-xl border border-border bg-white px-4 text-left active:bg-muted"
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="text-sm text-muted-foreground">{formatPhone(c.phone)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-14" onClick={() => setMode("new")}>
              <UserPlus className="h-5 w-5" />
              New customer
            </Button>
            <Button variant="ghost" className="h-14 border border-border" onClick={() => setMode("guest")}>
              <UserX className="h-5 w-5" />
              Guest bill
            </Button>
          </div>
        </section>
      )}

      {mode === "new" && (
        <section className="space-y-3 rounded-2xl border border-border bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">New customer / नया ग्राहक</h2>
            <button aria-label="Back" className="flex h-11 w-11 items-center justify-center" onClick={() => setMode("search")}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            inputMode="tel"
            placeholder="Mobile number / मोबाइल नंबर"
            aria-label="Mobile number"
            className="h-12 text-base"
          />
          <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name / नाम" aria-label="Name" className="h-12 text-base" />
          {needsGender && (
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Gender">
              {(["female", "male", "other"] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setNewGender(g)}
                  className={cn("h-12 rounded-xl border text-sm font-medium", newGender === g ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white")}
                >
                  {g === "female" ? "Female / महिला" : g === "male" ? "Male / पुरुष" : "Other"}
                </button>
              ))}
            </div>
          )}
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={newConsent} onChange={(e) => setNewConsent(e.target.checked)} />
            <span>Agreed to WhatsApp reminders &amp; offers / WhatsApp पर मैसेज के लिए हाँ</span>
          </label>
          <Button className="h-12 w-full" onClick={createNew} disabled={!newName.trim() || (needsGender && !newGender)}>
            Continue to bill
          </Button>
        </section>
      )}

      {/* Customer card */}
      {mode === "customer" && card && (
        <section className="space-y-3 rounded-2xl border border-border bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{card.customer.name}</h2>
              <p className="text-sm text-muted-foreground">{formatPhone(card.customer.phone)}</p>
            </div>
            <button className="min-h-11 px-2 text-sm text-brand-600" onClick={() => { setMode("search"); setCard(null); }}>
              Change
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Last visit</dt>
              <dd className="font-medium">{daysAgoLabel(card.lastVisitAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Visits</dt>
              <dd className="font-medium">{card.visitCount}</dd>
            </div>
            {card.preferredStaff && (
              <div>
                <dt className="text-xs text-muted-foreground">Usually with</dt>
                <dd className="font-medium">{card.preferredStaff.name}</dd>
              </div>
            )}
          </dl>
          {card.customer.notes && <p className="rounded-lg bg-muted/60 p-2 text-sm">📝 {card.customer.notes}</p>}
          {card.usualServices.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {card.usualServices.map((u) => {
                const svc = services.find((s) => s.id === u.serviceId) ?? services.find((s) => s.name.toLowerCase() === u.name.toLowerCase());
                const price = svc ? Number(svc.price) : u.price;
                return (
                  <button
                    key={u.name}
                    onClick={() => addLine({ id: svc?.id ?? u.serviceId, name: svc?.name ?? u.name, price })}
                    className="min-h-12 rounded-full bg-brand-500 px-4 text-sm font-medium text-white active:bg-brand-600"
                  >
                    + {svc?.name ?? u.name} {price > 0 ? formatINR(price) : ""}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {mode === "guest" && (
        <div className="flex items-center justify-between rounded-2xl border border-dashed border-border p-3 text-sm">
          <span>Guest bill — no customer saved</span>
          <button className="min-h-11 px-2 text-brand-600" onClick={() => setMode("search")}>
            Change
          </button>
        </div>
      )}

      {/* 2. What did they have? */}
      {billing && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">Services / सर्विस</h3>
          {services.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No price list yet. <Link className="text-brand-600 underline" href="/settings#services">Add services in Settings</Link>.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {services.map((s) => (
                <button
                  key={s.id}
                  onClick={() => addLine({ id: s.id, name: s.name, price: Number(s.price) })}
                  className="min-h-14 rounded-xl border border-border bg-white px-3 py-2 text-left text-sm active:bg-muted"
                >
                  <span className="block font-medium leading-tight">{s.name}</span>
                  <span className="text-xs text-muted-foreground">{formatINR(Number(s.price))}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. The bill */}
      {billing && lines.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-white p-3">
          {lines.map((l) => (
            <div key={l.key} className="space-y-2 border-b border-border pb-2 last:border-0 last:pb-0">
              <div className="flex items-center gap-2">
                <span className="flex-1 font-medium">{l.name}</span>
                <Input
                  aria-label={`Price for ${l.name}`}
                  inputMode="decimal"
                  className="h-11 w-24 text-right"
                  value={String(l.unitPrice)}
                  onChange={(e) => updateLine(l.key, { unitPrice: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })}
                />
                <button aria-label={`Remove ${l.name}`} className="flex h-11 w-11 items-center justify-center text-danger-600" onClick={() => removeLine(l.key)}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-lg border border-border">
                  <button aria-label="Less" className="flex h-11 w-11 items-center justify-center" onClick={() => updateLine(l.key, { quantity: Math.max(1, l.quantity - 1) })}>
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-6 text-center text-sm">{l.quantity}</span>
                  <button aria-label="More" className="flex h-11 w-11 items-center justify-center" onClick={() => updateLine(l.key, { quantity: Math.min(50, l.quantity + 1) })}>
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {staff.length > 0 && (
                  <select
                    aria-label={`Staff for ${l.name}`}
                    value={l.staffId ?? ""}
                    onChange={(e) => {
                      const staffId = e.target.value || null;
                      updateLine(l.key, { staffId });
                      if (staffId) {
                        setDefaultStaffId(staffId);
                        savePrefs({ staffId });
                      }
                    }}
                    className="h-11 flex-1 rounded-lg border border-border bg-white px-2 text-sm"
                  >
                    <option value="">Staff / स्टाफ…</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))}

          <div className="flex items-center gap-2 pt-1">
            <span className="text-sm text-muted-foreground">Discount</span>
            <div className="flex rounded-lg border border-border" role="group" aria-label="Discount type">
              {(["amount", "percent"] as const).map((t) => (
                <button key={t} onClick={() => setDiscountType(t)} className={cn("h-11 w-11 text-sm", discountType === t && "bg-muted font-semibold")}>
                  {t === "amount" ? "₹" : "%"}
                </button>
              ))}
            </div>
            <Input inputMode="decimal" aria-label="Discount" className="h-11 w-24" value={discountValue} onChange={(e) => setDiscountValue(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
            {totals.discount > 0 && <span className="text-sm text-muted-foreground">−{formatINR(totals.discount)}</span>}
          </div>
        </section>
      )}

      {/* 4. Paid how? + total (sticky) */}
      {billing && lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-white p-3 shadow-lg md:bottom-0 md:left-60">
          <div className="mx-auto max-w-lg space-y-2">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Payment mode">
              {PAYMENT_MODES.map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMode(m)}
                  className={cn("h-12 rounded-xl border text-sm font-medium", paymentMode === m ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white")}
                >
                  {PAYMENT_MODE_LABELS[m]}
                </button>
              ))}
            </div>
            <Button className="h-14 w-full text-lg" onClick={submit} disabled={saving}>
              {saving ? "Saving…" : `Save bill · ${formatINR(totals.total)}`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
