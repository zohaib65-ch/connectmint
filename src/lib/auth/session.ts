// Session cookies, server-only. The session token lives in an httpOnly cookie and never reaches client JS.

import "server-only";
import { cookies } from "next/headers";
import type { Session } from "@/lib/api";

export const SESSION_COOKIE = "cm_session";
export const LAST_CAMP_COOKIE = "cm_last_camp";

const secure = process.env.NODE_ENV === "production";

export async function getSession(): Promise<Session> {
  return { token: (await cookies()).get(SESSION_COOKIE)?.value ?? null };
}

export async function setSession(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(LAST_CAMP_COOKIE);
}

/** Remembered so "/" can reopen the last camp. Not sensitive: a slug the user is a member of. */
export async function rememberCamp(slug: string): Promise<void> {
  (await cookies()).set(LAST_CAMP_COOKIE, slug, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 180 });
}

/** Only allow same-site relative paths as post-login destinations. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
