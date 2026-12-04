import type { EmergencyContact } from "@/lib/api/domains/guide/types";

/** What every wall component needs about the camp and the viewer. Mirrors the API's access; the server enforces. */
export type WallCtx = {
  campId: string;
  slug: string;
  timeZone: string;
  me: { id: string; name: string };
  /** Verified adult resident, admin or coordinator: can post, comment, react and vote. */
  verified: boolean;
  /** Holds notices.send: can post announcements. */
  canAnnounce: boolean;
  /** Holds moderation.manage. */
  moderator: boolean;
  emergencyContacts: EmergencyContact[];
};

export const wallHref = (ctx: Pick<WallCtx, "slug">, path = "") => `/c/${ctx.slug}/wall${path}`;
export const profileHref = (ctx: Pick<WallCtx, "slug">, personId: string) =>
  `/c/${ctx.slug}/directory/people/${encodeURIComponent(personId)}`;
export const messageHref = (ctx: Pick<WallCtx, "slug">, personId: string) =>
  `/c/${ctx.slug}/messages/new?to=${encodeURIComponent(personId)}`;
export const eventHref = (ctx: Pick<WallCtx, "slug">, eventId: string) => `/c/${ctx.slug}/events/${encodeURIComponent(eventId)}`;
