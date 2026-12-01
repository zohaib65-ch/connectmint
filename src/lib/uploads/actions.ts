"use server";

import { api, ApiError, mock } from "@/lib/api";
import type { UploadPurpose, UploadResult, UploadTicket } from "@/lib/api/types";
import { getSession } from "@/lib/auth/session";

type Out<T> = { ok: true; data: T } | { ok: false; message: string };

async function wrap<T>(run: () => Promise<T>): Promise<Out<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof ApiError)
      return { ok: false, message: error.problem.errors?.[0]?.message ?? error.problem.detail ?? error.problem.title };
    throw error;
  }
}

export async function createUploadAction(
  campId: string,
  input: { purpose: UploadPurpose; fileName: string; contentType: string; size: number; sha256: string },
): Promise<Out<UploadTicket>> {
  return wrap(async () => api.createUpload(await getSession(), campId, input));
}

/** Mock mode only: hand the file's bytes to the in-process mock instead of PUTting to storage. */
export async function mockUploadAction(uploadId: string, form: FormData): Promise<Out<null>> {
  const file = form.get("file");
  if (!mock || !(file instanceof File)) return { ok: false, message: "The upload didn't finish. Try again." };
  // Kept in memory as a data URL so the uploaded image shows (mock mode only).
  const dataUrl = `data:${file.type || "application/octet-stream"};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  if (!mock.recordUpload(uploadId, file.size, dataUrl)) return { ok: false, message: "The upload didn't finish. Try again." };
  return { ok: true, data: null };
}

export async function completeUploadAction(campId: string, uploadId: string): Promise<Out<UploadResult>> {
  return wrap(async () => api.completeUpload(await getSession(), campId, uploadId));
}
