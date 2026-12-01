import "server-only";
import { api, ApiError } from "@/lib/api";
import type { ExploreFeed } from "@/lib/api/domains/calendar/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

/** GET /camps/{campId}/explore */
export async function getExplore(campId: string): Promise<Result<ExploreFeed>> {
  try {
    return { ok: true, data: await api.explore(await getSession(), campId) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}
