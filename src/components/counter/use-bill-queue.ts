"use client";

import * as React from "react";
import { createCounterCustomer, finishBill, saveBill, sendBillOnWhatsApp } from "@/lib/counter/actions";
import { dueBills, enqueue, isNetworkFailure, isRetryableRefusal, markRetry, markSent, markStuck, parseQueue, pendingCount, setCustomerId, type QueuedBill } from "@/lib/counter/offline-queue";

const keyFor = (businessId: string) => `accelio.billqueue.v1.${businessId}`;

function read(businessId: string): QueuedBill[] {
  try {
    return parseQueue(window.localStorage.getItem(keyFor(businessId)));
  } catch {
    return [];
  }
}

function write(businessId: string, queue: QueuedBill[]): boolean {
  try {
    window.localStorage.setItem(keyFor(businessId), JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

/** Whether the phone thinks it's online (updates on the browser's online/offline events). */
export function useOnline(): boolean {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

/**
 * Bills waiting on this phone. Sends them when the internet comes back,
 * every 30 seconds while any are waiting, and when staff tap "Send now".
 * One at a time, oldest first; a bill sent twice is still one bill.
 */
export function useBillQueue(businessId: string | null, options: { sendWhatsAppBills: boolean }) {
  const [queue, setQueue] = React.useState<QueuedBill[]>([]);
  const [sending, setSending] = React.useState(false);
  const [needsLogin, setNeedsLogin] = React.useState(false);
  const queueRef = React.useRef(queue);
  const busy = React.useRef(false);
  const online = useOnline();

  const update = React.useCallback(
    (fn: (q: QueuedBill[]) => QueuedBill[]) => {
      if (!businessId) return;
      // Always start from what's stored: another tab may have changed it.
      const next = fn(read(businessId));
      write(businessId, next);
      queueRef.current = next;
      setQueue(next);
    },
    [businessId]
  );

  React.useEffect(() => {
    if (!businessId) return;
    const q = read(businessId);
    queueRef.current = q;
    setQueue(q);
  }, [businessId]);

  const flush = React.useCallback(
    async (force = false) => {
      if (!businessId || busy.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false && !force) return;
      busy.current = true;
      setSending(true);
      try {
        for (const item of dueBills(read(businessId), new Date(), force)) {
          let customerId = item.bill.customerId;
          try {
            if (item.newCustomer) {
              const c = await createCounterCustomer(item.newCustomer);
              if (c.error !== undefined) {
                const reason = c.error;
                if (isRetryableRefusal(reason)) {
                  setNeedsLogin(/part of a business|log ?in|session|jwt|authori/i.test(reason));
                  update((q) => markRetry(q, item.ref));
                  break;
                }
                update((q) => markStuck(q, item.ref, reason));
                continue;
              }
              customerId = c.customerId;
              update((q) => setCustomerId(q, item.ref, c.customerId));
            }
            const r = await saveBill({ ...item.bill, customerId });
            if (r.error !== undefined) {
              const reason = r.error;
              if (isRetryableRefusal(reason)) {
                setNeedsLogin(/part of a business|log ?in|session|jwt|authori/i.test(reason));
                update((q) => markRetry(q, item.ref));
                break;
              }
              update((q) => markStuck(q, item.ref, reason));
              continue;
            }
            setNeedsLogin(false);
            update((q) => markSent(q, item.ref));
            void finishBill(r.bill.id).catch(() => undefined);
            if (options.sendWhatsAppBills && r.bill.customer_id) void sendBillOnWhatsApp(r.bill.id).catch(() => undefined);
          } catch (err) {
            if (isNetworkFailure(err, navigator.onLine)) {
              update((q) => markRetry(q, item.ref));
              break; // still offline: stop here, try again later
            }
            update((q) => markRetry(q, item.ref));
          }
        }
      } finally {
        busy.current = false;
        setSending(false);
      }
    },
    [businessId, options.sendWhatsAppBills, update]
  );

  // Send when the internet comes back, and every 30 s while bills are waiting.
  React.useEffect(() => {
    if (!businessId) return;
    if (online) void flush();
    const timer = window.setInterval(() => {
      if (queueRef.current.some((q) => !q.stuck)) void flush();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [businessId, online, flush]);

  const add = React.useCallback((item: Omit<QueuedBill, "attempts" | "nextTryAt" | "stuck">): boolean => {
    if (!businessId) return false;
    const next = enqueue(read(businessId), item);
    if (!write(businessId, next)) return false;
    queueRef.current = next;
    setQueue(next);
    return true;
  }, [businessId]);

  const remove = React.useCallback((ref: string) => update((q) => markSent(q, ref)), [update]);

  return { queue, ...pendingCount(queue), online, sending, needsLogin, add, flush, remove };
}
