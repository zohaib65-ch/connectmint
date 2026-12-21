// Security demo data (M4 Batch 6). Demo mode has no real authenticator app to scan with, so the mock accepts this
// code wherever a 6-digit authenticator code is asked for. Priyanka (finance, Harbor & Pine) is already enrolled, so
// a password sign-in as her shows the two-step challenge; her backup codes work once each.

export const MOCK_MFA_CODE = "123456";

export const seedMfa: { personId: string; enrolledDaysAgo: number; backupCodes: string[] }[] = [
  { personId: "u_biz_priyanka", enrolledDaysAgo: 60, backupCodes: ["7KQ2-M9XD", "P4LW-83ZT", "R6NB-2HVA", "X9CE-5JQM", "D3TF-7WKP", "H8YG-4MRS"] },
];
