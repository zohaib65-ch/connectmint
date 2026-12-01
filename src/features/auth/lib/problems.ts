import type { Problem } from "@/lib/api/problem";

/** Seconds to wait from a 429 problem (the adapter copies `Retry-After` into `current.retryAfter`). */
export function retryAfterSeconds(problem: Problem): number {
  const value = (problem.current as { retryAfter?: unknown } | undefined)?.retryAfter;
  return typeof value === "number" && value > 0 ? value : 60;
}

export function minutesText(seconds: number): string {
  const m = Math.max(1, Math.ceil(seconds / 60));
  return m === 1 ? "1 minute" : `${m} minutes`;
}

/** No response, or a 5xx: the screen shows its "server didn't respond" Alert. */
export const isServerProblem = (problem: Problem) => problem.status >= 500;

export const serverProblem = (): Problem => ({
  status: 503,
  code: "server_unavailable",
  title: "No response",
  detail: "The server didn't respond.",
  requestId: `req_${Math.random().toString(36).slice(2, 12)}`,
});
