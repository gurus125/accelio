"use client";

import * as React from "react";
import { counterCustomerIndex } from "@/lib/counter/actions";
import { EMPTY_INDEX, mergeCustomers, needsFullRefresh, parseIndex, removeCustomer, type LocalCustomer, type LocalIndex } from "@/lib/counter/local-search";

const keyFor = (businessId: string) => `accelio.customers.v1.${businessId}`;

function read(businessId: string): LocalIndex {
  try {
    return parseIndex(window.localStorage.getItem(keyFor(businessId)));
  } catch {
    return EMPTY_INDEX;
  }
}

function write(businessId: string, index: LocalIndex) {
  try {
    window.localStorage.setItem(keyFor(businessId), JSON.stringify(index));
  } catch {
    // Storage full or blocked (private mode): search falls back to the server.
  }
}

/**
 * The salon's customer list on this phone, for instant search. Loads what's
 * stored, then fetches only what changed (everything once a day). `ready` is
 * false until there's a list to search; the counter asks the server until then.
 */
export function useLocalCustomers(businessId: string | null) {
  const [index, setIndex] = React.useState<LocalIndex>(EMPTY_INDEX);
  const [ready, setReady] = React.useState(false);
  const indexRef = React.useRef(index);
  indexRef.current = index;

  const sync = React.useCallback(async () => {
    if (!businessId) return;
    const current = indexRef.current;
    const full = needsFullRefresh(current);
    const r = await counterCustomerIndex(full ? null : current.syncedAt).catch(() => null);
    if (!r || r.error !== undefined) return;
    const next: LocalIndex = r.full
      ? { customers: r.customers, syncedAt: r.syncedAt, fullAt: r.syncedAt }
      : { ...current, customers: mergeCustomers(current.customers, r.customers), syncedAt: r.syncedAt };
    setIndex(next);
    setReady(true);
    write(businessId, next);
  }, [businessId]);

  React.useEffect(() => {
    if (!businessId) return;
    const stored = read(businessId);
    setIndex(stored);
    if (stored.fullAt) setReady(true);
    void sync();
    // Pick up customers added on other phones every few minutes, and when the app comes back to the front.
    const timer = window.setInterval(() => void sync(), 5 * 60_000);
    const onVisible = () => document.visibilityState === "visible" && void sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [businessId, sync]);

  /** A customer just added (or changed) on this phone. */
  const upsert = React.useCallback(
    (c: LocalCustomer) => {
      if (!businessId) return;
      setIndex((prev) => {
        const next = { ...prev, customers: mergeCustomers(prev.customers, [c]) };
        write(businessId, next);
        return next;
      });
    },
    [businessId]
  );

  /** A customer that no longer exists (deleted on another phone). */
  const forget = React.useCallback(
    (id: string) => {
      if (!businessId) return;
      setIndex((prev) => {
        const next = { ...prev, customers: removeCustomer(prev.customers, id) };
        write(businessId, next);
        return next;
      });
    },
    [businessId]
  );

  return { customers: index.customers, ready, upsert, forget, sync };
}
