import "server-only";
import { api, ApiError } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import type { MfaStatus } from "@/lib/api/domains/security/types";
import { getSession } from "@/lib/auth/session";

export async function getMfaStatus(): Promise<Result<MfaStatus>> {
  try {
    return { ok: true, data: await api.mfaStatus(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}
