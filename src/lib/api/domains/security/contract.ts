// Security contract (M4 Batch 6; docs/api-contract.md § Security). 422 invalid_code for a wrong code, 409
// mfa_required when a required person tries to turn it off, 404 for a file the caller can't open.
import type { Session } from "../../contract";
import type { MfaChallenge, MfaEnrolled, MfaSetup, MfaStatus, SignedFile } from "./types";

export interface SecurityApi {
  // GET /me/mfa
  mfaStatus(session: Session): Promise<MfaStatus>;
  // POST /me/mfa/setup → secret and otpauth URI (shown as a QR code)
  startMfaSetup(session: Session): Promise<MfaSetup>;
  // POST /me/mfa/confirm { code } → backup codes, shown once
  confirmMfaSetup(session: Session, code: string): Promise<MfaEnrolled>;
  // POST /me/mfa/backup-codes → a new set (the old set stops working)
  regenerateMfaBackupCodes(session: Session, code: string): Promise<MfaEnrolled>;
  // DELETE /me/mfa { code } (409 mfa_required for privileged roles)
  disableMfa(session: Session, code: string): Promise<MfaStatus>;
  // GET /auth/mfa/challenge, POST /auth/mfa/verify { code | backupCode }: the step after password sign-in
  mfaChallenge(session: Session): Promise<MfaChallenge>;
  verifyMfaChallenge(session: Session, code: string): Promise<{ verified: true; backupCodeUsed: boolean }>;
  // POST /files/sign { url } → a short-lived signed URL (5 minutes)
  signFileUrl(session: Session, url: string): Promise<SignedFile>;
}
