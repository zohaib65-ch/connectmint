import "server-only";
import { api, ApiError, type Session } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

/** Calls the service layer and returns a Result so pages can render every state through PageState. */
export async function load<T>(run: (session: Session) => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await run(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const getSetupState = (campId: string) => load((s) => api.setupState(s, campId));
export const getPlans = () => load((s) => api.plans(s));
