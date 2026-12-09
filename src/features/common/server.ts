import "server-only";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import type { Problem, Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Shared by the Facilities, School, Documents, Rewards, Marketplace and Feedback feature layers: loaders return a
// Result so pages render PermissionDenied / PlanGate / ErrorState from the problem, and Server Actions validate their
// input with zod before calling the service layer.

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

export type Session = Awaited<ReturnType<typeof getSession>>;

/** Loader wrapper: the service call's data, or its problem. Non-API errors still throw (error.tsx). */
export async function load<T>(fn: (s: Session) => Promise<T>): Promise<Result<T>> {
  const s = await getSession();
  try {
    return { ok: true, data: await fn(s) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** Server Action wrapper: zod first (422 with field errors), then the service call. */
export async function runAction<S extends z.ZodType, T>(schema: S, input: unknown, fn: (d: z.infer<S>, s: Session) => Promise<T>): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "Check the highlighted fields",
        errors: parsed.error.issues.map((i) => ({ field: i.path.map(String).join("."), code: i.code, message: i.message })),
      },
    };
  const session = await getSession();
  try {
    return { ok: true, data: await fn(parsed.data, session) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    return { ok: false, problem: { status: 500, code: "server_error", title: "We couldn't save that", detail: "The server didn't answer. Try again." } };
  }
}

export const zId = z.string().min(1).max(120);
export const zKey = z.string().min(8).max(80);
export const zVer = z.number().int().min(0);
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
export const zTime = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");
export const zCamp = z.object({ campId: zId });
