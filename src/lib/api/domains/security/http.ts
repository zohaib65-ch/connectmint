import "server-only";
import { get, post, request } from "../../http/core";
import type { SecurityApi } from "./contract";

export const securityHttp: SecurityApi = {
  mfaStatus: (s) => get(s, "/me/mfa"),
  startMfaSetup: (s) => post(s, "/me/mfa/setup", {}),
  confirmMfaSetup: (s, code) => post(s, "/me/mfa/confirm", { code }),
  regenerateMfaBackupCodes: (s, code) => post(s, "/me/mfa/backup-codes", { code }),
  disableMfa: (s, code) => request<never>(s, "DELETE", "/me/mfa", { code }).then(() => get(s, "/me/mfa")),
  mfaChallenge: (s) => get(s, "/auth/mfa/challenge"),
  verifyMfaChallenge: (s, code) => post(s, "/auth/mfa/verify", { code }),
  signFileUrl: (s, url) => post(s, "/files/sign", { url }),
};
