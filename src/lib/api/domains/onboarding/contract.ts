// Auth and onboarding domain contract (AUTH-02..AUTH-08). One method per endpoint in docs/api-contract.md.

import type { Session } from "../../contract";
import type { EnrollmentCheck, EnrollmentRedeemed, InvitationAccepted, InvitationSummary, PendingMembership, RegisterInput } from "./types";

export interface OnboardingApi {
  /** POST /auth/password/forgot — always resolves (202) unless rate limited (429). */
  forgotPassword(input: { email: string }): Promise<void>;
  /** POST /auth/password/reset/check */
  checkResetToken(input: { token: string }): Promise<{ expiresAt: string }>;
  /** POST /auth/password/reset */
  resetPassword(input: { token: string; password: string }): Promise<void>;
  /** POST /auth/register — 201 with a new, unverified session. */
  register(input: RegisterInput): Promise<{ userId: string; token: string }>;
  /** POST /auth/verification */
  verifyEmail(session: Session, input: { code: string }): Promise<void>;
  /** POST /auth/verification/resend */
  resendVerification(session: Session): Promise<void>;
  /** GET /invitations/{token} */
  invitation(session: Session, token: string): Promise<InvitationSummary>;
  /** POST /invitations/{token}/accept — `{ name, password }` for a new account, `{}` when signed in. */
  acceptInvitation(session: Session, token: string, input: { name?: string; password?: string }): Promise<InvitationAccepted>;
  /** POST /enrollment-codes/check */
  checkEnrollmentCode(session: Session, input: { code: string }): Promise<EnrollmentCheck>;
  /** POST /enrollment-codes/redeem */
  redeemEnrollmentCode(session: Session, input: { code: string; houseNumber: string }): Promise<EnrollmentRedeemed>;
  /** GET /me/memberships, filtered to status pending_verification. */
  pendingMemberships(session: Session): Promise<PendingMembership[]>;
}
