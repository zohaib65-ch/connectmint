import "server-only";
import { api, ApiError } from "@/lib/api";
import type { CollabMintApi, Session } from "@/lib/api/contract";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server loaders for the admin, delegation, coordinator and billing screens (batch 10). Each returns a Result so
// the page renders PageState (403 PermissionDenied, 404 tenant denial, 423 PlanGate, other ErrorState).

type Rest<F> = F extends (s: Session, ...args: infer A) => unknown ? A : never;
type Data<F> = F extends (...args: never[]) => Promise<infer R> ? R : never;

export async function load<N extends keyof CollabMintApi>(name: N, ...args: Rest<CollabMintApi[N]>): Promise<Result<Data<CollabMintApi[N]>>> {
  const s = await getSession();
  try {
    const fn = api[name] as unknown as (s: Session, ...a: unknown[]) => Promise<Data<CollabMintApi[N]>>;
    return { ok: true, data: await fn.call(api, s, ...args) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** Loads several at once; the first failure wins. */
export async function loadAll<T extends Record<string, Promise<Result<unknown>>>>(
  parts: T,
): Promise<Result<{ [K in keyof T]: T[K] extends Promise<Result<infer D>> ? D : never }>> {
  const keys = Object.keys(parts);
  const values = await Promise.all(Object.values(parts));
  const failed = values.find((v) => !v.ok);
  if (failed && !failed.ok) return failed;
  return { ok: true, data: Object.fromEntries(keys.map((k, i) => [k, (values[i] as { data: unknown }).data])) as never };
}

/** Verified adult residents who can hold a delegation (ADM-14 picker, ADM-15 transfer). */
export async function eligiblePeople(campId: string): Promise<Result<{ id: string; name: string; house?: string }[]>> {
  const out: { id: string; name: string; house?: string }[] = [];
  for (let page = 1; page <= 15; page++) {
    const r = await load("adminUsers", campId, { eligibleFor: "delegation", status: "active", page });
    if (!r.ok) return r;
    out.push(...r.data.items.map((u) => ({ id: u.id, name: u.name, house: u.house })));
    if (out.length >= r.data.total || !r.data.items.length) break;
  }
  return { ok: true, data: out };
}
