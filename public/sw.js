// ConnectMint service worker (no library): Cache API for readable-offline pages, network-first.
// Only GET navigations and RSC payloads for the allowlisted sections are cached. Child data, finance, admin and
// every mutation are never cached. The outbox for queued writes lives in IndexedDB (src/lib/offline/outbox.ts).

const VERSION = "v1";
const SHELL_CACHE = `cm-shell-${VERSION}`;
const PAGE_CACHE = `cm-pages-${VERSION}`;
// The current published camp map image(s) and PDF preview pages (MAP-01, readable offline). Replaced, not appended,
// each time MAP-01 loads, so an older version is never served under a new one.
const MAP_CACHE = `cm-map-${VERSION}`;
const MAP_ASSET = [/^\/mock\/maps\//, /\/camps\/[^/]+\/map\/versions\/[^/]+\/image$/];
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
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL_CACHE, PAGE_CACHE, MAP_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  // Sent on sign-out: forget every cached page for the previous user.
  if (event.data === "cm:clear") event.waitUntil(Promise.all([caches.delete(PAGE_CACHE), caches.delete(MAP_CACHE)]));
  // Sent by MAP-01: keep exactly these map image URLs (same origin or the API, with the session cookie).
  if (event.data && event.data.type === "cm:cache-map" && Array.isArray(event.data.urls)) {
    const urls = event.data.urls.filter((u) => typeof u === "string").slice(0, 20);
    event.waitUntil(
      caches.delete(MAP_CACHE).then(() =>
        caches.open(MAP_CACHE).then((cache) =>
          Promise.all(
            urls.map((u) => {
              const req = new Request(new URL(u, self.location.origin).href, { credentials: "include" });
              return fetch(req).then((res) => (res.ok ? cache.put(req.url, res) : undefined)).catch(() => undefined);
            }),
          ),
        ),
      ),
    );
  }
});

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (MAP_ASSET.some((r) => r.test(url.pathname))) {
    // Map images: network first, then the saved copy of the current published map.
    event.respondWith(
      withTimeout(fetch(request), TIMEOUT_MS).catch(async () => (await caches.match(url.href, { cacheName: MAP_CACHE, ignoreSearch: false })) || Response.error()),
    );
    return;
  }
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
