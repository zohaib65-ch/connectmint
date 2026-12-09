import "server-only";
import type { Session } from "../contract";
import { request } from "./core";

// Small helpers shared by the HTTP adapters of the Facilities, School, Documents, Rewards, Marketplace and Feedback
// domains: query strings, ETags and the verbs the core helpers don't cover (If-Match on POST/DELETE, a caller key).

export const etag = (version: number) => `"${version}"`;

export function qs(params: Record<string, string | number | boolean | string[] | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(`${k}[]`, x));
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const enc = encodeURIComponent;

/** Any write: `version` becomes If-Match, `key` the Idempotency-Key the screen generated. */
export const send = <T>(s: Session, method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, o: { version?: number; key?: string } = {}) =>
  request<T>(s, method, path, body, o.version !== undefined ? etag(o.version) : undefined, o.key).then((r) => r.data);
