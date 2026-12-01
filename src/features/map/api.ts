import "server-only";
import { api, ApiError } from "@/lib/api";
import type { CampMap, MapVersion } from "@/lib/api/domains/map/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

async function result<T>(call: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** GET /camps/{campId}/map (MAP-01). */
export async function getCampMap(campId: string): Promise<Result<CampMap | null>> {
  const s = await getSession();
  return result(async () => (await api.campMap(s, campId)).map);
}

/** GET /camps/{campId}/map/versions (ADM-09). */
export async function getMapVersions(campId: string): Promise<Result<MapVersion[]>> {
  const s = await getSession();
  return result(async () => (await api.mapVersions(s, campId)).items);
}
