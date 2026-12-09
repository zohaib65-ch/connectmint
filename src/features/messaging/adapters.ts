import type { ChatMessage, MediaItem } from "@/components/shared/feeds/types";
import type { ThreadMessage } from "@/lib/api/domains/messaging/types";
import { formatBytes } from "./labels";

/** Service-layer message → the shared ChatThread shape. */
export function toChatMessage(m: ThreadMessage): ChatMessage {
  return {
    id: m.id,
    author: m.author,
    body: m.body,
    sentAt: m.sentAt,
    editedAt: m.editedAt,
    deleted: m.deleted,
    removedByModerator: m.removedByModerator,
    replyTo: m.replyTo,
    reactions: m.reactions,
    attachments: m.attachments.map((a) => ({
      id: a.id,
      name: a.name,
      url: a.url,
      kind: a.kind,
      sizeLabel: a.kind === "file" ? formatBytes(a.size) : undefined,
      durationSeconds: a.durationSeconds,
      alt: a.alt,
    })),
    announcement: m.announcement,
    fromBlocked: m.fromBlocked,
    sticker: m.sticker,
  };
}

/** All images and videos in a thread, for the media viewer. */
export function mediaItems(messages: ChatMessage[]): (MediaItem & { messageId: string })[] {
  return messages.flatMap((m) =>
    m.deleted || m.removedByModerator
      ? []
      : m.attachments
          .filter((a) => a.kind === "image" || a.kind === "video")
          .map((a) => ({ id: a.id, messageId: m.id, kind: a.kind as "image" | "video", src: a.url, alt: a.alt ?? a.name, downloadUrl: a.url })),
  );
}

export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k_${Date.now()}_${Math.random().toString(36).slice(2)}`);

export function retryAfterSeconds(problem: { current?: unknown }): number | null {
  const v = (problem.current as { retryAfter?: number } | undefined)?.retryAfter;
  return typeof v === "number" ? v : null;
}
