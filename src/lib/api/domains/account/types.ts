// My Account (ACC-01 to ACC-07): profile, notification preferences, mutes, household corrections, password,
// sessions and leaving a community. Privacy and interests live in their own shared domains.

/** GET /me with the editable profile fields. Global: the same in every community. */
export type Profile = { id: string; name: string; email: string; phone?: string; bio?: string; avatarUrl?: string };

export type ProfileUpdate = {
  name: string;
  phone?: string;
  bio?: string;
  /** A ready upload (purpose avatar); null removes the photo; omitted keeps it. */
  avatarUploadId?: string | null;
};

export type NotificationCategoryKey =
  | "announcements"
  | "urgent"
  | "events"
  | "messages"
  | "groups"
  | "wall"
  | "committees"
  | "bus"
  | "facilities"
  | "school"
  | "maintenance"
  | "finance"
  | "home_connect";

export type NotificationChannels = { inApp: boolean; push: boolean; email: boolean };

export type NotificationCategoryPreference = NotificationChannels & {
  key: NotificationCategoryKey;
  label: string;
  /** Present only where "Mentions only" is offered (messages, groups, wall). */
  mentionsOnly?: boolean;
  /** Urgent and safety: in-app and push can't be turned off. */
  locked?: boolean;
};

export type QuietHours = { enabled: boolean; from: string; to: string };

export type NotificationPreferences = {
  categories: NotificationCategoryPreference[];
  quietHours: QuietHours;
  etag: string;
};

export type NotificationPreferencesUpdate = {
  categories: (NotificationChannels & { key: NotificationCategoryKey; mentionsOnly?: boolean })[];
  quietHours: QuietHours;
};

export type MuteTargetType = "conversation" | "group" | "post" | "committee" | "event" | "bus_channel";
export type Mute = { id: string; targetType: MuteTargetType; targetId: string; label: string; until?: string };

export type PushSubscriptionInput = { endpoint: string; p256dh?: string; auth?: string };

export type HouseholdMember = { personId: string; name: string; avatarUrl?: string; isGuardian: boolean; isMe: boolean };

/** GET /camps/{campId}/me/household. Adults only; children come only from the guardian-only children endpoint. */
export type MyHousehold = {
  id: string;
  houseNumber: string;
  membershipStatus: "active" | "pending_verification";
  members: HouseholdMember[];
  hasChildren: boolean;
  confirmedAt?: string;
  etag: string;
};

export type CorrectionField = "house_number" | "adult_name" | "phone" | "membership_status" | "add_member" | "remove_member" | "other";
export type CorrectionStatus = "open" | "approved" | "rejected" | "withdrawn";

export type Correction = {
  id: string;
  field: CorrectionField;
  memberId?: string;
  requestedValue?: string;
  note?: string;
  status: CorrectionStatus;
  reason?: string;
  createdAt: string;
  decidedAt?: string;
};

export type CorrectionInput = { field: CorrectionField; memberId?: string; requestedValue?: string; note?: string };

export const CORRECTION_FIELDS: { value: CorrectionField; label: string }[] = [
  { value: "house_number", label: "House number" },
  { value: "adult_name", label: "Adult name" },
  { value: "phone", label: "Phone number" },
  { value: "membership_status", label: "Membership status" },
  { value: "add_member", label: "Add a member" },
  { value: "remove_member", label: "Remove a member" },
  { value: "other", label: "Other" },
];

/** GET /auth/sessions */
export type AuthSession = { id: string; device: string; browser: string; location?: string; lastActiveAt: string; current: boolean };
