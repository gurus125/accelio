"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Minus, Plus, QrCode, RotateCcw, Search, Sparkles, Trash2, UserPlus, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError } from "@/components/inline-error";
import { cn, formatINR, formatPhone } from "@/lib/utils";
import { computeBill, PAYMENT_MODE_LABELS, PAYMENT_MODES, type BillPaymentMode, type PaymentMode } from "@/lib/counter/bill";
import { fillSplit, splitProblem, SPLIT_PARTS, type SplitAmounts } from "@/lib/counter/payment";
import { searchLocalCustomers } from "@/lib/counter/local-search";
import { useLocalCustomers } from "./use-local-customers";
import { useBillQueue } from "./use-bill-queue";
import { isNetworkFailure, offlineCard, OFFLINE_NEW_CUSTOMER_PREFIX, type QueuedNewCustomer } from "@/lib/counter/offline-queue";
import { normalizeIndianMobile } from "@/lib/phone";
import { FIX_REASON_TEXT, FIX_REASONS, fixMinutesLeft, type FixReason } from "@/lib/counter/fix";
import { CloudOff, RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import { parseCounterQuery } from "@/lib/counter/search";
import { requiresGender, type SalonType } from "@/lib/counter/presets";
import { FamilyRow } from "@/components/counter/family-row";
import {
  counterCustomerCard,
  counterExpectedToday,
  counterSearch,
  finishBill,
  fixBill,
  createCounterCustomer,
  saveBill,
  saveCustomerNotes,
  sendBillOnWhatsApp,
  recordCounterTiming,
  type CounterBillLine,
} from "@/lib/counter/actions";
import { rewardDiscountAmount, rewardLabel, stampStatus, type StampSettings } from "@/lib/counter/loyalty";
import type { WhatsAppBillResult } from "@/lib/counter/whatsapp-bill";
import { billShareText, whatsappShareLink } from "@/lib/counter/share";
import { suggestAtCounter } from "@/lib/intelligence/counter";
import type { ExpectedCustomer } from "@/lib/intelligence/expected";
import { repeatLastVisitLines } from "@/lib/counter/quick";
import { PRACTICE_CUSTOMER_ID, practiceBill, practiceCard, practiceSearchResults } from "@/lib/counter/practice";
import { T, useLocalFirst, useScreenLanguage, useT } from "@/components/i18n/screen-language";
import { billSeconds, friendlyError, serviceIcon, type BillKind } from "@/lib/counter/easy";
import { ServiceIconView } from "./service-icon";
import { MicButton } from "./mic-button";
import { isMuted, savedFeedback, setMuted } from "./feedback";
import type { CounterCustomerCard, CounterSearchResult } from "@/lib/counter/queries";
import type { BillRow, ServiceRow, StaffMemberRow } from "@/types/database";

const UpiQrSheet = dynamic(() => import("./upi-qr").then((m) => m.UpiQrSheet), { ssr: false });

/** A fresh id for each bill, so the same bill sent twice is saved once. */
function newClientRef(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    // older browsers: fall through
  }
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${"89ab"[Math.floor(Math.random() * 4)]}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

interface BillingCounterProps {
  services: ServiceRow[];
  staff: StaffMemberRow[];
  salonType: SalonType | null;
  /** For the "Share bill on WhatsApp" text. */
  businessName?: string;
  /** Milestone 4 — stamp card settings (target 0 = off). */
  stampSettings: StampSettings;
  sendWhatsAppBills: boolean;
  /** Regulars likely to come in today (Accelio Intelligence). */
  expected?: ExpectedCustomer[];
  /** Practice bill: a sample customer, nothing is saved. */
  practice?: boolean;
  /** GST invoices are on: "tax" (regular, can add a business customer's GSTIN), "supply" (composition), or off. */
  gst?: "tax" | "supply" | null;
  /** For the customer list kept on this phone (instant search). */
  businessId?: string | null;
  /** The salon's UPI id: shows a QR code with the amount filled in. */
  upiId?: string | null;
  /** 0042: packages the salon sells. */
  packages?: { id: string; name: string; price: number; contents: string }[];
}

type Line = CounterBillLine & {
  key: string;
  /** 0042: this line sells a package (its id). */
  packageSale?: string;
  /** 0042: this line uses a session from a package the customer holds (₹0). */
  packageUse?: { customerPackageId: string; serviceName: string; packageName: string };
};
type Mode = "search" | "new" | "customer" | "guest";

const STORAGE_KEY = "accelio.counter.prefs";
/** After this long without an answer, the bill is kept on the phone and sent later. */
const SLOW_SAVE_MS = 8000;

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

function daysAgoLabel(iso: string | null, t: (en: string) => string): string {
  if (!iso) return t("No visits yet");
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

/**
 * Milestone 3 — the billing counter. Built for a cheap Android phone at a
 * busy counter: one column, big tap targets, nothing that needs a scroll
 * to find for a repeat customer (target under 8 seconds), and a new customer
 * needs only a name (+ gender at parlours/unisex) on top of the number
 * already typed (target under 15 seconds).
 */
export function BillingCounter({ services, staff, salonType, stampSettings, sendWhatsAppBills, businessName, expected: expectedProp, practice = false, gst = null, businessId = null, upiId = null, packages: sellable = [] }: BillingCounterProps) {
  const t = useT();
  const screenLanguage = useScreenLanguage();
  const localFirst = useLocalFirst();
  const [numericSearch, setNumericSearch] = React.useState(true);
  // Undo instead of "Are you sure?": the last removed line can come back for 10 seconds.
  const [removed, setRemoved] = React.useState<{ line: Line; index: number } | null>(null);
  const [muted, setMutedState] = React.useState(false);
  React.useEffect(() => setMutedState(isMuted()), []);
  // How long this bill takes, from the first tap to Save.
  const startedAtRef = React.useRef<number | null>(null);
  const kindRef = React.useRef<BillKind>("repeat");
  const markStarted = () => {
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
  };
  const [mode, setMode] = React.useState<Mode>("search");
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<CounterSearchResult[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [card, setCard] = React.useState<CounterCustomerCard | null>(null);
  const [lines, setLines] = React.useState<Line[]>([]);
  const [discountType, setDiscountType] = React.useState<"amount" | "percent">("amount");
  const [discountValue, setDiscountValue] = React.useState("");
  const [paymentMode, setPaymentMode] = React.useState<BillPaymentMode | null>(null);
  const [defaultStaffId, setDefaultStaffId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState<{ bill: BillRow; customerName: string | null; invoice?: { id: string; number: string } | null; queued?: boolean } | null>(null);
  // Fixing a wrong bill: the reason chips, and the last bill (to fix it from the next screen).
  const [fixing, setFixing] = React.useState(false);
  const [fixNotice, setFixNotice] = React.useState<string | null>(null);
  type Snapshot = { mode: Mode; card: CounterCustomerCard | null; lines: Line[]; discountType: "amount" | "percent"; discountValue: string; paymentMode: BillPaymentMode | null; split: SplitAmounts; pendingNew: QueuedNewCustomer | null };
  const [lastBill, setLastBill] = React.useState<{ saved: NonNullable<typeof saved>; ref: string; snapshot: Snapshot } | null>(null);
  // A customer added with no internet: created on the server when the bill is sent.
  const [pendingNew, setPendingNew] = React.useState<QueuedNewCustomer | null>(null);
  const [customerGstin, setCustomerGstin] = React.useState("");
  const [showGstin, setShowGstin] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newGender, setNewGender] = React.useState<"female" | "male" | "other" | null>(null);
  const [newConsent, setNewConsent] = React.useState(false);
  const [useWallet, setUseWallet] = React.useState(false);
  const [applyReward, setApplyReward] = React.useState(false);
  const [whatsappStatus, setWhatsappStatus] = React.useState<WhatsAppBillResult | "sending" | null>(null);
  const whatsappOffRef = React.useRef(false);
  const [notesDraft, setNotesDraft] = React.useState<string | null>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const searchSeq = React.useRef(0);
  const clientRefRef = React.useRef<string>("");
  if (!clientRefRef.current) clientRefRef.current = newClientRef();
  const [split, setSplit] = React.useState<SplitAmounts>({ cash: 0, upi: 0, card: 0 });
  const [showQr, setShowQr] = React.useState(false);
  const [invoicePending, setInvoicePending] = React.useState(false);
  const local = useLocalCustomers(practice ? null : businessId);
  const billQueue = useBillQueue(practice ? null : businessId, { sendWhatsAppBills });
  // Customer cards fetched ahead (one likely match), so the tap opens instantly.
  const cardCache = React.useRef(new Map<string, ReturnType<typeof counterCustomerCard>>());
  const fetchCard = (id: string) => {
    let p = cardCache.current.get(id);
    if (!p) {
      p = counterCustomerCard(id);
      cardCache.current.set(id, p);
      p.then((r) => r.error !== undefined && cardCache.current.delete(id), () => cardCache.current.delete(id));
    }
    return p;
  };
  // "Expected today" loads after the counter is on screen.
  const [expectedLoaded, setExpectedLoaded] = React.useState<ExpectedCustomer[]>([]);
  React.useEffect(() => {
    if (expectedProp !== undefined || practice) return;
    let alive = true;
    counterExpectedToday().then((e) => alive && setExpectedLoaded(e), () => undefined);
    return () => {
      alive = false;
    };
  }, [expectedProp, practice]);
  const expected = expectedProp ?? expectedLoaded;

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
      setSearching(false);
      return;
    }
    const seq = ++searchSeq.current;
    // Instant: search the customer list on this phone.
    if (!practice && local.ready) {
      setSearching(false);
      const found = searchLocalCustomers(local.customers, query).map((c) => ({ id: c.i, name: c.n, phone: c.p }));
      setResults(found as CounterSearchResult[]);
      if (found.length === 1) void fetchCard(found[0].id);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      if (practice) {
        setSearching(false);
        setResults(practiceSearchResults(query));
        return;
      }
      let r: Awaited<ReturnType<typeof counterSearch>>;
      try {
        r = await counterSearch(query);
      } catch {
        if (seq === searchSeq.current) setSearching(false);
        return; // no internet and no list on the phone yet: New customer / Guest bill still work
      }
      if (seq !== searchSeq.current) return;
      setSearching(false);
      if (r.error !== undefined) setError(r.error);
      else setResults(r.results);
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, mode, practice, local.ready, local.customers]);

  const parsedQuery = parseCounterQuery(query);
  const typedPhone = parsedQuery?.kind === "phone" && parsedQuery.digits.length === 10 ? parsedQuery.digits : null;
  const needsGender = requiresGender(salonType);
  // Accelio Intelligence: what this customer is due for / usually has.
  const suggestions = React.useMemo(
    () =>
      mode === "customer" && card
        ? suggestAtCounter(
            card.rhythm ?? null,
            lines.map((l) => l.name),
            services.map((s) => ({ id: s.id, name: s.name, price: Number(s.price) })),
            { gender: card.customer.gender ?? null, salonType }
          )
        : [],
    [mode, card, lines, services, salonType]
  );

  const staffForNewLine = (): string | null => card?.preferredStaff?.id ?? defaultStaffId ?? (staff.length === 1 ? staff[0].id : null);

  const addLine = (svc: { id: string | null; name: string; price: number }) => {
    setLines((prev) => [
      ...prev,
      { key: `${Date.now()}-${Math.random()}`, serviceId: svc.id, name: svc.name, unitPrice: svc.price, quantity: 1, staffId: staffForNewLine() },
    ]);
  };
  const repeatLines = card?.history[0]
    ? repeatLastVisitLines(
        card.history[0].items,
        services.map((s) => ({ id: s.id, name: s.name, price: Number(s.price) })),
        staff.map((s) => ({ id: s.id, name: s.name }))
      )
    : [];
  const repeatLastVisit = () => {
    setLines((prev) => [
      ...prev,
      ...repeatLines.map((q) => ({
        key: `${Date.now()}-${Math.random()}`,
        serviceId: q.serviceId,
        name: q.name,
        unitPrice: q.price,
        quantity: 1,
        staffId: q.staffId ?? staffForNewLine(),
      })),
    ]);
  };
  const updateLine = (key: string, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  // Packages: sell one (a line at the package price), or use a session (the service at ₹0).
  const [showPackages, setShowPackages] = React.useState(false);
  const sellPackage = (p: { id: string; name: string; price: number }) => {
    setLines((prev) => [...prev, { key: `${Date.now()}-${Math.random()}`, serviceId: null, name: `Package: ${p.name}`, unitPrice: p.price, quantity: 1, staffId: staffForNewLine(), packageSale: p.id }]);
    setShowPackages(false);
  };
  const usedOnBill = (customerPackageId: string, serviceName: string) =>
    lines.filter((l) => l.packageUse?.customerPackageId === customerPackageId && l.packageUse.serviceName.toLowerCase() === serviceName.toLowerCase()).reduce((a, l) => a + l.quantity, 0);
  /** Sessions still free for this package line's service, after everything already on the bill. */
  const packageLeft = (l: Line) => {
    if (!l.packageUse || !card?.packages) return 0;
    const held = card.packages.find((p) => p.id === l.packageUse!.customerPackageId);
    const item = held?.items.find((i) => i.serviceName.toLowerCase() === l.packageUse!.serviceName.toLowerCase());
    return item ? item.remaining - usedOnBill(held!.id, item.serviceName) : 0;
  };
  const takePackageSession = (held: { id: string; name: string }, serviceName: string) => {
    const svc = services.find((s) => s.name.toLowerCase() === serviceName.toLowerCase());
    setLines((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${Math.random()}`,
        serviceId: svc?.id ?? null,
        name: svc?.name ?? serviceName,
        unitPrice: 0,
        quantity: 1,
        staffId: staffForNewLine(),
        note: `From package: ${held.name}`,
        packageUse: { customerPackageId: held.id, serviceName, packageName: held.name },
      },
    ]);
  };
  const removeLine = (key: string) =>
    setLines((prev) => {
      const index = prev.findIndex((l) => l.key === key);
      if (index >= 0) setRemoved({ line: prev[index], index });
      return prev.filter((l) => l.key !== key);
    });
  const undoRemove = () => {
    if (!removed) return;
    setLines((prev) => {
      const next = [...prev];
      next.splice(Math.min(removed.index, next.length), 0, removed.line);
      return next;
    });
    setRemoved(null);
  };
  React.useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const discountNumber = Number(discountValue || 0);
  const billLines = lines.map((l) => ({ unitPrice: Number(l.unitPrice) || 0, quantity: l.quantity }));
  const manualTotals = computeBill(billLines, discountNumber > 0 ? { type: discountType, value: discountNumber } : null);
  const stamps = card ? stampStatus(card.stampCount, stampSettings) : null;
  const rewardAmount = applyReward && stamps?.rewardDue ? rewardDiscountAmount(stampSettings, manualTotals.total) : 0;
  const totals = rewardAmount > 0 ? computeBill(billLines, { type: "amount", value: manualTotals.discount + rewardAmount }) : manualTotals;
  const walletAvailable = mode === "customer" && card ? card.walletBalance : 0;
  const walletAmount = useWallet ? Math.min(walletAvailable, totals.total) : 0;
  const amountDue = Math.round((totals.total - walletAmount) * 100) / 100;

  const pickCustomer = async (customerId: string, practiceName?: string) => {
    markStarted();
    setError(null);
    if (practice) {
      setCard(practiceCard(services, practiceName));
      setUseWallet(false);
      setApplyReward(false);
      setNotesDraft(null);
      setMode("customer");
      setResults([]);
      return;
    }
    let r: Awaited<ReturnType<typeof counterCustomerCard>>;
    try {
      r = await fetchCard(customerId);
    } catch (err) {
      cardCache.current.delete(customerId);
      // No internet: bill them with the name and number kept on this phone.
      const known = local.customers.find((c) => c.i === customerId) ?? expected.map((e) => ({ i: e.id, n: e.name, p: e.phone })).find((c) => c.i === customerId);
      if (isNetworkFailure(err, navigator.onLine) && known) {
        setCard(offlineCard({ id: known.i, name: known.n, phone: known.p }));
        setUseWallet(false);
        setApplyReward(false);
        setNotesDraft(null);
        setMode("customer");
        setResults([]);
        return;
      }
      setError("Couldn't load the customer. Check the internet and try again.");
      return;
    }
    cardCache.current.delete(customerId); // next time, fresh (wallet, stamps)
    if (r.error !== undefined) {
      if (r.error === "Customer not found.") local.forget(customerId);
      setError(r.error);
      return;
    }
    setCard(r.card);
    setUseWallet(false);
    setApplyReward(false);
    setNotesDraft(null);
    setMode("customer");
    setResults([]);
  };

  const [addingCustomer, setAddingCustomer] = React.useState(false);
  const createNew = async () => {
    if (addingCustomer) return;
    setAddingCustomer(true);
    try {
      await createNewCustomer();
    } finally {
      setAddingCustomer(false);
    }
  };
  const createNewCustomer = async () => {
    setError(null);
    kindRef.current = "new";
    if (practice) {
      await pickCustomer(PRACTICE_CUSTOMER_ID, `${newName.trim() || "New customer"} (practice)`);
      return;
    }
    const input = { name: newName, phone: typedPhone ?? query, gender: newGender, whatsappConsent: newConsent };
    const addOffline = () => {
      const phone = normalizeIndianMobile(input.phone);
      if (!phone) {
        setError("Enter a valid 10-digit mobile number.");
        return;
      }
      setPendingNew({ ...input, phone, name: newName.trim() });
      setCard(offlineCard({ id: `${OFFLINE_NEW_CUSTOMER_PREFIX}${clientRefRef.current}`, name: newName.trim(), phone, gender: newGender }));
      setMode("customer");
      setResults([]);
    };
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      addOffline();
      return;
    }
    let r: Awaited<ReturnType<typeof createCounterCustomer>>;
    try {
      r = await createCounterCustomer(input);
    } catch (err) {
      if (isNetworkFailure(err, navigator.onLine)) addOffline();
      else setError("Couldn't add the customer. Please try again.");
      return;
    }
    if (r.error !== undefined) {
      setError(r.error);
      return;
    }
    if (!r.existed) local.upsert({ i: r.customerId, n: newName.trim(), p: `+91${(typedPhone ?? query).replace(/\D/g, "").slice(-10)}`, u: new Date().toISOString() });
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
    setUseWallet(false);
    setApplyReward(false);
    setWhatsappStatus(null);
    setNotesDraft(null);
    setSaved(null);
    setError(null);
    setRemoved(null);
    setCustomerGstin("");
    setShowGstin(false);
    setSplit({ cash: 0, upi: 0, card: 0 });
    setShowQr(false);
    setInvoicePending(false);
    setPendingNew(null);
    setFixing(false);
    setFixNotice(null);
    clientRefRef.current = newClientRef();
    startedAtRef.current = null;
    kindRef.current = "repeat";
    setTimeout(() => searchRef.current?.focus(), 0);
  };

  const submit = async () => {
    if (!paymentMode) {
      setError("Choose how they paid: Cash, UPI or Card.");
      return;
    }
    if (paymentMode === "split") {
      const problem = splitProblem(split, amountDue);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setSaving(true);
    setError(null);
    if (practice) {
      setSaving(false);
      savedFeedback();
      setSaved({
        bill: practiceBill(lines.map((l) => ({ unitPrice: Number(l.unitPrice) || 0, quantity: l.quantity })), discountNumber > 0 ? { type: discountType, value: discountNumber } : null, paymentMode === "split" ? "cash" : paymentMode, walletAmount),
        customerName: mode === "customer" ? card?.customer.name ?? null : null,
      });
      return;
    }
    const offlineNew = mode === "customer" && Boolean(card?.customer.id.startsWith(OFFLINE_NEW_CUSTOMER_PREFIX));
    const input = {
      customerId: mode === "customer" && !offlineNew ? card?.customer.id ?? null : null,
      lines: lines.map((l) => ({ serviceId: l.serviceId, name: l.name, unitPrice: Number(l.unitPrice) || 0, quantity: l.quantity, staffId: l.staffId, note: l.note })),
      discount: discountNumber > 0 ? ({ type: discountType, value: discountNumber } as const) : null,
      paymentMode,
      split: paymentMode === "split" ? split : null,
      clientRef: clientRefRef.current,
      walletUse: walletAmount,
      applyStampReward: rewardAmount > 0,
      customerGstin: gst === "tax" && customerGstin.trim() ? customerGstin.trim() : null,
      packageSales: lines.filter((l) => l.packageSale).map((l) => l.packageSale as string),
      packageUses: lines.filter((l) => l.packageUse).map((l) => ({ customerPackageId: l.packageUse!.customerPackageId, serviceName: l.packageUse!.serviceName, quantity: l.quantity })),
    };
    // No internet (or a customer added offline): keep the bill on this phone; it's sent when the internet is back.
    const saveOnPhone = () => {
      const billedAt = new Date().toISOString();
      const ok = billQueue.add({
        ref: input.clientRef,
        createdAt: billedAt,
        bill: { ...input, billedAt },
        newCustomer: offlineNew ? pendingNew : null,
        label: mode === "customer" ? card?.customer.name ?? "Customer" : "Guest",
        amount: amountDue,
      });
      setSaving(false);
      if (!ok) {
        setError("This phone's storage is full, so the bill couldn't be kept. Connect to the internet and save again.");
        return;
      }
      if (paymentMode !== "split") savePrefs({ paymentMode });
      savedFeedback();
      setSaved({
        bill: practiceBill(lines.map((l) => ({ unitPrice: Number(l.unitPrice) || 0, quantity: l.quantity })), input.discount, paymentMode === "split" ? "cash" : paymentMode, walletAmount),
        customerName: mode === "customer" ? card?.customer.name ?? null : null,
        queued: true,
      });
    };
    if (offlineNew || navigator.onLine === false) {
      saveOnPhone();
      return;
    }
    let r: Awaited<ReturnType<typeof saveBill>>;
    try {
      // Very slow internet: after 8 s keep it on the phone. If the first try
      // does reach the server, sending it again changes nothing (same clientRef).
      const result = await Promise.race([saveBill(input), new Promise<"slow">((resolve) => setTimeout(() => resolve("slow"), SLOW_SAVE_MS))]);
      if (result === "slow") {
        saveOnPhone();
        return;
      }
      r = result;
    } catch (err) {
      if (isNetworkFailure(err, navigator.onLine)) {
        saveOnPhone();
        return;
      }
      setSaving(false);
      setError("Couldn't save the bill. Please try again.");
      return;
    }
    setSaving(false);
    if (r.error !== undefined) {
      setError(r.error);
      return;
    }
    if (paymentMode !== "split") savePrefs({ paymentMode });
    savedFeedback();
    const seconds = billSeconds(startedAtRef.current, Date.now());
    if (seconds) void recordCounterTiming(r.bill.id, mode === "guest" ? "guest" : kindRef.current, seconds);
    setSaved({ bill: r.bill, customerName: mode === "customer" ? card?.customer.name ?? null : null, invoice: r.invoice });
    if (r.packageWarning) setError(r.packageWarning);
    // The slower follow-ups (GST invoice, this customer's prediction) run now, without holding up the screen.
    const gstin = gst === "tax" && customerGstin.trim() ? customerGstin.trim() : null;
    if (gst) setInvoicePending(true);
    finishBill(r.bill.id, gstin).then(
      (f) => {
        setInvoicePending(false);
        if (f.invoice) setSaved((prev) => (prev && prev.bill.id === r.bill.id ? { ...prev, invoice: f.invoice } : prev));
      },
      () => setInvoicePending(false)
    );
    // Milestone 4 — WhatsApp bill right after saving (doesn't block the next bill).
    // A salon without WhatsApp Business connected shares bills from its own
    // WhatsApp, so "not connected" is said nothing about, and not asked again.
    if (r.bill.customer_id && sendWhatsAppBills && !whatsappOffRef.current) {
      setWhatsappStatus("sending");
      sendBillOnWhatsApp(r.bill.id).then(
        (res) => {
          if (res.notConnected) {
            whatsappOffRef.current = true;
            setWhatsappStatus(null);
          } else setWhatsappStatus(res);
        },
        () => setWhatsappStatus({ status: "failed", message: "Couldn't send the WhatsApp bill." })
      );
    }
  };

  const saveNotes = async () => {
    if (!card || notesDraft === null) return;
    if (practice) {
      setCard({ ...card, customer: { ...card.customer, notes: notesDraft.trim() || null } });
      setNotesDraft(null);
      return;
    }
    const r = await saveCustomerNotes(card.customer.id, notesDraft);
    if (r.error !== undefined) {
      setError(r.error);
      return;
    }
    setCard({ ...card, customer: { ...card.customer, notes: notesDraft.trim() || null } });
    setNotesDraft(null);
  };

  // Remember the bill just saved, so it can be fixed from the next screen for 10 minutes.
  React.useEffect(() => {
    if (!saved || practice) return;
    setLastBill({ saved, ref: clientRefRef.current, snapshot: { mode, card, lines, discountType, discountValue, paymentMode, split, pendingNew } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, practice]);

  const startFixFromLast = () => {
    if (!lastBill) return;
    const snap = lastBill.snapshot;
    setMode(snap.mode);
    setCard(snap.card);
    setLines(snap.lines);
    setDiscountType(snap.discountType);
    setDiscountValue(snap.discountValue);
    setPaymentMode(snap.paymentMode);
    setSplit(snap.split);
    setPendingNew(snap.pendingNew);
    clientRefRef.current = lastBill.ref;
    setSaved(lastBill.saved);
    setFixing(true);
  };

  const doFix = async (reason: FixReason) => {
    if (!saved) return;
    setError(null);
    const ref = clientRefRef.current;
    if (saved.queued && billQueue.queue.some((q) => q.ref === ref)) {
      billQueue.remove(ref); // never sent: just take it off the phone
    } else {
      setSaving(true);
      let r: Awaited<ReturnType<typeof fixBill>>;
      try {
        r = await fixBill(saved.queued ? { clientRef: ref } : { billId: saved.bill.id }, FIX_REASON_TEXT[reason]);
      } catch {
        r = { error: "No internet. Fix the bill when the internet is back." };
      }
      setSaving(false);
      if (r.error !== undefined) {
        setError(r.error);
        return;
      }
    }
    const label = saved.queued ? "The bill" : `Bill #${saved.bill.bill_number}`;
    setFixNotice(`${label} was cancelled. Change what was wrong and save again.`);
    setFixing(false);
    setSaved(null);
    setLastBill(null);
    setInvoicePending(false);
    setWhatsappStatus(null);
    setUseWallet(false);
    setApplyReward(false);
    clientRefRef.current = newClientRef();
    startedAtRef.current = Date.now();
    if (reason === "customer") {
      setMode("search");
      setCard(null);
      setQuery("");
      setPendingNew(null);
    } else if (mode === "customer" && card && !card.customer.id.startsWith(OFFLINE_NEW_CUSTOMER_PREFIX)) {
      void pickCustomer(card.customer.id); // fresh wallet and stamps after the fix
    }
  };

  if (saved) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-4 text-center">
        <CheckCircle2 className="mx-auto h-20 w-20 text-success-600" />
        <h2 className="text-xl font-semibold">{practice ? "Practice bill done" : saved.queued ? "Saved on this phone" : `Bill #${saved.bill.bill_number} saved`}</h2>
        {saved.queued && (
          <p className="flex items-center justify-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <CloudOff className="h-5 w-5 shrink-0" /> No internet right now. It will be sent by itself when the internet is back. Keep billing.
          </p>
        )}
        {practice && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Well done! That&apos;s all a real bill takes. Nothing was saved: no customer, no bill, nothing in reports.{" "}
            <Link href="/counter" className="font-semibold underline">
              Make a real bill
            </Link>
          </p>
        )}
        <p className="text-muted-foreground">
          {saved.customerName ?? "Guest"} · {formatINR(Number(saved.bill.amount_due ?? saved.bill.total))} · {PAYMENT_MODE_LABELS[saved.bill.payment_mode]}
        </p>
        {saved.bill.payment_mode === "split" && (
          <p className="text-sm text-muted-foreground">
            {SPLIT_PARTS.filter((p) => Number(saved.bill[`paid_${p}`] ?? 0) > 0)
              .map((p) => `${PAYMENT_MODE_LABELS[p].split(" /")[0]} ${formatINR(Number(saved.bill[`paid_${p}`]))}`)
              .join(" + ")}
          </p>
        )}
        {!saved.invoice && invoicePending && (
          <p className="flex min-h-12 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">Making the {gst === "supply" ? "bill of supply" : "GST invoice"}…</p>
        )}
        {saved.invoice && (
          <Link
            href={`/invoices/${saved.invoice.id}`}
            className="flex min-h-12 w-full items-center justify-center rounded-xl border border-brand-500 px-4 text-sm font-semibold text-brand-700"
          >
            {gst === "supply" ? "Bill of supply" : "GST invoice"} {saved.invoice.number}: print or share
          </Link>
        )}
        {Number(saved.bill.wallet_used ?? 0) > 0 && <p className="text-sm text-muted-foreground">{formatINR(Number(saved.bill.wallet_used))} paid from wallet</p>}
        {Number(saved.bill.cashback_earned ?? 0) > 0 && <p className="text-sm text-success-600">+{formatINR(Number(saved.bill.cashback_earned))} cashback added to wallet</p>}
        {whatsappStatus && (
          <p role="status" className={cn("text-sm", whatsappStatus !== "sending" && whatsappStatus.status === "sent" ? "text-success-600" : "text-muted-foreground")}>
            {whatsappStatus === "sending" ? "Sending WhatsApp bill…" : whatsappStatus.status === "sent" ? "✓ WhatsApp bill sent" : `WhatsApp bill not sent: ${whatsappStatus.message}`}
          </p>
        )}
        {(() => {
          // Free for every plan: open the staff member's own WhatsApp with the bill typed in.
          const sent = whatsappStatus !== null && whatsappStatus !== "sending" && whatsappStatus.status === "sent";
          const link =
            !sent && saved.customerName && card
              ? whatsappShareLink(
                  card.customer.phone,
                  billShareText({
                    businessName: businessName ?? null,
                    customerName: saved.customerName,
                    billNumber: saved.bill.bill_number,
                    items: lines.map((l) => ({ name: l.name, amount: (Number(l.unitPrice) || 0) * l.quantity })),
                    total: Number(saved.bill.total),
                  })
                )
              : null;
          return link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 w-full items-center justify-center rounded-xl border border-success-500 px-4 text-sm font-semibold text-success-600 active:bg-success-50"
            >
              <T>Share bill on WhatsApp</T>
            </a>
          ) : null;
        })()}
        {!practice && (saved.queued || fixMinutesLeft(saved.bill.created_at) > 0) && (
          <div className="rounded-xl border border-border p-3">
            {fixing ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold">What was wrong?</p>
                <div className="grid grid-cols-2 gap-2">
                  {FIX_REASONS.map((r) => (
                    <button key={r.id} type="button" disabled={saving} onClick={() => void doFix(r.id)} className="min-h-12 rounded-xl border border-border bg-white px-2 text-sm font-medium active:bg-muted">
                      {r.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="min-h-11 text-sm text-muted-foreground underline" onClick={() => setFixing(false)}>
                  Bill was right
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setFixing(true)} className="min-h-11 w-full text-sm font-medium text-brand-700">
                Wrong bill? Fix it{!saved.queued ? ` (${fixMinutesLeft(saved.bill.created_at)} min)` : ""}
              </button>
            )}
          </div>
        )}
        <Button size="lg" className="h-14 w-full text-base" onClick={reset} autoFocus>
          <T>New bill</T>
        </Button>
        <button
          type="button"
          className="min-h-10 text-sm text-muted-foreground underline"
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
          }}
        >
          {muted ? "Turn the save sound on" : "Turn the save sound off"}
        </button>
      </div>
    );
  }

  const billing = mode === "customer" || mode === "guest";

  return (
    <div className={cn("mx-auto max-w-lg space-y-4 p-4", paymentMode === "split" || upiId ? "pb-80 md:pb-56" : "pb-56 md:pb-40")}>
      {practice && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <strong>Practice mode:</strong> type any number or name. Nothing is saved.{" "}
          <Link href="/counter" className="font-semibold underline">
            Exit practice
          </Link>
        </p>
      )}
      {!practice && (!billQueue.online || billQueue.waiting > 0) && (
        <div role="status" className={cn("flex items-center gap-3 rounded-xl p-3 text-sm", billQueue.online ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-900")}>
          <CloudOff className="h-5 w-5 shrink-0" />
          <span className="flex-1">
            {!billQueue.online && <strong className="block">No internet. Keep billing: bills are saved on this phone.</strong>}
            {billQueue.waiting > 0 && `${billQueue.waiting} bill${billQueue.waiting === 1 ? "" : "s"} waiting to send.`}
            {billQueue.needsLogin && (
              <Link href="/login?next=/counter" className="mt-1 block font-semibold underline">
                Log in again to send them
              </Link>
            )}
          </span>
          {billQueue.waiting > 0 && billQueue.online && (
            <button type="button" onClick={() => void billQueue.flush(true)} disabled={billQueue.sending} className="flex min-h-11 items-center gap-1.5 rounded-lg bg-white px-3 font-semibold">
              <RefreshCw className={cn("h-4 w-4", billQueue.sending && "animate-spin")} /> {billQueue.sending ? "Sending" : "Send now"}
            </button>
          )}
        </div>
      )}
      {!practice && billQueue.stuck > 0 && (
        <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-danger-50 p-3 text-sm">
          <p className="font-semibold text-danger-600">{billQueue.stuck} bill{billQueue.stuck === 1 ? "" : "s"} couldn&apos;t be sent</p>
          {billQueue.queue
            .filter((q) => q.stuck)
            .map((q) => (
              <div key={q.ref} className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  {q.label} · {formatINR(q.amount)} · {new Date(q.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  <span className="block text-xs text-muted-foreground">{q.stuck}</span>
                </span>
                <button type="button" className="min-h-11 shrink-0 rounded-lg border border-border bg-white px-3" onClick={() => window.confirm("Remove this bill from the phone? Bill it again if needed.") && billQueue.remove(q.ref)}>
                  Remove
                </button>
              </div>
            ))}
        </div>
      )}
      <InlineError message={error ? friendlyError(error, screenLanguage, localFirst) : null} />
      {fixNotice && (
        <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm font-medium text-brand-800">
          {fixNotice}
        </p>
      )}

      {/* 1. Who is it? */}
      {mode === "search" && (
        <section className="space-y-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              autoFocus
              value={query}
              onChange={(e) => {
                markStarted();
                setQuery(e.target.value);
              }}
              placeholder={t("Phone or name")}
              aria-label="Search customer by phone or name"
              className="h-14 pl-10 pr-28 text-lg"
              autoComplete="off"
              inputMode={numericSearch ? "numeric" : "text"}
            />
            <span className="absolute right-[3.75rem] top-1/2 -translate-y-1/2">
              <MicButton
                language={screenLanguage}
                onText={(text) => {
                  markStarted();
                  setNumericSearch(/^\d+$/.test(text));
                  setQuery(text);
                }}
              />
            </span>
            <button
              type="button"
              onClick={() => {
                setNumericSearch((v) => !v);
                setTimeout(() => searchRef.current?.focus(), 0);
              }}
              className="absolute right-2 top-1/2 h-10 -translate-y-1/2 rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-semibold text-muted-foreground"
              aria-label={numericSearch ? "Type a name instead" : "Type a phone number instead"}
            >
              {numericSearch ? "ABC" : "123"}
            </button>
          </label>
          {query.trim() === "" && lastBill && !fixNotice && (lastBill.saved.queued || fixMinutesLeft(lastBill.saved.bill.created_at) > 0) && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white px-3 py-2 text-sm">
              <span className="min-w-0 truncate text-muted-foreground">
                Last bill{lastBill.saved.queued ? "" : ` #${lastBill.saved.bill.bill_number}`} · {lastBill.saved.customerName ?? "Guest"} · {formatINR(Number(lastBill.saved.bill.amount_due ?? lastBill.saved.bill.total))}
              </span>
              <button type="button" onClick={startFixFromLast} className="min-h-11 shrink-0 rounded-lg px-2 font-semibold text-brand-700">
                Fix it
              </button>
            </div>
          )}
          {query.trim() === "" && expected.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"><T>Expected today</T></p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {expected.map((e) => (
                  <li key={e.id}>
                    <button
                      onClick={() => pickCustomer(e.id)}
                      className="flex min-h-14 w-full flex-col items-start justify-center rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-2 text-left active:bg-amber-100"
                    >
                      <span className="font-medium">{e.name}</span>
                      <span className="text-xs text-muted-foreground">{e.hint || formatPhone(e.phone)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
            <Button variant="secondary" className="h-auto min-h-14 whitespace-normal py-2" onClick={() => (markStarted(), setMode("new"))}>
              <UserPlus className="h-5 w-5 shrink-0" />
              <span className="text-left leading-tight">
                <T>New customer</T>
              </span>
            </Button>
            <Button variant="ghost" className="h-auto min-h-14 whitespace-normal border border-border py-2" onClick={() => (markStarted(), setMode("guest"))}>
              <UserX className="h-5 w-5 shrink-0" />
              <span className="text-left leading-tight">
                <T>Guest bill</T>
              </span>
            </Button>
          </div>
        </section>
      )}

      {mode === "new" && (
        <section className="space-y-3 rounded-2xl border border-border bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold"><T>New customer</T></h2>
            <button aria-label="Back" className="flex h-11 w-11 items-center justify-center" onClick={() => setMode("search")}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            inputMode="tel"
            placeholder={t("Mobile number")}
            aria-label="Mobile number"
            className="h-12 text-base"
          />
          <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t("Name")} aria-label="Name" className="h-12 text-base" />
          {needsGender && (
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Gender">
              {(["female", "male", "other"] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setNewGender(g)}
                  className={cn("h-12 rounded-xl border text-sm font-medium", newGender === g ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white")}
                >
                  {g === "female" ? t("Female") : g === "male" ? t("Male") : t("Other")}
                </button>
              ))}
            </div>
          )}
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={newConsent} onChange={(e) => setNewConsent(e.target.checked)} />
            <span><T>Agreed to WhatsApp reminders & offers</T></span>
          </label>
          <Button className="h-12 w-full" onClick={createNew} disabled={addingCustomer || !newName.trim() || (needsGender && !newGender)} aria-busy={addingCustomer}>
            {addingCustomer ? "Adding…" : <T>Continue to bill</T>}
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
          {!practice && !card.customer.id.startsWith(OFFLINE_NEW_CUSTOMER_PREFIX) && card.family && (
            <FamilyRow
              customerId={card.customer.id}
              family={card.family}
              needsGender={needsGender}
              onPick={(id) => void pickCustomer(id)}
              onAdded={(c) => {
                local.upsert({ i: c.id, n: c.name, p: c.phone, u: c.updated_at });
                void pickCustomer(c.id);
              }}
            />
          )}
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground"><T>Last visit</T></dt>
              <dd className="font-medium">{daysAgoLabel(card.lastVisitAt, t)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground"><T>Visits</T></dt>
              <dd className="font-medium">{card.visitCount}</dd>
            </div>
            {card.preferredStaff && (
              <div>
                <dt className="text-xs text-muted-foreground">Usually with</dt>
                <dd className="font-medium">{card.preferredStaff.name}</dd>
              </div>
            )}
          </dl>
          {(card.walletBalance > 0 || stamps?.enabled) && (
            <div className="grid grid-cols-2 gap-2 text-sm">
              {card.walletBalance > 0 && (
                <label className="flex min-h-12 items-center gap-2 rounded-xl bg-success-50 px-3">
                  <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} />
                  <span>
                    Wallet {formatINR(card.walletBalance)}
                    <span className="block text-xs text-muted-foreground">Use on this bill</span>
                  </span>
                </label>
              )}
              {stamps?.enabled && (
                <div className="rounded-xl bg-brand-50 px-3 py-2">
                  <p aria-label={`${stamps.count} of ${stamps.target} stamps`}>
                    {Array.from({ length: stamps.target }).map((_, i) => (i < stamps.count ? "●" : "○")).join("")}
                  </p>
                  {stamps.rewardDue ? (
                    <label className="mt-1 flex min-h-11 items-center gap-2">
                      <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={applyReward} onChange={(e) => setApplyReward(e.target.checked)} />
                      <span className="font-medium">Give {rewardLabel(stampSettings)}</span>
                    </label>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {stamps.target - 1 - stamps.count} more visit{stamps.target - 1 - stamps.count === 1 ? "" : "s"} to {rewardLabel(stampSettings)}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          {notesDraft === null ? (
            <button className="block min-h-11 w-full rounded-lg bg-muted/60 p-2 text-left text-sm" onClick={() => setNotesDraft(card.customer.notes ?? "")}>
              📝 {card.customer.notes || <span className="text-muted-foreground"><T>Add a note (e.g. colour shade)</T></span>}
            </button>
          ) : (
            <div className="space-y-2">
              <textarea
                autoFocus
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-border p-2 text-sm"
                aria-label="Customer notes"
              />
              <div className="flex gap-2">
                <Button size="sm" className="min-h-11" onClick={saveNotes}>Save note</Button>
                <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setNotesDraft(null)}>Cancel</Button>
              </div>
            </div>
          )}
          {card.history.length > 0 && (
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-2 text-muted-foreground"><T>Service history</T></summary>
              <ul className="space-y-2">
                {card.history.map((b) => (
                  <li key={b.id} className="rounded-lg border border-border p-2">
                    <p className="text-xs text-muted-foreground">
                      {new Date(b.billed_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · Bill #{b.bill_number} · {formatINR(b.total)}
                    </p>
                    {b.items.map((i, idx) => (
                      <p key={idx}>
                        {i.service_name}
                        {i.staff_name ? <span className="text-muted-foreground"> · {i.staff_name}</span> : null}
                        {i.note ? <span className="block text-xs">📝 {i.note}</span> : null}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {(card.packages?.length ?? 0) > 0 && (
            <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-800">Packages / पैकेज</p>
              {card.packages!.map((p) => (
                <div key={p.id} className="space-y-1.5">
                  <p className="text-sm">
                    <span className="font-semibold">{p.name}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      · valid till {new Date(p.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {p.items
                      .filter((i) => i.remaining > 0)
                      .map((i) => {
                        const left = i.remaining - usedOnBill(p.id, i.serviceName);
                        return (
                          <button
                            key={i.serviceName}
                            type="button"
                            disabled={left <= 0}
                            onClick={() => takePackageSession(p, i.serviceName)}
                            className="min-h-11 rounded-full bg-violet-600 px-3 text-sm font-medium text-white disabled:opacity-40"
                          >
                            Use 1 {i.serviceName} · {left} left
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
          {sellable.length > 0 && !practice && !card.customer.id.startsWith(OFFLINE_NEW_CUSTOMER_PREFIX) && (
            <div>
              <button type="button" onClick={() => setShowPackages((v) => !v)} className="min-h-11 text-sm font-medium text-violet-700 underline">
                {showPackages ? "Hide packages" : "Sell a package"}
              </button>
              {showPackages && (
                <div className="mt-2 grid gap-2">
                  {sellable.map((p) => (
                    <button key={p.id} type="button" onClick={() => sellPackage(p)} className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-violet-200 bg-white px-3 py-2 text-left text-sm active:bg-violet-50">
                      <span>
                        <span className="block font-medium">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">{p.contents}</span>
                      </span>
                      <span className="shrink-0 font-semibold">{formatINR(p.price)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {lines.length === 0 && repeatLines.length > 0 && (
            <button
              onClick={repeatLastVisit}
              className="flex min-h-12 w-full items-center gap-2 rounded-xl border-2 border-brand-500 bg-brand-50 px-4 py-2 text-left text-sm font-semibold text-brand-700 active:bg-brand-100"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span className="min-w-0">
                <T>Repeat last visit</T>
                <span className="block truncate text-xs font-normal text-brand-700/80">{repeatLines.map((q) => q.name).join(", ")}</span>
              </span>
            </button>
          )}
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

      {/* Accelio suggests: due services, habits, what goes together */}
      {billing && suggestions.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-3" aria-label="Suggestions">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
            <Sparkles className="h-3.5 w-3.5" /> <T>Accelio suggests</T>
          </p>
          {suggestions.map((sug) => (
            <button
              key={sug.service.id}
              onClick={() => addLine({ id: sug.service.id, name: sug.service.name, price: sug.service.price })}
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-left shadow-sm active:bg-amber-50"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold">+ {sug.service.name}</span>
                <span className="block text-xs text-muted-foreground">{sug.reason}</span>
              </span>
              {sug.service.price > 0 && <span className="shrink-0 text-sm font-semibold">{formatINR(sug.service.price)}</span>}
            </button>
          ))}
        </section>
      )}

      {/* 2. What did they have? */}
      {billing && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground"><T>Services</T></h3>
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
                  className="flex min-h-16 items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-2 text-left text-sm active:bg-muted"
                >
                  <ServiceIconView icon={serviceIcon(s.name, salonType)} />
                  <span className="min-w-0">
                    <span className="block font-medium leading-tight">{s.name}</span>
                    <span className="text-sm text-muted-foreground">{formatINR(Number(s.price))}</span>
                  </span>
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
                <ServiceIconView icon={serviceIcon(l.name, salonType)} className="h-8 w-8" />
                <span className="flex-1 font-medium">{l.name}</span>
                <Input
                  aria-label={`Price for ${l.name}`}
                  inputMode="decimal"
                  className="h-11 w-24 text-right"
                  readOnly={Boolean(l.packageSale || l.packageUse)}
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
                  <button
                    aria-label="More"
                    className="flex h-11 w-11 items-center justify-center disabled:opacity-30"
                    disabled={Boolean(l.packageSale) || (Boolean(l.packageUse) && packageLeft(l) <= 0)}
                    onClick={() => updateLine(l.key, { quantity: Math.min(50, l.quantity + 1) })}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {l.note === undefined ? (
                  <button className="min-h-11 px-2 text-xs text-brand-600" onClick={() => updateLine(l.key, { note: "" })}>
                    + note
                  </button>
                ) : null}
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
                    <option value="">{t("Staff")}…</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {l.note !== undefined && (
                <Input
                  aria-label={`Note for ${l.name}`}
                  className="h-11"
                  value={l.note ?? ""}
                  onChange={(e) => updateLine(l.key, { note: e.target.value })}
                  placeholder={t("Note, e.g. shade 5.0")}
                />
              )}
            </div>
          ))}

          <div className="flex items-center gap-2 pt-1">
            <span className="text-sm text-muted-foreground"><T>Discount</T></span>
            <div className="flex rounded-lg border border-border" role="group" aria-label="Discount type">
              {(["amount", "percent"] as const).map((t) => (
                <button key={t} onClick={() => setDiscountType(t)} className={cn("h-11 w-11 text-sm", discountType === t && "bg-muted font-semibold")}>
                  {t === "amount" ? "₹" : "%"}
                </button>
              ))}
            </div>
            <Input inputMode="decimal" aria-label="Discount" className="h-11 w-24" value={discountValue} onChange={(e) => setDiscountValue(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" />
            {manualTotals.discount > 0 && <span className="text-sm text-muted-foreground">−{formatINR(manualTotals.discount)}</span>}
          </div>
          {rewardAmount > 0 && <p className="text-sm text-success-600">Stamp reward: −{formatINR(rewardAmount)}</p>}
          {walletAmount > 0 && <p className="text-sm text-success-600">From wallet: −{formatINR(walletAmount)}</p>}
        </section>
      )}

      {/* 4. Paid how? + total (sticky) */}
      {billing && lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-white p-3 shadow-lg md:bottom-0 md:left-60">
          <div className="mx-auto max-w-lg space-y-2">
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Payment mode">
              {[...PAYMENT_MODES, "split" as const].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setPaymentMode(m);
                    if (m === "split" && split.cash + split.upi + split.card === 0) setSplit({ cash: amountDue, upi: 0, card: 0 });
                  }}
                  className={cn("h-12 rounded-xl border px-1 text-sm font-medium leading-tight", paymentMode === m ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white")}
                >
                  {PAYMENT_MODE_LABELS[m]}
                </button>
              ))}
            </div>
            {paymentMode === "split" && (
              <div className="grid grid-cols-3 gap-2" aria-label="Split payment">
                {SPLIT_PARTS.map((part) => (
                  <label key={part} className="flex flex-col text-xs text-muted-foreground">
                    {PAYMENT_MODE_LABELS[part].split(" /")[0]}
                    <Input
                      inputMode="decimal"
                      aria-label={`${part} amount`}
                      className="h-11 text-right text-base text-foreground"
                      value={split[part] ? String(split[part]) : ""}
                      placeholder="0"
                      onChange={(e) => setSplit((cur) => fillSplit(cur, part, Number(e.target.value.replace(/[^\d.]/g, "")) || 0, amountDue))}
                    />
                  </label>
                ))}
                {splitProblem(split, amountDue) && <p className="col-span-3 text-xs text-danger-600">{splitProblem(split, amountDue)}</p>}
              </div>
            )}
            {upiId && !practice && (paymentMode === "upi" || (paymentMode === "split" && split.upi > 0)) && (
              <button
                type="button"
                onClick={() => setShowQr(true)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-500 text-base font-semibold text-brand-700 active:bg-brand-50"
              >
                <QrCode className="h-5 w-5" /> Show UPI QR · {formatINR(paymentMode === "split" ? split.upi : amountDue)}
              </button>
            )}
            {gst === "tax" && !practice && (
              <div className="mb-2">
                {showGstin ? (
                  <Input
                    aria-label="Customer's GSTIN (business customer)"
                    placeholder="Customer's GSTIN (15 letters/numbers)"
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 15))}
                    className="h-11 uppercase"
                    autoCapitalize="characters"
                  />
                ) : (
                  <button type="button" onClick={() => setShowGstin(true)} className="min-h-10 text-sm font-medium text-brand-700 underline">
                    Business customer? Add their GSTIN
                  </button>
                )}
              </div>
            )}
            {removed && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-slate-900 px-3 py-2 text-sm text-white" role="status">
                <span>
                  Removed {removed.line.name}
                </span>
                <button type="button" onClick={undoRemove} className="min-h-10 rounded-lg bg-white px-3 font-semibold text-slate-900">
                  Undo
                </button>
              </div>
            )}
            <Button variant="success" className="h-14 w-full text-lg" onClick={submit} disabled={saving}>
              {saving ? "Saving…" : `${t("Save bill")} · ${formatINR(amountDue)}`}
            </Button>
          </div>
        </div>
      )}
      {showQr && upiId && (
        <UpiQrSheet
          upiId={upiId}
          payeeName={businessName ?? "Salon"}
          amount={paymentMode === "split" ? split.upi : amountDue}
          note={card ? `Bill for ${card.customer.name}` : "Bill"}
          onClose={() => setShowQr(false)}
        />
      )}
    </div>
  );
}
