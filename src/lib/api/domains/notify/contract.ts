// Shared notifications contract (M4 Batch 6; docs/api-contract.md § Notifications). 404 when the caller isn't a
// member of the tenant (no notifications from another app or tenant), 403 for admin pages without the admin role,
// 409 stale on an old If-Match version.
import type { Session } from "../../contract";
import type { NotifyAdminView, NotifyAutomation, NotifyAutomationView, NotifyDevice, NotifyInbox, NotifyPrefs, NotifyPrefsInput, NotifySide, NotifyTemplate, NotifyTemplateInput } from "./types";

export interface NotifyApi {
  // GET /notify/{suite}/{tenantId}/inbox?filter=all|unread|urgent
  notifyInbox(session: Session, side: NotifySide, filter: "all" | "unread" | "urgent"): Promise<NotifyInbox>;
  // POST /notify/{suite}/{tenantId}/inbox/read { ids | "all" }
  notifyMarkRead(session: Session, side: NotifySide, ids: string[] | "all"): Promise<{ unreadCount: number }>;
  // PUT /notify/{suite}/{tenantId}/mutes/{category} { muted }
  notifyMuteCategory(session: Session, side: NotifySide, category: string, muted: boolean): Promise<{ mutedCategories: string[] }>;
  // GET/PUT /notify/{suite}/{tenantId}/preferences (If-Match)
  notifyPrefs(session: Session, side: NotifySide): Promise<NotifyPrefs>;
  updateNotifyPrefs(session: Session, side: NotifySide, input: NotifyPrefsInput, version: number): Promise<NotifyPrefs>;
  // GET /me/devices, DELETE /me/devices/{id}
  notifyDevices(session: Session): Promise<NotifyDevice[]>;
  revokeNotifyDevice(session: Session, deviceId: string): Promise<NotifyDevice[]>;
  // GET /notify/{suite}/{tenantId}/admin (templates and delivery log); PUT …/admin/templates/{id} (If-Match)
  notifyAdmin(session: Session, side: NotifySide): Promise<NotifyAdminView>;
  // GET /notify/businessconnect/{businessId}/automations; PUT …/automations/{id} { enabled, offsetHours } (If-Match)
  notifyAutomations(session: Session, side: NotifySide): Promise<NotifyAutomationView>;
  updateNotifyAutomation(session: Session, side: NotifySide, automationId: string, input: { enabled: boolean; offsetHours: number }, version: number): Promise<NotifyAutomation>;
  updateNotifyTemplate(session: Session, side: NotifySide, templateId: string, input: NotifyTemplateInput, version: number): Promise<NotifyTemplate>;
}
