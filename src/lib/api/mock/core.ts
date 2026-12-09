// Shared helpers for the mock adapter and the domain mocks in src/lib/api/domains/*/mock.ts. Server-only.

import "server-only";
import { connection } from "next/server";
import type { Session } from "../contract";
import { notFound, unauthenticated } from "../errors";
import { deriveAccess } from "./derive";
import { store } from "./store";
import { isBlocked } from "./overrides";

/** connection() throws outside a request (Vitest); there is nothing to mark then. */
export async function requestTime() {
  try {
    await connection();
  } catch {
    // not in a request
  }
}

/** 300–800ms like a real network call. connection() marks the read as request-time, as real fetches are. */
export async function delay(): Promise<void> {
  if (process.env.NODE_ENV === "test") return;
  await requestTime();
  await new Promise((r) => setTimeout(r, 300 + Math.random() * 500));
}

/** Mock session tokens are opaque to the UI; only this adapter reads them. Not used in real mode. */
export const tokenFor = (personId: string) => `mock.${personId}`;

export function personFrom(session: Session) {
  const id = session.token?.startsWith("mock.") ? session.token.slice(5) : null;
  const person = id ? store().people.find((p) => p.id === id) : undefined;
  if (!person) throw unauthenticated();
  return person;
}

export function memberCamp(session: Session, campId: string) {
  const person = personFrom(session);
  const camp = store().camps.find((c) => c.id === campId);
  // Same 404 whether the camp doesn't exist or the caller isn't a member (tenant isolation, tests 1 and 15).
  // A membership still waiting for verification can't open the camp yet, so it answers the same way.
  if (!camp || !person.memberships.some((m) => m.campId === campId && m.status !== "pending_verification")) throw notFound();
  // ADM-02 suspension and ADM-04 deactivation sign the member out of this camp at once (batch 10).
  if (isBlocked(campId, person.id)) throw notFound();
  return { person, camp };
}

/** The caller's derived access in a camp (roles, permissions, scopes). */
export function accessIn(session: Session, campId: string) {
  const { person, camp } = memberCamp(session, campId);
  return { person, camp, access: deriveAccess(camp, person) };
}

const registry = globalThis as unknown as { __collabmintDomainStores?: Map<string, { value: unknown; build: () => unknown }> };

/**
 * A domain's own in-memory state, kept on globalThis like the core store and rebuilt by "Reset demo data".
 * Usage: `const db = defineDomainStore("directory", () => ({ privacy: new Map() }))` then `db()` to read it.
 */
export function defineDomainStore<T>(name: string, build: () => T): () => T {
  registry.__collabmintDomainStores ??= new Map();
  const stores = registry.__collabmintDomainStores;
  return () => {
    let entry = stores.get(name);
    // After a hot reload (or a rename/shape change) the builder is a new function: drop the old state
    // instead of serving a shape the new code can't read.
    if (!entry || entry.build !== build) {
      entry = { value: build(), build };
      stores.set(name, entry);
    }
    return entry.value as T;
  };
}

export function resetAllDomainStores(): void {
  const stores = registry.__collabmintDomainStores;
  if (!stores) return;
  for (const [name, entry] of stores) stores.set(name, { value: entry.build(), build: entry.build });
}
