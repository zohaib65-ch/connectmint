import "server-only";
import { store } from "./store";

/**
 * Records a pending mock upload. The file is kept in memory as a data URL so screens can show the uploaded image
 * (mock mode only; the real backend returns its own storage URL). Reset demo data clears it.
 */
export function recordMockUpload(uploadId: string, bytes: number, dataUrl?: string): boolean {
  const upload = store().uploads.get(uploadId);
  if (!upload || upload.status !== "pending") return false;
  upload.received = bytes;
  upload.dataUrl = dataUrl;
  return true;
}

/** The URL screens use for a finished mock upload: its data URL, or a placeholder scheme when no bytes were kept. */
export function mockUploadUrl(uploadId: string): string {
  return store().uploads.get(uploadId)?.dataUrl ?? `mock-upload:${uploadId}`;
}
