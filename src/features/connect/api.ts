import "server-only";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { ConnectSide, RequestStatus } from "@/lib/api/domains/connect/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for the Connect Marketplace (M4 Batch 5). Each returns a Result so pages render
// PermissionDenied (403), not-found (404) or ErrorState from the problem.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    if (error instanceof z.ZodError) return { ok: false, problem: { status: 502, code: "contract_mismatch", title: "Unexpected response", detail: error.issues[0]?.message } };
    throw error;
  }
}

export const getConnectMarketplace = (side: ConnectSide, q: { q?: string; category?: string; area?: string; verified?: boolean }) => result(async () => api.connectMarketplace(await getSession(), side, q));
export const getConnectProvider = (side: ConnectSide, slug: string) => result(async () => api.connectProvider(await getSession(), side, slug));
export const getConnectRequests = (side: ConnectSide, status?: RequestStatus | "open") => result(async () => api.connectRequests(await getSession(), side, { status }));
export const getConnectRequest = (side: ConnectSide, id: string) => result(async () => api.connectRequest(await getSession(), side, id));
export const getConnectGrants = (side: ConnectSide) => result(async () => api.connectGrants(await getSession(), side));
export const getConnectModeration = (side: ConnectSide) => result(async () => api.connectModeration(await getSession(), side));
export const getConnectProfile = (businessId: string) => result(async () => api.connectProfile(await getSession(), businessId));
export const getConnectTransport = (side: ConnectSide) => result(async () => api.connectTransport(await getSession(), side));
