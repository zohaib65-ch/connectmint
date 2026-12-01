import "server-only";
import { api, ApiError, type Session } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

/** Runs one service call and returns a Result so pages can render every state through PageState. */
export async function load<T>(run: (session: Session) => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await run(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** Several calls for one page; the first failure wins. */
export async function loadAll<T extends readonly unknown[]>(
  ...runs: { [K in keyof T]: (session: Session) => Promise<T[K]> }
): Promise<Result<T>> {
  return load((session) => Promise.all(runs.map((run) => run(session))) as unknown as Promise<T>);
}

export { api };
