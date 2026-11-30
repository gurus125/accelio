"use client";

import * as React from "react";

/** Registers /sw.js (production only) so the counter opens without internet. */
export function ServiceWorkerRegister() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}

/** On log out: forget the stored counter page and this phone's customer list. */
export async function clearOfflineData(): Promise<void> {
  try {
    navigator.serviceWorker?.controller?.postMessage("clear-pages");
    if ("caches" in window) await caches.delete("accelio-pages-v1");
  } catch {
    // nothing stored
  }
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      // Bills still waiting (accelio.billqueue.*) are kept so nothing is lost; they send after the next log in.
      if (key && key.startsWith("accelio.customers.")) window.localStorage.removeItem(key);
    }
  } catch {
    // storage blocked
  }
}
