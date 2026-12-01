"use client";

// Everything this device keeps for the signed-in user, cleared on every sign-out (AUTH rule 5):
// the offline outbox, cached pages and the saved join code.

import { clearOutbox } from "./outbox";

export async function clearLocalData(): Promise<void> {
  await clearOutbox().catch(() => undefined);
  try {
    sessionStorage.removeItem("cm_join_code");
  } catch {
    // storage blocked: nothing saved
  }
  if (typeof window !== "undefined" && "caches" in window) {
    const keys = await caches.keys().catch(() => [] as string[]);
    await Promise.all(keys.map((k) => caches.delete(k)));
  }
}
