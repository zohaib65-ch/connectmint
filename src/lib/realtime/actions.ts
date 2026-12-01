"use server";

// Thin callers of the service layer for the real-time transport. No logic here.

import { api, ApiError } from "@/lib/api";
import type { RealtimeEvent } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

/** Mock mode: read the in-process simulated event log since a cursor. */
export async function pollRealtimeAction(
  campId: string,
  since: string | null,
): Promise<{ events: RealtimeEvent[]; cursor: string } | null> {
  try {
    return await api.realtimeEvents(await getSession(), campId, since);
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}

/** Real mode: a short-lived ticket for the backend's WebSocket. */
export async function realtimeTicketAction(campId: string): Promise<string | null> {
  try {
    return (await api.realtimeTicket(await getSession(), campId)).ticket;
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
