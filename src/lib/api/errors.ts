import type { Problem } from "./problem";

/** Thrown by adapters for any non-2xx response. Carries the RFC 9457 problem. */
export class ApiError extends Error {
  constructor(public readonly problem: Problem) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
  }
  get status() {
    return this.problem.status;
  }
}

export function problem(status: number, code: string, title: string, detail?: string, extra: Partial<Problem> = {}): ApiError {
  return new ApiError({ status, code, title, detail, requestId: `req_${Math.random().toString(36).slice(2, 12)}`, ...extra });
}

export const unauthenticated = () =>
  problem(401, "unauthenticated", "Sign in to continue", "Your session has ended. Sign in again to continue.");
export const forbidden = (detail = "Your role doesn't include this action. Ask your camp admin if you need access.") =>
  problem(403, "forbidden", "Not allowed", detail);
export const notFound = () => problem(404, "not_found", "Not found", "This page doesn't exist or isn't shared with you.");
export const conflict = (code: string, detail: string, current?: unknown) => problem(409, code, "Conflict", detail, { current });
export const validation = (errors: { field: string; code: string; message: string }[]) =>
  problem(422, "validation_failed", "Check the highlighted fields", undefined, { errors });
