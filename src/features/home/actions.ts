"use server";

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import type { NoticeDetail, NoticeRsvpResult } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

const rsvpSchema = z.object({
  campId: z.string().min(1),
  noticeId: z.string().min(1),
  response: z.enum(["going", "not_going"]),
  idempotencyKey: z.string().min(8),
});

export type RsvpActionResult = { ok: true; data: NoticeRsvpResult } | { ok: false; problem: Problem; rsvp?: NoticeDetail["rsvp"] };

/** PUT …/notices/{noticeId}/rsvp. Never optimistic; on 409 returns the refetched RSVP state. */
export async function rsvpNoticeAction(input: unknown): Promise<RsvpActionResult> {
  const parsed = rsvpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: { status: 422, code: "validation_failed", title: "Choose Going or Not going." } };
  const { campId, noticeId, response, idempotencyKey } = parsed.data;
  const session = await getSession();
  try {
    return { ok: true, data: await api.rsvpNotice(session, campId, noticeId, response, idempotencyKey) };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.problem.status === 409) {
      const fresh = await api.noticeById(session, campId, noticeId).catch(() => null);
      return { ok: false, problem: error.problem, rsvp: fresh?.rsvp };
    }
    return { ok: false, problem: error.problem };
  }
}

/** POST …/notices/{noticeId}/read (silent). */
export async function markNoticeReadAction(campId: string, noticeId: string): Promise<void> {
  if (typeof campId !== "string" || typeof noticeId !== "string") return;
  await api.markNoticeRead(await getSession(), campId, noticeId).catch(() => undefined);
}

/** POST …/me/welcome-checklist/dismiss (Home "Hide checklist"). */
export async function dismissWelcomeChecklistAction(campId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    await api.dismissWelcomeChecklist(await getSession(), campId);
    return { ok: true };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { ok: false, message: error.problem.detail ?? "We couldn't hide the checklist. Try again." };
  }
}
