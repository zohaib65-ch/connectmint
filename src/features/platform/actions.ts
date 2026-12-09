"use server";

// Server Actions for the platform console (PLT-01…06). Same thin caller as the admin one; the service layer checks
// that the caller is platform staff (others get 404).

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { CollabMintApi, Session } from "@/lib/api/contract";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; problem: Problem };

const allowed = ["setTenantStatus", "setEntitlementOverride", "supportTicket", "updateSupportTicket"] as const satisfies readonly (keyof CollabMintApi)[];
type Name = (typeof allowed)[number];
type Rest<F> = F extends (s: Session, ...args: infer A) => unknown ? A : never;
type Data<F> = F extends (...args: never[]) => Promise<infer R> ? R : never;
const input = z.object({ name: z.enum(allowed), args: z.array(z.unknown()).max(5) });

export async function platformAction<N extends Name>(name: N, ...args: Rest<CollabMintApi[N]>): Promise<ActionResult<Data<CollabMintApi[N]>>> {
  const parsed = input.safeParse({ name, args });
  if (!parsed.success) return { ok: false, problem: { status: 400, code: "bad_request", title: "Bad request" } };
  try {
    const fn = api[parsed.data.name] as unknown as (s: Session, ...a: unknown[]) => Promise<Data<CollabMintApi[N]>>;
    return { ok: true, data: await fn.call(api, await getSession(), ...parsed.data.args) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}
