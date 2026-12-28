/*
 * Accelio service worker: lets the billing counter open with no internet.
 *  - App files (/_next/static/…) never change once built: kept and reused.
 *  - The counter page (/counter) is fetched fresh when online and the last
 *    copy is kept, so it still opens when the internet is down.
 * Nothing else is stored. Saving bills offline is handled by the page
 * itself (bills wait on the phone and are sent when back online).
 */
const VERSION = "v1";
const STATIC_CACHE = `accelio-static-${VERSION}`;
const PAGE_CACHE = `accelio-pages-${VERSION}`;
const OFFLINE_PAGES = ["/counter"];
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) if (key.startsWith("accelio-") && !keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  // Sent on log out: forget the stored counter page.
  if (event.data === "clear-pages") event.waitUntil(caches.delete(PAGE_CACHE));
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e))
    );
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })()
    );
    return;
  }

  const isPage = req.mode === "navigate" && OFFLINE_PAGES.includes(url.pathname) && (!url.search || url.search === "?source=home-screen");
  if (isPage) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGE_CACHE);
        try {
          const res = await withTimeout(fetch(req), PAGE_TIMEOUT_MS);
          // Only keep a real counter page (not a login redirect).
          if (res.ok && !res.redirected) cache.put(url.pathname, res.clone());
          return res;
        } catch (err) {
          const hit = await cache.match(url.pathname);
          if (hit) return hit;
          throw err;
        }
      })()
    );
  }
});
