"use client";

import { validateFiles } from "@/components/forms/file-validation";
import { toast } from "@/components/ui/toast";
import type { SendMessageInput } from "@/lib/api/domains/messaging/types";
import { makeUploader } from "@/lib/uploads/upload";

const MB = 1024 * 1024;
const ACCEPT = [
  "image/*",
  "video/*",
  "audio/*",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
];

/**
 * Validates and uploads chat attachments (≤ 10 files, 25 MB each; videos 100 MB in groups), then returns the
 * attachment list for the send call. Shows the spec's messages and returns null when nothing may be sent.
 */
export async function uploadChatFiles(campId: string, files: File[], opts: { videoMb?: number } = {}): Promise<SendMessageInput["attachments"] | null> {
  if (!files.length) return [];
  const { errors } = validateFiles(files, {
    accept: ACCEPT,
    maxSizeBytes: (opts.videoMb ?? 25) * MB,
    maxFiles: 10,
    existing: 0,
    messages: {
      type: (f) => `${f} is a file type we don't accept.`,
      size: (f) => `${f} is larger than ${files.find((x) => x.name === f)?.type.startsWith("video/") ? `${opts.videoMb ?? 25} MB` : "25 MB"}.`,
      count: () => "Attach up to 10 files.",
    },
  });
  const tooBig = files.filter((f) => !f.type.startsWith("video/") && f.size > 25 * MB).map((f) => `${f.name} is larger than 25 MB.`);
  const all = [...errors, ...tooBig];
  if (all.length) {
    toast.add({ title: all[0]!, description: all.slice(1).join(" "), type: "error" });
    return null;
  }
  const upload = makeUploader(campId, "chat_media");
  try {
    const done = await Promise.all(files.map((f) => upload(f, () => undefined).then((r) => ({ uploadId: r.uploadId, name: f.name, contentType: f.type || "application/octet-stream", size: f.size }))));
    return done;
  } catch (error) {
    toast.add({ title: error instanceof Error ? error.message : "The upload didn't finish. Try again.", type: "error" });
    return null;
  }
}
