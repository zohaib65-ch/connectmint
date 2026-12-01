import "server-only";
import { api, ApiError } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import type { NotificationPage } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

export type NotificationFilter = "all" | "unread" | "urgent";

/** GET /camps/{campId}/notifications?filter= */
export async function getNotifications(campId: string, filter: NotificationFilter): Promise<Result<NotificationPage>> {
  try {
    return { ok: true, data: await api.notifications(await getSession(), campId, filter) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}
