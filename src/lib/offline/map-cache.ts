"use client";

// Asks our service worker (public/sw.js) to keep the current published camp map images for offline use (MAP-01).
// The worker replaces its map cache with exactly these URLs, so an older version never lingers.

export function cacheMapImages(urls: string[]): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const list = urls.filter(Boolean);
  if (!list.length) return;
  navigator.serviceWorker.ready
    .then((reg) => reg.active?.postMessage({ type: "cm:cache-map", urls: list }))
    .catch(() => undefined);
}
