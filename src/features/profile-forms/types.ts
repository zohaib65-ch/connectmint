import type { Problem } from "@/lib/api/problem";

/** What every Server Action passed to a profile form returns. */
export type FormActionResult<T = unknown> = { ok: true; data: T } | { ok: false; problem: Problem };

/** State handed to a form's `footer` render prop so each feature draws its own save area. */
export type FooterState = { pending: boolean; online: boolean };
