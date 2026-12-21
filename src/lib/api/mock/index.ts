// Mock adapter: implements the full service contract against the in-memory store, with a 300–800ms delay
// and the same 401/403/404/409/422 rules the API enforces. Server-only.

import "server-only";
import { isStandaloneScope, standalone, STANDALONE_PREFIX } from "./standalone";
import { busTopicAllowed } from "../domains/bus/mock";
import { checkBusinessUploadScope } from "../domains/businesses/mock";
import { hcTopicAllowed } from "../domains/home-connect/mock";
import type { CollabMintApi, CoreApi, MockControls, Session } from "../contract";
import { domainMocks, resetDomainStores } from "../domains/mock";
import { committeeMembershipOf } from "../domains/committees/mock";
import { seedCommittees } from "@/demo-data/committees";
import { publishedEvents } from "../domains/events/mock";
import { publishedMapOf } from "../domains/map/mock";
import { upcomingMeetings } from "../domains/meetings/mock";
import { authDb, isVerified, passwordOf, signInGuard } from "../domains/onboarding/mock";
import { forbidden, notFound, problem, validation } from "../errors";
import type { AppNotification, DemoAccount, HomeSummary, TodayItem } from "../types";
import { deriveAccess, headcount, todayFor, toCamp, toMembership } from "./derive";
import { tickLiveStatus } from "./realtime";
import { delay, memberCamp, personFrom, requestTime, tokenFor } from "./core";
import { receiptIdByHash } from "../domains/finance/mock";
import { demoAccounts } from "@/demo-data/people";
import { emit, resetStore, store } from "./store";
import { isBlocked } from "./overrides";
import { mockUploadUrl, recordMockUpload } from "./uploads";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import {
  coreMuteTarget,
  emitUnread,
  extraNotifications,
  markNoticeRead,
  muteFor,
  noticeDetail,
  noticesFor,
  quickLinksFor,
  rsvpNotice,
  scheduleSimulatedNotification,
  upcomingFor,
} from "../domains/calendar/home";

/** Today strip: core items plus meetings (committees the person belongs to) and published events from their domains. */
function todayWithDomains(camp: Parameters<typeof todayFor>[0], person: Parameters<typeof todayFor>[1], base: string): TodayItem[] {
  const items = todayFor(camp, person, base);
  const tz = camp.timeZone;
  const today = localDateInZone(new Date(), tz);
  const dayStart = zonedToUtc(today, "00:00", tz);
  const dayEnd = zonedToUtc(addDaysToLocalDate(today, 1), "00:00", tz);
  const isToday = (startsAt: string) => startsAt >= dayStart && startsAt < dayEnd;
  const myCommittees = seedCommittees
    .filter((c) => c.campId === camp.id && committeeMembershipOf(camp.id, c.id, person.id)?.isMember)
    .map((c) => c.id);
  for (const m of upcomingMeetings(camp.id, myCommittees).filter((x) => isToday(x.startsAt)))
    items.push({
      id: m.id,
      kind: "meeting",
      title: m.title,
      start: m.startsAt,
      end: m.endsAt,
      href: `${base}/committees/${m.committeeId}/meetings/${m.id}`,
    });
  for (const e of publishedEvents(camp.id).filter((x) => isToday(x.startsAt)))
    items.push({ id: e.id, kind: "event", title: e.title, start: e.startsAt, end: e.endsAt, href: `${base}/events/${e.id}` });
  return items.sort((a, b) => a.start.localeCompare(b.start));
}

function visibleNotifications(campId: string, personId: string): AppNotification[] {
  const s = store();
  const camp = s.camps.find((c) => c.id === campId);
  const person = s.people.find((p) => p.id === personId);
  const coreRead = (id: string) => s.readBy.get(id)?.has(personId) ?? false;
  const core: AppNotification[] = s.notifications
    .filter((n) => n.campId === campId && (n.userIds.includes("*") || n.userIds.includes(personId)))
    .map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title,
      body: n.body,
      createdAt: new Date(s.createdAt - n.minutesAgo * 60_000).toISOString(),
      read: coreRead(n.id),
      urgent: n.urgent,
      deepLink: n.deepLink,
      muteTarget: coreMuteTarget(n.category),
    }));
  const extra = camp && person ? extraNotifications(camp, person, coreRead) : [];
  return [...core, ...extra].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

const NOTIFICATION_PAGE = 20;

const coreMock: CoreApi = {
  async signIn({ email, password }) {
    await delay();
    authDb();
    const person = store().people.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!email.includes("@"))
      throw validation([{ field: "email", code: "invalid", message: "Enter an email address like name@example.com." }]);
    if (person) signInGuard(person.id);
    if (!person || password !== passwordOf(person.id))
      throw problem(
        401,
        "invalid_credentials",
        "Sign-in failed",
        "That email and password don't match. Check them and try again, or reset your password.",
      );
    return { token: tokenFor(person.id), requiresVerification: !isVerified(person.id) };
  },
  async signOut() {
    await delay();
  },
  async me(session) {
    await delay();
    const p = personFrom(session);
    return { id: p.id, name: p.name, email: p.email, verified: isVerified(p.id) };
  },
  async memberships(session) {
    await delay();
    const person = personFrom(session);
    return store()
      .camps.map((c) => toMembership(c, person))
      .filter((m) => m !== null);
  },
  async campBySlug(session, slug) {
    await delay();
    const person = personFrom(session);
    const camp = store().camps.find((c) => c.slug === slug);
    const membership = camp ? toMembership(camp, person) : null;
    if (!membership || membership.membershipStatus === "pending_verification" || isBlocked(membership.campId, person.id)) throw notFound();
    return toCamp(membership);
  },
  async access(session, campId) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    return deriveAccess(camp, person);
  },
  async homeSummary(session, campId) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    tickLiveStatus(camp);
    const access = deriveAccess(camp, person);
    const isStaffOnly = access.roles.every((r) => r.role === "household_staff" || r.role === "maintenance_crew");
    const summary: HomeSummary = {
      now: new Date().toISOString(),
      today: todayWithDomains(camp, person, `/c/${camp.slug}`),
      notices: noticesFor(camp, person),
      headcount: isStaffOnly ? null : headcount(campId),
      map: (() => {
        const m = publishedMapOf(campId);
        const image = m?.imageUrl ?? m?.previewImageUrl;
        return m && image ? { imageUrl: image, previewImageUrl: m.previewImageUrl ?? image, versionDate: m.versionDate } : null;
      })(),
      quickLinks: quickLinksFor(camp, access, featuresForPlan(camp.plan)),
      setup: null,
    };
    return summary;
  },
  async notifications(session, campId, filter = "all", cursor = null) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    scheduleSimulatedNotification(camp, person);
    const all = visibleNotifications(campId, person.id);
    const filtered = filter === "unread" ? all.filter((n) => !n.read) : filter === "urgent" ? all.filter((n) => n.urgent) : all;
    const start = cursor ? Math.max(0, filtered.findIndex((n) => n.id === cursor) + 1) : 0;
    const items = filtered.slice(start, start + NOTIFICATION_PAGE);
    const nextCursor = start + NOTIFICATION_PAGE < filtered.length ? (items.at(-1)?.id ?? null) : null;
    return { items, nextCursor, unreadCount: all.filter((n) => !n.read).length };
  },
  async markNotificationsRead(session, campId, ids) {
    await delay();
    const { person } = memberCamp(session, campId);
    const s = store();
    const visible = visibleNotifications(campId, person.id);
    for (const n of visible) {
      if (ids === "all" || ids.includes(n.id)) {
        const set = s.readBy.get(n.id) ?? new Set<string>();
        set.add(person.id);
        s.readBy.set(n.id, set);
      }
    }
    const unreadCount = visibleNotifications(campId, person.id).filter((n) => !n.read).length;
    emitUnread(campId, person.id, unreadCount);
    return { unreadCount };
  },
  async realtimeEvents(session, campId, since) {
    await requestTime();
    const { person, camp } = memberCamp(session, campId);
    tickLiveStatus(camp);
    const access = deriveAccess(camp, person);
    const onBus = access.permissions.some((p) =>
      ["bus.participate", "bus.shift.claim", "bus.coordinate", "bus.operate", "admin.access"].includes(p.key),
    );
    // The server authorises each topic: a bus's topics reach only its families and the people running it (test 29).
    const events = (store().eventLog.get(campId) ?? []).filter(
      (e) =>
        (since === null || e.id > since) &&
        (!e.topic.startsWith("bus:") || (onBus && busTopicAllowed(session, campId, e.topic))) &&
        (!e.topic.startsWith("user:") || e.topic === `user:${person.id}`) &&
        // HomeConnect topics: household adults get every event, staff only events about their own records.
        (!e.topic.startsWith("household:") || hcTopicAllowed(person.id, e.topic, e.data)),
    );
    const cursor = events.at(-1)?.id ?? since ?? "00000000";
    return { events, cursor };
  },
  async realtimeTicket(session, campId) {
    await delay();
    memberCamp(session, campId);
    return { ticket: "mock" };
  },
  async createUpload(session, campId, input) {
    await delay();
    uploadScope(session, campId);
    // Documents (purpose "document") also take Office, text and CSV files up to 50 MB (DOC-02 upload rules).
    const isDocument = input.purpose === "document";
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "application/pdf",
      "audio/webm",
      "video/mp4",
      ...(isDocument ? DOCUMENT_TYPES : []),
    ];
    // Batch 9-10: meeting recordings (MP3, M4A, WAV, WebM up to 200 MB) and resident CSV imports.
    const extra = uploadRules[input.purpose];
    if (extra) {
      if (!extra.types.includes(input.contentType))
        throw validation([{ field: "file", code: "type_not_allowed", message: extra.typeMessage }]);
      if (input.size > extra.maxBytes) throw validation([{ field: "file", code: "too_large", message: extra.sizeMessage }]);
    } else if (!allowed.includes(input.contentType))
      throw validation([
        {
          field: "file",
          code: "type_not_allowed",
          message: isDocument
            ? "This file type isn't supported. Upload PDF, Office, text, CSV or image files."
            : "This file type isn't supported. Upload a JPG, PNG, WebP, HEIC or PDF.",
        },
      ]);
    const limitMb = isDocument ? 50 : 15;
    if (!extra && input.size > limitMb * 1024 * 1024)
      throw validation([{ field: "file", code: "too_large", message: `This file is larger than ${limitMb} MB. Choose a smaller file.` }]);
    const uploadId = `upl_${crypto.randomUUID().slice(0, 12)}`;
    store().uploads.set(uploadId, {
      campId,
      fileName: input.fileName,
      contentType: input.contentType,
      size: input.size,
      received: 0,
      status: "pending",
      sha256: input.sha256,
    });
    // Receipts: an identical file already kept in Finance comes back as duplicateOf (FIN-04, business rule 11).
    const duplicateOf = input.purpose === "receipt" && input.sha256 ? receiptIdByHash(campId, input.sha256) : undefined;
    return {
      uploadId,
      putUrl: `mock-upload:${uploadId}`,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      ...(duplicateOf ? { duplicateOf } : {}),
    };
  },
  async completeUpload(session, campId, uploadId) {
    await delay();
    uploadScope(session, campId);
    const upload = store().uploads.get(uploadId);
    if (!upload || upload.campId !== campId) throw notFound();
    if (upload.received === 0)
      throw problem(409, "upload_incomplete", "Upload not finished", "The file didn't finish uploading. Try again.");
    upload.status = "ready";
    return { uploadId, status: "ready", url: mockUploadUrl(uploadId) };
  },

  // ---- Home, notices and notification mutes (HOME-01, HOME-02, NTF-01): logic in domains/calendar/home.ts ----
  async notices(session, campId) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    return { items: noticesFor(camp, person), nextCursor: null };
  },
  async noticeById(session, campId, noticeId) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    return noticeDetail(camp, person, noticeId);
  },
  async markNoticeRead(session, campId, noticeId) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    markNoticeRead(camp, person, noticeId);
  },
  async rsvpNotice(session, campId, noticeId, response, idempotencyKey) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    return rsvpNotice(camp, person, noticeId, response, idempotencyKey);
  },
  async upcoming(session, campId, days = 14) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    return upcomingFor(camp, person, days);
  },
  async muteNotifications(session, campId, input) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    return muteFor(camp, person, visibleNotifications(campId, person.id), input);
  },
};

/** Extra types the document vault accepts (read when createUpload runs, after module load). */
const DOCUMENT_TYPES = [
  "image/svg+xml",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
];

/** Uploads belong to a camp, or (M3) to a standalone household addressed as "hh:<householdId>" (members only). */
function uploadScope(session: Session, scope: string) {
  // M4: a business's uploads use the scope "biz:<businessId>"; only its members may upload there.
  if (scope.startsWith("biz:")) {
    checkBusinessUploadScope(session, scope.slice(4));
    return;
  }
  if (isStandaloneScope(scope)) {
    const r = standalone();
    if (!r) throw notFound();
    r.who(session, scope.slice(STANDALONE_PREFIX.length));
    return;
  }
  memberCamp(session, scope);
}

export const mockApi: CollabMintApi = { ...coreMock, ...domainMocks };

export const mockControls: MockControls = {
  demoAccounts(): DemoAccount[] {
    const s = store();
    return demoAccounts.flatMap((a) => {
      const person = s.people.find((p) => p.id === a.personId);
      const camp = s.camps.find((c) => c.id === person?.memberships[0]?.campId);
      // Standalone HomeConnect people (M3) have no camp; their switcher entry opens /h.
      return person && (camp || !person.memberships.length)
        ? [{ key: a.key, name: person.name, email: person.email, description: a.description, campSlug: camp?.slug ?? "" }]
        : [];
    });
  },
  async signInAs(key) {
    await delay();
    const account = demoAccounts.find((a) => a.key === key);
    if (!account) throw forbidden("That demo account doesn't exist.");
    return { token: tokenFor(account.personId) };
  },
  recordUpload: recordMockUpload,
  revokeCoordinatorArea(personId, campId) {
    const m = store()
      .people.find((p) => p.id === personId)
      ?.memberships.find((x) => x.campId === campId);
    if (!m?.coordinatorArea) return false;
    delete m.coordinatorArea;
    emit(campId, {
      topic: `user:${personId}`,
      type: "user.access",
      occurredAt: new Date().toISOString(),
      data: { reason: "delegation_revoked" },
    });
    return true;
  },
  reset() {
    resetStore();
    resetDomainStores();
    for (const camp of store().camps)
      emit(camp.id, { topic: "camp:demo", type: "demo.reset", occurredAt: new Date().toISOString(), data: {} });
  },
};

/** Upload rules for purposes added in batch 9-10 (AI-02 recordings, ADM-05 imports). */
const uploadRules: Partial<Record<string, { types: string[]; maxBytes: number; typeMessage: string; sizeMessage: string }>> = {
  meeting_audio: {
    types: ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/wav", "audio/x-wav", "audio/webm"],
    maxBytes: 200 * 1024 * 1024,
    typeMessage: "Use an MP3, M4A, WAV or WebM file.",
    sizeMessage: "Recordings can be up to 200 MB.",
  },
  resident_import: {
    types: ["text/csv", "application/vnd.ms-excel", "text/plain"],
    maxBytes: 5 * 1024 * 1024,
    typeMessage: "Upload a CSV file. Download the template if you're not sure of the format.",
    sizeMessage: "CSV files can be up to 5 MB.",
  },
};
