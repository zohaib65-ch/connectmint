"use server";

// Security actions (M4 Batch 6): two-step verification and signed file links.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { safeAuthNext } from "@/features/auth/lib/next";
import { routeAfterSignIn } from "@/features/auth/lib/routing";

type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

async function run<T>(call: () => Promise<T>, revalidate = true): Promise<ActionResult<T>> {
  try {
    const data = await call();
    if (revalidate) revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    if (e instanceof z.ZodError)
      return { ok: false, problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", errors: e.issues.map((i) => ({ field: "code", code: i.code, message: i.message })) } };
    throw e;
  }
}

const code = z.string().trim().min(6, "Enter the 6-digit code.").max(12);

export async function startMfaSetupAction() {
  return run(async () => api.startMfaSetup(await getSession()), false);
}
export async function confirmMfaSetupAction(input: unknown) {
  return run(async () => api.confirmMfaSetup(await getSession(), z.object({ code }).parse(input).code));
}
export async function regenerateBackupCodesAction(input: unknown) {
  return run(async () => api.regenerateMfaBackupCodes(await getSession(), z.object({ code }).parse(input).code));
}
export async function disableMfaAction(input: unknown) {
  return run(async () => api.disableMfa(await getSession(), z.object({ code }).parse(input).code));
}
/** The step after a password sign-in: verify, then go where sign-in would have gone. */
export async function verifyMfaAction(input: unknown) {
  return run(async () => {
    const v = z.object({ code, next: z.string().max(500).nullable() }).parse(input);
    const s = await getSession();
    const r = await api.verifyMfaChallenge(s, v.code);
    return { ...r, to: await routeAfterSignIn(s, safeAuthNext(v.next)) };
  }, false);
}
export async function signFileAction(input: unknown) {
  return run(async () => api.signFileUrl(await getSession(), z.object({ url: z.string().min(1).max(2000) }).parse(input).url), false);
}
