/**
 * Bills saved on the phone while the internet is down, sent when it's back.
 * Each bill keeps the id it was given on the phone (`clientRef`), so sending
 * it twice still makes one bill, and the time it was really made. Pure.
 */

import type { CounterCustomerCard } from "./queries";
import type { SaveBillInput } from "./actions";

export interface QueuedNewCustomer {
  name: string;
  phone: string;
  gender: "female" | "male" | "other" | null;
  whatsappConsent: boolean;
}

export interface QueuedBill {
  /** = bill.clientRef */
  ref: string;
  /** When staff pressed Save (ISO). Sent as the bill time. */
  createdAt: string;
  /** The bill as it will be sent; customerId is null for a guest or a new customer. */
  bill: SaveBillInput & { clientRef: string; billedAt: string };
  /** A customer added while offline: created first, then the bill. */
  newCustomer?: QueuedNewCustomer | null;
  /** For the list on screen. */
  label: string;
  amount: number;
  attempts: number;
  nextTryAt: string | null;
  /** The server refused it (not a network problem): staff need to look. */
  stuck: string | null;
}

/** Waits between tries after a network failure: 15 s, 30 s, 1 min, 2 min, then every 5 min. */
const BACKOFF_SECONDS = [15, 30, 60, 120, 300];

export function enqueue(queue: QueuedBill[], item: Omit<QueuedBill, "attempts" | "nextTryAt" | "stuck">): QueuedBill[] {
  if (queue.some((q) => q.ref === item.ref)) return queue;
  return [...queue, { ...item, attempts: 0, nextTryAt: null, stuck: null }];
}

export function markSent(queue: QueuedBill[], ref: string): QueuedBill[] {
  return queue.filter((q) => q.ref !== ref);
}

/** A network failure: try again later. */
export function markRetry(queue: QueuedBill[], ref: string, now: Date = new Date()): QueuedBill[] {
  return queue.map((q) => {
    if (q.ref !== ref) return q;
    const attempts = q.attempts + 1;
    const wait = BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)];
    return { ...q, attempts, nextTryAt: new Date(now.getTime() + wait * 1000).toISOString() };
  });
}

/** The server said no (e.g. older than 7 days): stop retrying and show staff. */
export function markStuck(queue: QueuedBill[], ref: string, reason: string): QueuedBill[] {
  return queue.map((q) => (q.ref === ref ? { ...q, stuck: reason } : q));
}

/** A new customer created on the server: later bills for them use the real id. */
export function setCustomerId(queue: QueuedBill[], ref: string, customerId: string): QueuedBill[] {
  return queue.map((q) => (q.ref === ref ? { ...q, newCustomer: null, bill: { ...q.bill, customerId } } : q));
}

/** Bills to send now, oldest first. `force` ignores the wait (staff tapped "Send now"). */
export function dueBills(queue: QueuedBill[], now: Date = new Date(), force = false): QueuedBill[] {
  return queue
    .filter((q) => !q.stuck && (force || !q.nextTryAt || new Date(q.nextTryAt).getTime() <= now.getTime()))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function pendingCount(queue: QueuedBill[]): { waiting: number; stuck: number } {
  return { waiting: queue.filter((q) => !q.stuck).length, stuck: queue.filter((q) => q.stuck).length };
}

/**
 * True when a failed call looks like "no internet" (the request never got an
 * answer) rather than the server refusing the bill.
 */
export function isNetworkFailure(err: unknown, online: boolean | undefined = undefined): boolean {
  if (online === false) return true;
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|offline|ERR_INTERNET|aborted/i.test(msg);
}

/**
 * A refusal that will pass later without changing the bill: logged out,
 * session expired, server not reachable properly. Keep waiting (staff are
 * asked to log in) instead of marking the bill as failed.
 */
export function isRetryableRefusal(message: string): boolean {
  return /part of a business|log ?in|sign ?in|not authori[sz]ed|session|jwt|not configured|try again|temporar/i.test(message);
}

export function parseQueue(raw: string | null): QueuedBill[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((q): q is QueuedBill => Boolean(q && typeof q.ref === "string" && q.bill && Array.isArray(q.bill.lines))) : [];
  } catch {
    return [];
  }
}

/**
 * A customer card built on the phone when the server can't be reached:
 * name and number only. Wallet and stamp rewards are hidden (the balance
 * isn't known offline); the visit still counts once the bill is sent.
 */
export function offlineCard(customer: { id: string; name: string; phone: string; gender?: "female" | "male" | "other" | null }, now: Date = new Date()): CounterCustomerCard {
  const at = now.toISOString();
  return {
    customer: {
      id: customer.id,
      business_id: "",
      name: customer.name,
      phone: customer.phone,
      status: "active",
      tags: [],
      notes: null,
      whatsapp_consent: false,
      consent_source: null,
      consent_at: null,
      opted_out_at: null,
      gender: customer.gender ?? null,
      stamp_count: 0,
      created_at: at,
      updated_at: at,
    },
    lastVisitAt: null,
    visitCount: 0,
    usualServices: [],
    preferredStaff: null,
    walletBalance: 0,
    walletNextExpiry: null,
    stampCount: 0,
    history: [],
    rhythm: null,
  } as CounterCustomerCard;
}

export const OFFLINE_NEW_CUSTOMER_PREFIX = "offline-new:";
