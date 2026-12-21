import "server-only";
import { api, ApiError } from "@/lib/api";
import type { NotifySide } from "@/lib/api/domains/notify/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for the shared notification module (M4 Batch 6), used by all three apps.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const getNotifyInbox = (side: NotifySide, filter: "all" | "unread" | "urgent") => result(async () => api.notifyInbox(await getSession(), side, filter));
export const getNotifySettings = (side: NotifySide) =>
  result(async () => {
    const s = await getSession();
    const [prefs, devices] = await Promise.all([api.notifyPrefs(s, side), api.notifyDevices(s)]);
    return { prefs, devices };
  });
export const getNotifyAdmin = (side: NotifySide) => result(async () => api.notifyAdmin(await getSession(), side));
export const getNotifyAutomations = (side: NotifySide) => result(async () => api.notifyAutomations(await getSession(), side));
