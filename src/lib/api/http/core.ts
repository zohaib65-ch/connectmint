// Shared request helpers for the HTTP adapter and the domain adapters in src/lib/api/domains/*/http.ts.

import "server-only";
import type { Session } from "../contract";
import { ApiError } from "../errors";
import { isProblem } from "../problem";

export const SESSION_COOKIE = "cm_session";

function baseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw new Error("NEXT_PUBLIC_API_URL is not set. Set it, or use NEXT_PUBLIC_API_MODE=mock.");
  return url.replace(/\/$/, "");
}

export async function request<T>(
  session: Session | null,
  method: string,
  path: string,
  body?: unknown,
  ifMatch?: string,
  /** Reuse a caller's key (offline outbox replays); a fresh one is generated otherwise. */
  idempotencyKey?: string,
): Promise<{ data: T; response: Response }> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (session?.token) headers.cookie = `${SESSION_COOKIE}=${session.token}`;
  if (ifMatch) headers["if-match"] = ifMatch;
  if (method !== "GET") headers["idempotency-key"] = idempotencyKey ?? crypto.randomUUID();
  const response = await fetch(`${baseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (response.status === 204) return { data: undefined as T, response };
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    if (isProblem(json) && Number.isFinite(retryAfter) && retryAfter > 0) {
      json.current = { ...(typeof json.current === "object" && json.current ? json.current : {}), retryAfter };
    }
    throw new ApiError(
      isProblem(json)
        ? json
        : {
            status: response.status,
            code: "unexpected_response",
            title: "Unexpected response",
            detail: `The server answered ${response.status}.`,
          },
    );
  }
  return { data: json as T, response };
}

export const get = <T>(s: Session, path: string) => request<T>(s, "GET", path).then((r) => r.data);
export const post = <T>(s: Session, path: string, body?: unknown) => request<T>(s, "POST", path, body ?? {}).then((r) => r.data);

export const put = <T>(s: Session, path: string, body: unknown, ifMatch?: string) =>
  request<T>(s, "PUT", path, body, ifMatch).then((r) => r.data);
export const patch = <T>(s: Session, path: string, body: unknown, ifMatch?: string) =>
  request<T>(s, "PATCH", path, body, ifMatch).then((r) => r.data);
export const del = <T = void>(s: Session, path: string) => request<T>(s, "DELETE", path).then((r) => r.data);
