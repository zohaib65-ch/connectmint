// RFC 9457 problem details, as returned by the API and the mock adapter (docs/api-contract.md § Conventions).

export type FieldProblem = { field: string; code: string; message: string };

export type Problem = {
  type?: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  requestId?: string;
  errors?: FieldProblem[];
  current?: unknown;
};

export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export function isProblem(value: unknown): value is Problem {
  return typeof value === "object" && value !== null && "status" in value && "code" in value && "title" in value;
}
