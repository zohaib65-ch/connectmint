// The service-layer contract. Both adapters (mock now, http later) implement exactly this interface,
// one method per endpoint in docs/api-contract.md. Every method takes the caller's session.

import type {
  Access,
  AppNotification,
  Camp,
  DemoAccount,
  HomeSummary,
  Me,
  MuteDuration,
  Notice,
  NoticeDetail,
  NoticeRsvpResult,
  Upcoming,
  Membership,
  NotificationPage,
  RealtimeEvent,
  UploadPurpose,
  UploadResult,
  UploadTicket,
} from "./types";
import type { DomainApis } from "./domains/contract";

/** The caller's session as read from the httpOnly cookie on the server. */
export type Session = { token: string | null };

export interface CoreApi {
  // Auth and session — POST /auth/sessions, DELETE /auth/sessions/current, GET /me
  /** 401 invalid_credentials, 423 account_locked, 429 rate_limited (`current.retryAfter` seconds). */
  signIn(input: { email: string; password: string; remember?: boolean }): Promise<{ token: string; requiresVerification: boolean }>;
  signOut(session: Session): Promise<void>;
  me(session: Session): Promise<Me>;

  // Memberships and tenant — GET /me/memberships, GET /camps/{campId}, GET /camps/{campId}/me/access
  memberships(session: Session): Promise<Membership[]>;
  campBySlug(session: Session, slug: string): Promise<Camp>;
  access(session: Session, campId: string): Promise<Access>;

  // Home — GET /camps/{campId}/home/summary
  homeSummary(session: Session, campId: string): Promise<HomeSummary>;

  // Notifications — GET /camps/{campId}/notifications, POST /camps/{campId}/notifications/read
  notifications(session: Session, campId: string, filter?: "all" | "unread" | "urgent", cursor?: string | null): Promise<NotificationPage>;
  markNotificationsRead(session: Session, campId: string, ids: string[] | "all"): Promise<{ unreadCount: number }>;

  // Real-time — POST /camps/{campId}/realtime/tickets (real) / polled event log (mock)
  realtimeEvents(session: Session, campId: string, since: string | null): Promise<{ events: RealtimeEvent[]; cursor: string }>;
  /** Short-lived ticket for the WebSocket at NEXT_PUBLIC_WS_URL (real mode). */
  realtimeTicket(session: Session, campId: string): Promise<{ ticket: string }>;

  // Uploads — POST /camps/{campId}/uploads, POST /camps/{campId}/uploads/{id}/complete
  createUpload(
    session: Session,
    campId: string,
    input: { purpose: UploadPurpose; fileName: string; contentType: string; size: number; sha256: string },
  ): Promise<UploadTicket>;
  completeUpload(session: Session, campId: string, uploadId: string): Promise<UploadResult>;

  // ---- Home, notices and notification mutes (HOME-01, HOME-02, NTF-01) ----
  // GET /camps/{campId}/notices?placement=home
  notices(session: Session, campId: string, query?: { placement?: "home" }): Promise<{ items: Notice[]; nextCursor: string | null }>;
  // GET /camps/{campId}/notices/{noticeId} (404 for audience mismatch, withdrawn or another camp)
  noticeById(session: Session, campId: string, noticeId: string): Promise<NoticeDetail>;
  // POST /camps/{campId}/notices/{noticeId}/read
  markNoticeRead(session: Session, campId: string, noticeId: string): Promise<void>;
  // PUT /camps/{campId}/notices/{noticeId}/rsvp (Idempotency-Key; 409 rsvp_closed, rsvp_not_enabled)
  rsvpNotice(
    session: Session,
    campId: string,
    noticeId: string,
    response: "going" | "not_going",
    idempotencyKey: string,
  ): Promise<NoticeRsvpResult>;
  // GET /camps/{campId}/me/upcoming?days=14
  upcoming(session: Session, campId: string, days?: number): Promise<Upcoming>;
  // POST /camps/{campId}/me/mutes (409 safety_unmutable)
  muteNotifications(
    session: Session,
    campId: string,
    input: { notificationId: string; duration: MuteDuration },
  ): Promise<{ id: string; label: string; until: string | null }>;
}

/** The full contract: core plus every domain (src/lib/api/domains). */
export interface ConnectMintApi extends CoreApi, DomainApis {}

/** Mock-only extras: the account switcher and demo reset. Never available in real mode. */
export interface MockControls {
  demoAccounts(): DemoAccount[];
  signInAs(key: string): Promise<{ token: string }>;
  reset(): void;
  /** Mock uploads stay in-process: the uploader hands the bytes to this instead of PUTting to storage. */
  recordUpload(uploadId: string, bytes: number, dataUrl?: string): boolean;
  /** Mock only: remove a coordinator's delegation area (as ADM-15 would) and emit user:access to their sessions. */
  revokeCoordinatorArea?(personId: string, campId: string): boolean;
}

export type { AppNotification };
