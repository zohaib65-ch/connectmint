// ConnectMint service worker (no library): Cache API for readable-offline pages, network-first.
// Only GET navigations and RSC payloads for the allowlisted sections are cached. Child data, finance, admin and
// every mutation are never cached. The outbox for queued writes lives in IndexedDB (src/lib/offline/outbox.ts).

const VERSION = "v1";
const SHELL_CACHE = `cm-shell-${VERSION}`;
const PAGE_CACHE = `cm-pages-${VERSION}`;
const OFFLINE_URL = "/offline";
const TIMEOUT_MS = 3000;

// Readable offline (docs/README.md § Offline). Directory pages carry no child details by design.
const CACHEABLE = [/^\/c\/[^/]+\/(home|calendar|guide|directory|bus|messages|home-connect|staff|map)(\/|$)/, /^\/offline$/];
const NEVER = [/\/children(\/|$)/, /\/finance(\/|$)/, /\/admin(\/|$)/, /^\/api\//];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll([OFFLINE_URL])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL_CACHE, PAGE_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  // Sent on sign-out: forget every cached page for the previous user.
  if (event.data === "cm:clear") event.waitUntil(caches.delete(PAGE_CACHE));
});

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.some((r) => r.test(url.pathname))) return;
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      const copy = res.clone();
      caches.open(SHELL_CACHE).then((c) => c.put(request, copy));
      return res;
    })));
    return;
  }
  if (!CACHEABLE.some((r) => r.test(url.pathname))) return;
  event.respondWith(
    withTimeout(fetch(request), TIMEOUT_MS)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(PAGE_CACHE).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(request)) || (request.mode === "navigate" ? caches.match(OFFLINE_URL) : Response.error())),
  );
});
