// Domain types shared by the mock and http adapters. They mirror docs/api-contract.md.
// Feature modules add their own types in Phase 3; these are the cross-cutting ones.

import type { StatusKey } from "@/components/shared/display/status";
import type { FeatureKey, PlanKey } from "@/lib/entitlements/plans";
import type { Money } from "@/lib/format/money";
import type { Access } from "@/lib/permissions/access";
import type { NavIconName } from "@/components/layout/nav";

export type { Access, Money };

export type Me = { id: string; name: string; email: string; avatarUrl?: string; verified: boolean };

export type RoleKey =
  | "resident"
  | "guardian"
  | "committee_member"
  | "committee_chair"
  | "finance_officer"
  | "camp_admin"
  | "coordinator"
  | "bus_volunteer"
  | "bus_personnel"
  | "household_staff"
  | "maintenance_crew"
  | "platform_admin";

export type CampStatus = "active" | "grace" | "suspended";

export type Branding = { brandColor: string; logoUrl?: string };

export type Membership = {
  campId: string;
  slug: string;
  name: string;
  initials: string;
  logoUrl?: string;
  brandColor: string;
  timeZone: string;
  currency: string;
  locale: string;
  plan: PlanKey;
  features: FeatureKey[];
  status: CampStatus;
  /** The member's own standing: pending until a camp admin verifies the household. Pending members can't open the camp. */
  membershipStatus: "active" | "pending_verification";
  roles: RoleKey[];
  roleLabel: string;
  /** The member's own household in this camp, when they belong to one (MNT-02 "My house"). */
  household?: { id: string; houseNumber: string };
};

export type Camp = Membership & { graceEndsAt?: string; headcountVisible: boolean };

export type TodayItemKind = "bus" | "duty" | "event" | "meeting" | "booking" | "maintenance" | "task";

export type TodayItem = {
  id: string;
  kind: TodayItemKind;
  title: string;
  start: string;
  end: string;
  href: string;
  subtitle?: string;
  liveStatus?: StatusKey;
  busId?: string;
};

export type NoticeKind = "standard" | "official" | "urgent" | "emergency";

export type NoticeSource = "camp" | "bus" | "announcement" | "school";

export type NoticeRsvp = { enabled: boolean; myResponse?: "going" | "not_going"; deadline?: string; goingCount?: number };

/** GET /camps/{campId}/notices item. Emergency, urgent, then newest. */
export type Notice = {
  id: string;
  source: NoticeSource;
  kind: NoticeKind;
  title: string;
  excerpt: string;
  author: { name: string; roleLabel: string };
  publishedAt: string;
  expiresAt?: string;
  href: string;
  rsvp?: NoticeRsvp;
  readAt?: string;
};

/** GET /camps/{campId}/notices/{noticeId}. */
export type NoticeDetail = Omit<Notice, "excerpt" | "href"> & {
  body: string;
  attachments: { id: string; name: string; size: number; url: string }[];
  eventId?: string;
  event?: { id: string; title: string; startsAt: string; endsAt: string; venue: string; going: number; capacity?: number };
};

export type NoticeRsvpResult = { response: "going" | "not_going"; respondedAt: string; goingCount?: number };

export type ObligationKind =
  | "duty_shift"
  | "volunteer_shift"
  | "meeting"
  | "consent_required"
  | "rsvp_deadline"
  | "task_due"
  | "enrollment_deadline"
  | "maintenance_visit";

/** GET /camps/{campId}/me/upcoming. */
export type Upcoming = {
  obligations: { id: string; kind: ObligationKind; title: string; at: string; href: string; status?: StatusKey }[];
  events: {
    id: string;
    title: string;
    startAt: string;
    endAt: string;
    venue?: string;
    official: boolean;
    going: number;
    capacity?: number;
    myRsvp?: StatusKey;
    href: string;
  }[];
};

export type Headcount = { activeResidents: number; households: number; adults: number; children: number; updatedAt: string };

export type QuickLink = { key: string; label: string; href: string; icon: NavIconName };

export type HomeSummary = {
  now: string;
  today: TodayItem[];
  /** Same order as GET …/notices?placement=home. Kept for the summary consumers; Home reads `notices()` directly. */
  notices: Notice[];
  headcount: Headcount | null;
  map: { imageUrl: string; previewImageUrl: string; versionDate: string } | null;
  /** Up to 8, server ordered by role. */
  quickLinks: QuickLink[];
  /** Admins of a draft camp or with planned committees left. */
  setup: { kind: "publish" | "committees"; href: string } | null;
};

export type NotificationCategory = "bus" | "events" | "messages" | "finance" | "maintenance" | "committees" | "camp" | "safety";

export type AppNotification = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  urgent: boolean;
  /** Camp-relative path, for example "/bus". */
  deepLink: string;
  /** What "Mute [source]" mutes; absent for safety categories. */
  muteTarget?: { type: "bus" | "committee" | "group" | "event" | "conversation"; id: string; label: string };
};

export type NotificationPage = { items: AppNotification[]; nextCursor: string | null; unreadCount: number };

export type MuteDuration = "8h" | "1w" | "forever";

export type RealtimeEvent = {
  id: string;
  topic: string;
  type: string;
  version: number;
  occurredAt: string;
  actor?: string;
  data: unknown;
};

export type UploadPurpose = "receipt" | "grocery_receipt" | "maintenance_photo" | "avatar" | "logo" | "map" | "document" | "chat_media" | "facility_photo"
  // Batch 9-10: Connect AI meeting recordings (AI-02) and resident CSV imports (ADM-05).
  | "meeting_audio"
  | "resident_import";

export type UploadTicket = { uploadId: string; putUrl: string; expiresAt: string; duplicateOf?: string };

export type UploadResult = { uploadId: string; status: "scanning" | "ready" | "rejected"; url?: string };

/** Test accounts the mock adapter exposes to the account switcher (mock mode only). */
export type DemoAccount = { key: string; name: string; email: string; description: string; campSlug: string };
