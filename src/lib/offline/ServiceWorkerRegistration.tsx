"use client";

import { useEffect } from "react";

/** Registers public/sw.js in production builds (dev reloads and service workers don't mix well). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
