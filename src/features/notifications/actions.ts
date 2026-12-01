"use server";

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import type { NotificationPage } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

type R<T> = { ok: true; data: T } | { ok: false; problem: Problem };

async function run<T>(fn: () => Promise<T>): Promise<R<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const bad: Problem = { status: 422, code: "validation_failed", title: "Check the request" };

const readSchema = z.object({ campId: z.string().min(1), ids: z.union([z.literal("all"), z.array(z.string().min(1)).min(1)]) });
/** POST …/notifications/read */
export async function markNotificationsReadAction(input: unknown): Promise<R<{ unreadCount: number }>> {
  const p = readSchema.safeParse(input);
  if (!p.success) return { ok: false, problem: bad };
  return run(async () => api.markNotificationsRead(await getSession(), p.data.campId, p.data.ids));
}

const pageSchema = z.object({ campId: z.string().min(1), filter: z.enum(["all", "unread", "urgent"]), cursor: z.string().nullable() });
/** GET …/notifications?cursor= (Load more and the real-time refetch). */
export async function loadNotificationsAction(input: unknown): Promise<R<NotificationPage>> {
  const p = pageSchema.safeParse(input);
  if (!p.success) return { ok: false, problem: bad };
  return run(async () => api.notifications(await getSession(), p.data.campId, p.data.filter, p.data.cursor));
}

const muteSchema = z.object({
  campId: z.string().min(1),
  notificationId: z.string().min(1),
  duration: z.enum(["8h", "1w", "forever"], { message: "Choose how long to mute." }),
});
/** POST …/me/mutes */
export async function muteNotificationsAction(input: unknown): Promise<R<{ label: string; until: string | null }>> {
  const p = muteSchema.safeParse(input);
  if (!p.success)
    return { ok: false, problem: { ...bad, errors: [{ field: "duration", code: "required", message: "Choose how long to mute." }] } };
  const { campId, ...rest } = p.data;
  return run(async () => api.muteNotifications(await getSession(), campId, rest));
}
