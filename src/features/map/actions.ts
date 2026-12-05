"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { MapVersion } from "@/lib/api/domains/map/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { createMapVersionInput, publishInput, versionInput } from "./schemas";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

function invalid(issues: z.core.$ZodIssue[]): ActionResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      errors: issues.map((i) => ({ field: String(i.path[0] ?? ""), code: i.code, message: i.message })),
    },
  };
}

async function call<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

function refresh() {
  revalidatePath("/c/[camp]/admin/map", "page");
  revalidatePath("/c/[camp]/map", "page");
}

/** POST /camps/{campId}/map/versions */
export async function createMapVersionAction(input: unknown): Promise<ActionResult<MapVersion>> {
  const parsed = createMapVersionInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { campId, uploadId, label, notes } = parsed.data;
  const session = await getSession();
  const out = await call(() => api.createMapVersion(session, campId, { uploadId, label, notes: notes || undefined }));
  if (out.ok) refresh();
  return out;
}

/** POST /camps/{campId}/map/versions/{versionId}/publish (If-Match). Never optimistic. */
export async function publishMapVersionAction(input: unknown): Promise<ActionResult<MapVersion>> {
  const parsed = publishInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { campId, versionId, etag } = parsed.data;
  const session = await getSession();
  const out = await call(() => api.publishMapVersion(session, campId, versionId, { confirmNoSensitiveDetails: true }, etag));
  if (out.ok || out.problem.code === "already_published") refresh();
  return out;
}

/** DELETE /camps/{campId}/map/versions/{versionId} */
export async function deleteMapVersionAction(input: unknown): Promise<ActionResult> {
  const parsed = versionInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { campId, versionId } = parsed.data;
  const session = await getSession();
  const out = await call(() => api.deleteMapVersion(session, campId, versionId));
  if (out.ok) refresh();
  return out.ok ? { ok: true, data: undefined } : out;
}

const campOnly = z.object({ campId: z.string().min(1).max(64) });

/** GET /camps/{campId}/map, trimmed to what MAP-01 needs to notice a newer version (refetch on focus). */
export async function currentMapAction(
  input: unknown,
): Promise<ActionResult<{ versionId: string; versionDate: string; previewStatus: string } | null>> {
  const parsed = campOnly.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const session = await getSession();
  return call(async () => {
    const { map } = await api.campMap(session, parsed.data.campId);
    return map ? { versionId: map.versionId, versionDate: map.versionDate, previewStatus: map.previewStatus } : null;
  });
}
