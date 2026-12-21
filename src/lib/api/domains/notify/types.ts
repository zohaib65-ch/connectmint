// Shared notifications (M4 Batch 6): one module for CampConnect, HomeConnect and BusinessConnect. Every call names
// the side `{ suite, tenantId }`; a person only ever reads the inbox of a tenant they belong to, so notifications never
// cross apps or tenants. Devices belong to the person (one list across apps).

export type NotifySuite = "campconnect" | "homeconnect" | "businessconnect";
export type NotifySide = { suite: NotifySuite; tenantId: string };
export type NotifyChannel = "inApp" | "push" | "email";

export type NotifyItem = {
  id: string;
  category: string;
  categoryLabel: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  urgent: boolean;
  /** In-app deep link, relative to the suite's base path (the page adds the base). */
  link: string;
  muted: boolean;
};

export type NotifyInbox = { tenantName: string; items: NotifyItem[]; unreadCount: number; mutedCategories: string[]; categories: { key: string; label: string }[] };

export type NotifyCategoryPref = { key: string; label: string; description: string; locked: boolean; inApp: boolean; push: boolean; email: boolean };
export type NotifyPrefs = {
  categories: NotifyCategoryPref[];
  quietHours: { enabled: boolean; start: string; end: string };
  /** How non-urgent email and push are delivered. Urgent and safety alerts always go at once. */
  delivery: { mode: "instant" | "hourly" | "daily"; dailyAt: string };
  /** What is waiting because of quiet hours or a digest, and when it will go. */
  scheduled: { id: string; title: string; channel: NotifyChannel; deliverAt: string; reason: "quiet_hours" | "digest" }[];
  timeZone: string;
  version: number;
};
export type NotifyPrefsInput = Omit<NotifyPrefs, "scheduled" | "timeZone" | "version" | "categories"> & { categories: { key: string; inApp: boolean; push: boolean; email: boolean }[] };

export type NotifyDevice = { id: string; name: string; platform: "ios" | "android" | "desktop"; browser: string; addedOn: string; lastSeen: string; status: "active" | "revoked"; current: boolean };

export type NotifyTemplate = {
  id: string;
  key: string;
  category: string;
  categoryLabel: string;
  channels: NotifyChannel[];
  title: string;
  body: string;
  /** What a locked phone shows. Templates touching children, health or location never show details here. */
  lockScreen: string;
  sensitive: boolean;
  audience: string;
  enabled: boolean;
  updatedOn: string;
  version: number;
};
export type NotifyTemplateInput = { title: string; body: string; enabled: boolean };

export type NotifyDeliveryStatus = "delivered" | "queued" | "held_quiet_hours" | "failed" | "suppressed";
export type NotifyDelivery = {
  id: string;
  at: string;
  template: string;
  recipient: string;
  channel: NotifyChannel;
  status: NotifyDeliveryStatus;
  /** The payload a device received (lock-screen text for push). */
  payload: string;
  detail: string;
};
export type NotifyAdminView = { tenantName: string; templates: NotifyTemplate[]; log: NotifyDelivery[]; canEdit: boolean };

/** Automation (BusinessConnect module): reminders and follow-ups that run on their own, sent through this module. */
export type NotifyAutomation = {
  id: string;
  name: string;
  trigger: string;
  action: string;
  channels: NotifyChannel[];
  /** Hours before (negative) or after (positive) the trigger. */
  offsetHours: number;
  enabled: boolean;
  runs7d: number;
  lastRunAt: string | null;
  version: number;
};
export type NotifyAutomationView = { items: NotifyAutomation[]; canEdit: boolean };
