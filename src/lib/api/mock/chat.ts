// Chat records and rules shared by the messaging and groups mock adapters: people lookup, message records,
// reactions, attachments from uploads, idempotency and the send throttle. Server-only.

import "server-only";
import { extraHouseholds, extraPeople } from "@/demo-data/directory";
import { messagingMinors } from "@/demo-data/messaging";
import { problem } from "../errors";
import type { MessageAttachment, PersonRef, SendMessageInput, ThreadMessage } from "../domains/messaging/types";
import { photoPlaceholder } from "./demo-utils";
import { store } from "./store";
import { mockUploadUrl } from "./uploads";

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export type MsgRec = {
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  sentAt: number;
  editedAt?: number;
  deleted: boolean;
  removedByModerator?: boolean;
  replyToId?: string;
  reactions: Map<string, Set<string>>;
  attachments: MessageAttachment[];
  mentions: string[];
  announcement?: "normal" | "urgent";
  pollId?: string;
  eventId?: string;
  sticker?: { id: string; url: string; label: string };
  version: number;
};

/** Anyone a chat can show: core people, directory residents and messaging-only minors. */
export function personName(id: string): string {
  return (
    store().people.find((p) => p.id === id)?.name ??
    extraPeople.find((p) => p.id === id)?.name ??
    messagingMinors.find((p) => p.id === id)?.name ??
    "Former member"
  );
}

export const ref = (id: string): PersonRef => ({ id, name: personName(id) });

export function householdOf(campId: string, id: string): string | undefined {
  const core = store()
    .people.find((p) => p.id === id)
    ?.memberships.find((m) => m.campId === campId)?.householdId;
  if (core) return core;
  if (campId !== "camp_alder") return undefined;
  return extraPeople.find((p) => p.id === id)?.householdId ?? messagingMinors.find((p) => p.id === id)?.householdId;
}

export function houseNumber(campId: string, id: string): string | undefined {
  const hh = householdOf(campId, id);
  return store().households.find((h) => h.id === hh)?.houseNumber ?? extraHouseholds.find((h) => h.id === hh)?.houseNumber;
}

export const isMinor = (id: string) => messagingMinors.some((m) => m.id === id) || Boolean(extraPeople.find((p) => p.id === id)?.minor);

let seq = 0;
export const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export function attachmentsFrom(input: SendMessageInput["attachments"] = []): MessageAttachment[] {
  return input.map((a) => ({
    id: a.uploadId,
    name: a.name,
    url: mockUploadUrl(a.uploadId),
    kind: a.contentType.startsWith("image/")
      ? "image"
      : a.contentType.startsWith("video/")
        ? "video"
        : a.contentType.startsWith("audio/")
          ? "audio"
          : "file",
    size: a.size,
    durationSeconds: a.durationSeconds,
    alt: a.contentType.startsWith("image/") ? a.name : undefined,
  }));
}

export function seedAttachment(
  id: string,
  a: { name: string; kind: "image" | "file" | "audio" | "video"; size: number; label?: string; durationSeconds?: number },
  n = 0,
): MessageAttachment {
  const url =
    a.kind === "image" || a.kind === "video"
      ? photoPlaceholder(a.label ?? a.name, n)
      : a.kind === "audio"
        ? "data:audio/webm;base64,"
        : `mock-file:${id}`;
  return { id, name: a.name, url, kind: a.kind, size: a.size, durationSeconds: a.durationSeconds, alt: a.label };
}

export function toThread(m: MsgRec, viewerId: string, byId: (id: string) => MsgRec | undefined, blocked: Set<string>): ThreadMessage {
  const reply = m.replyToId ? byId(m.replyToId) : undefined;
  const gone = m.deleted || m.removedByModerator;
  return {
    id: m.id,
    author: ref(m.authorId),
    body: gone ? "" : m.body,
    sentAt: new Date(m.sentAt).toISOString(),
    editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : undefined,
    deleted: m.deleted || undefined,
    removedByModerator: m.removedByModerator || undefined,
    replyTo:
      reply && !gone
        ? {
            id: reply.id,
            authorName: personName(reply.authorId),
            excerpt: reply.deleted ? "This message was deleted" : reply.body.slice(0, 140) || "Attachment",
          }
        : undefined,
    reactions: gone
      ? []
      : [...m.reactions].filter(([, who]) => who.size > 0).map(([emoji, who]) => ({ emoji, count: who.size, mine: who.has(viewerId) })),
    attachments: gone ? [] : m.attachments,
    mentions: m.mentions,
    announcement: m.announcement,
    fromBlocked: blocked.has(m.authorId) || undefined,
    pollId: m.pollId,
    eventId: m.eventId,
    sticker: gone ? undefined : m.sticker,
    version: m.version,
  };
}

/** One-line preview for inbox rows. */
export function previewOf(m: MsgRec | undefined, viewerId: string): string {
  if (!m) return "No messages yet";
  if (m.deleted) return "This message was deleted";
  if (m.removedByModerator) return "Removed by a moderator";
  const own = m.authorId === viewerId ? "You: " : "";
  const first = m.attachments[0];
  const text =
    m.body ||
    (m.pollId
      ? "Poll"
      : m.sticker
        ? "Sticker"
        : first?.kind === "image"
          ? "Photo"
          : first?.kind === "audio"
            ? "Voice note"
            : first?.kind === "video"
              ? "Video"
              : first
                ? "File"
                : "");
  return `${own}${text}`.slice(0, 120);
}

export function toggle(m: MsgRec, viewerId: string, emoji: string, on: boolean) {
  const who = m.reactions.get(emoji) ?? new Set<string>();
  if (on) who.add(viewerId);
  else who.delete(viewerId);
  m.reactions.set(emoji, who);
}

export const toReactions = (seed: Record<string, string[]> = {}) => new Map(Object.entries(seed).map(([k, v]) => [k, new Set(v)]));

const idemCache = new Map<string, unknown>();
export function idem<T>(key: string, run: () => T): T {
  if (idemCache.has(key)) return idemCache.get(key) as T;
  const value = run();
  idemCache.set(key, value);
  return value;
}

const sendTimes = new Map<string, number[]>();
/** Camp-wide spam throttle: 8 messages in 20 seconds, then 429 with Retry-After. */
export function throttle(personId: string, max = 8, windowMs = 20_000) {
  const now = Date.now();
  const times = (sendTimes.get(personId) ?? []).filter((t) => now - t < windowMs);
  if (times.length >= max) {
    const retryAfter = Math.ceil((windowMs - (now - (times[0] ?? now))) / 1000);
    throw problem(429, "rate_limited", "Slow down", `You're sending messages quickly. Try again in ${retryAfter} seconds.`, {
      current: { retryAfter },
    });
  }
  times.push(now);
  sendTimes.set(personId, times);
}

export const MAX_BODY = 4000;
export function checkBody(input: SendMessageInput, allowEmpty: boolean) {
  if (input.body.length > MAX_BODY) throw problem(422, "validation_failed", "Check the message", "Messages can be up to 4,000 characters.");
  if (!allowEmpty && !input.body.trim() && !input.attachments?.length)
    throw problem(422, "validation_failed", "Check the message", "Write a message or attach a file.");
}

export const versionOf = (ifMatch: string) => ifMatch.replace(/^W\/"|"$/g, "");
