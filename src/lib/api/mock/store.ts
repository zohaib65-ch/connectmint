// In-memory store for the mock adapter. Lives on globalThis so hot reloads keep it; "Reset demo data" rebuilds it.
// Server-only: the store is never sent to the browser.

import "server-only";
import type { RealtimeEvent } from "../types";
import { buses, busRoutes, busTerm, rides, shifts } from "@/demo-data/bus";
import {
  committees,
  events,
  groups,
  maintenanceRequests,
  meetings,
  notices,
  notifications,
  staffTasks,
  wallPosts,
} from "@/demo-data/community";
import { camps, households, people } from "@/demo-data/people";

/** Bump when the store's shape changes; an older in-memory store is rebuilt instead of crashing pages. */
// Bump when demo seed accounts or other core seed data change so dev hot reloads
// rebuild the globalThis store and expose the current demo credentials.
const STORE_VERSION = 11;

function build() {
  const clone = <T>(v: T): T => structuredClone(v);
  return {
    version: STORE_VERSION,
    createdAt: Date.now(),
    camps: clone(camps),
    households: clone(households),
    people: clone(people),
    committees: clone(committees),
    events: clone(events),
    meetings: clone(meetings),
    groups: clone(groups),
    wallPosts: clone(wallPosts),
    notices: clone(notices),
    maintenanceRequests: clone(maintenanceRequests),
    staffTasks: clone(staffTasks),
    notifications: clone(notifications),
    busTerm: clone(busTerm),
    busRoutes: clone(busRoutes),
    buses: clone(buses),
    rides: clone(rides),
    shifts: clone(shifts),
    /** notificationId → user ids who read it */
    readBy: new Map<string, Set<string>>(),
    /** Append-only event log per camp, polled by the mock real-time transport. */
    eventLog: new Map<string, RealtimeEvent[]>(),
    /** Emitted bus status keys so the timer-driven progression emits each step once. */
    emittedStatus: new Set<string>(),
    uploads: new Map<
      string,
      {
        campId: string;
        fileName: string;
        contentType: string;
        size: number;
        received: number;
        status: "pending" | "ready" | "rejected";
        dataUrl?: string;
        sha256?: string;
      }
    >(),
    /** Idempotency-Key → serialized response (replays return the original result). */
    idempotency: new Map<string, unknown>(),
    sequence: 0,
  };
}

export type MockStore = ReturnType<typeof build>;

const g = globalThis as unknown as { __collabmintMockStore?: MockStore };

export function store(): MockStore {
  if (g.__collabmintMockStore?.version !== STORE_VERSION) g.__collabmintMockStore = build();
  return g.__collabmintMockStore;
}

export function resetStore(): void {
  g.__collabmintMockStore = build();
}

export function emit(campId: string, event: Omit<RealtimeEvent, "id" | "version">): RealtimeEvent {
  const s = store();
  s.sequence += 1;
  const full: RealtimeEvent = { ...event, id: String(s.sequence).padStart(8, "0"), version: s.sequence };
  const log = s.eventLog.get(campId) ?? [];
  log.push(full);
  if (log.length > 500) log.splice(0, log.length - 500);
  s.eventLog.set(campId, log);
  return full;
}
