// Account domain contract (ACC-01 to ACC-07). One method per endpoint in docs/api-contract.md.
import type { Session } from "../../contract";
import type {
  AuthSession,
  Correction,
  CorrectionInput,
  Mute,
  MyHousehold,
  NotificationPreferences,
  NotificationPreferencesUpdate,
  Profile,
  ProfileUpdate,
  PushSubscriptionInput,
} from "./types";

export interface AccountApi {
  // GET /me (profile fields), PATCH /me
  profile(session: Session): Promise<Profile>;
  updateProfile(session: Session, campId: string, input: ProfileUpdate): Promise<Profile>;

  // GET/PUT /camps/{campId}/me/notification-preferences (PUT with If-Match; 412 when stale)
  notificationPreferences(session: Session, campId: string): Promise<NotificationPreferences>;
  updateNotificationPreferences(
    session: Session,
    campId: string,
    input: NotificationPreferencesUpdate,
    ifMatch: string,
  ): Promise<NotificationPreferences>;
  // POST /me/push-subscriptions, DELETE /me/push-subscriptions
  addPushSubscription(session: Session, input: PushSubscriptionInput): Promise<void>;
  removePushSubscription(session: Session, endpoint: string): Promise<void>;
  // GET /camps/{campId}/me/mutes, DELETE /camps/{campId}/me/mutes/{muteId}
  mutes(session: Session, campId: string): Promise<Mute[]>;
  unmute(session: Session, campId: string, muteId: string): Promise<void>;

  // GET /camps/{campId}/me/household (404 no household; 403 roles without one)
  myHousehold(session: Session, campId: string): Promise<MyHousehold>;
  // GET/POST /camps/{campId}/me/household/corrections (POST: 409 duplicate), DELETE …/{id} (409 already_decided)
  householdCorrections(session: Session, campId: string): Promise<Correction[]>;
  requestCorrection(session: Session, campId: string, input: CorrectionInput, idempotencyKey: string): Promise<Correction>;
  withdrawCorrection(session: Session, campId: string, correctionId: string): Promise<void>;

  // PUT /me/password (403 invalid_password, 422 weak/reused/breached); signs out every other session
  changePassword(session: Session, input: { currentPassword: string; newPassword: string }): Promise<void>;
  // GET /auth/sessions, DELETE /auth/sessions/{sessionId}, DELETE /auth/sessions/others
  authSessions(session: Session): Promise<AuthSession[]>;
  revokeSession(session: Session, sessionId: string): Promise<void>;
  revokeOtherSessions(session: Session): Promise<{ revoked: number }>;

  // DELETE /camps/{campId}/me/membership (409 last_admin, cannot_leave)
  leaveCommunity(session: Session, campId: string): Promise<void>;
}
