// Security (M4 Batch 6): two-step verification (MFA) for privileged people and signed file links.

export type MfaStatus = {
  enrolled: boolean;
  /** Owners, admins and finance roles in any app must use two-step verification. */
  required: boolean;
  /** Why it's required, for example "Camp admin, Stephanie" or "Owner, Harbor & Pine Cleaning". */
  reasons: string[];
  method: "authenticator" | null;
  enrolledOn: string | null;
  backupCodesLeft: number;
  /** Days left before a required person must set it up (then sign-in asks for setup first). */
  graceDaysLeft: number | null;
};
export type MfaSetup = { secret: string; otpauthUri: string; account: string; /** PNG data URL of the otpauth QR code. */ qrDataUrl: string };
export type MfaEnrolled = { status: MfaStatus; backupCodes: string[] };
export type MfaChallenge = { needed: boolean; status: MfaStatus };

export type SignedFile = { url: string; expiresAt: string };
