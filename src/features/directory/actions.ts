"use server";

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const ids = z.object({ campId: z.string().min(1).max(64), personId: z.string().min(1).max(64) });

function invalid(issues: z.core.$ZodIssue[]): ActionResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      errors: issues.map((i) => ({ field: String(i.path[0] ?? ""), code: i.code, message: i.message })),
    },
  };
}

async function call<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const introInput = ids.extend({ note: z.string().trim().min(10).max(300) });

/** POST /camps/{campId}/introductions */
export async function requestIntroductionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = introInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { campId, personId, note } = parsed.data;
  const session = await getSession();
  return call(() => api.requestIntroduction(session, campId, { toPersonId: personId, note }));
}

const inviteInput = ids.extend({
  targetType: z.enum(["group", "committee", "event"]),
  targetId: z.string().min(1).max(64),
  note: z.string().trim().max(300).optional(),
});

/** POST /camps/{campId}/directory/people/{personId}/invites */
export async function inviteAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = inviteInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { campId, personId, targetType, targetId, note } = parsed.data;
  const session = await getSession();
  return call(() => api.directoryInvite(session, campId, personId, { targetType, targetId, note: note || undefined }));
}

const childrenInput = z.object({ campId: z.string().min(1).max(64), householdId: z.string().min(1).max(64) });

/**
 * GET /camps/{campId}/households/{householdId}/children, called from the client only when the household says
 * `viewer.canViewChildren` and the device is online. A Server Action (POST) is never stored by our service worker
 * or the page cache, so child names never reach a cached directory page. Never log this payload.
 */
export async function loadChildrenAction(input: unknown): Promise<ActionResult<{ id: string; firstName: string; age?: number }[]>> {
  const parsed = childrenInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const session = await getSession();
  return call(async () => (await api.directoryHouseholdChildren(session, parsed.data.campId, parsed.data.householdId)).items);
}

/** DELETE /camps/{campId}/me/blocks/{personId} (the shared camp block list). */
export async function unblockPersonAction(input: unknown): Promise<ActionResult<undefined>> {
  const parsed = ids.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const session = await getSession();
  return call(async () => {
    await api.unblockPerson(session, parsed.data.campId, parsed.data.personId);
    return undefined;
  });
}
