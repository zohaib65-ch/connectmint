"use client";

// Client uploader for FileDropzone: request an upload slot (Server Action), PUT the file to the presigned URL the
// backend returns, with progress, then confirm. In mock mode the ticket says `mock-upload:` and the bytes go to the
// in-process mock through a Server Action instead.

import type { Uploader } from "@/components/forms/file-validation";
import type { UploadPurpose } from "@/lib/api/types";
import { completeUploadAction, createUploadAction, mockUploadAction } from "./actions";

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function put(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("The upload didn't finish. Try again.")));
    xhr.onerror = () => reject(new Error("The upload stopped because the connection dropped. Try again."));
    xhr.send(file);
  });
}

export function makeUploader(campId: string, purpose: UploadPurpose): Uploader {
  return async (file, onProgress) => {
    const ticket = await createUploadAction(campId, {
      purpose,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      sha256: await sha256(file),
    });
    if (!ticket.ok) throw new Error(ticket.message);
    if (ticket.data.putUrl.startsWith("mock-upload:")) {
      const form = new FormData();
      form.set("file", file);
      const sent = await mockUploadAction(ticket.data.uploadId, form);
      if (!sent.ok) throw new Error(sent.message);
      onProgress(100);
    } else {
      await put(ticket.data.putUrl, file, onProgress);
    }
    const done = await completeUploadAction(campId, ticket.data.uploadId);
    if (!done.ok) throw new Error(done.message);
    return { uploadId: done.data.uploadId, url: done.data.url };
  };
}
