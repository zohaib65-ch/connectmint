// Auth and onboarding domain types: password reset, invitations, enrollment codes, registration, verification.

import type { RoleKey } from "../../types";

export type CampPreview = { name: string; initials: string; brandColor: string; logoUrl?: string };

/** GET /invitations/{token}. `invitedEmail` is masked by the server. */
export type InvitationSummary = {
  camp: CampPreview & { slug: string };
  invitedEmail: string;
  role: RoleKey;
  roleLabel: string;
  household?: { houseNumber: string };
  expiresAt: string;
};

/** POST /invitations/{token}/accept. `token` is the new session when the server started one. */
export type InvitationAccepted = { campSlug: string; campName: string; token?: string };

/** POST /enrollment-codes/check */
export type EnrollmentCheck = {
  camp: CampPreview;
  requiresHouseNumber: boolean;
  requiresApproval: boolean;
  expiresAt: string;
};

/** POST /enrollment-codes/redeem */
export type EnrollmentRedeemed = { campSlug: string; campName: string; status: "active" | "pending_verification" };

/** A membership waiting for an admin to verify the household (from GET /me/memberships, status pending_verification). */
export type PendingMembership = CampPreview & { campId: string; slug: string; status: "pending_verification" };

export type RegisterInput = { name: string; email: string; password: string; acceptTerms: boolean };
