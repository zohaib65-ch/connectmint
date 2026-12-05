// Seed for the auth and onboarding mock. The tokens and codes below are the ones testers use
// (listed in docs/README.md); the UI never shows them.

import type { SeedPerson } from "../../mock/seed/people";
import type { RoleKey } from "../../types";

const DAY = 86_400_000;

/** Extra accounts used only by the auth flows. None of them appears in the "Sign in as" picker. */
export const authPeople: SeedPerson[] = [
  // Verified, no community yet: AUTH-08 empty state, and the owner of the valid reset link.
  { id: "u_lena", name: "Lena Fischer", email: "lena.fischer@example.com", directoryVisible: false, memberships: [] },
  // Registered but not verified; the current code is 246810.
  { id: "u_tariq", name: "Tariq Aziz", email: "tariq.aziz@example.com", directoryVisible: false, memberships: [] },
  // Registered, not verified, and the code has expired (410 until a new code is sent).
  { id: "u_chen", name: "Chen Wei", email: "chen.wei@example.com", directoryVisible: false, memberships: [] },
  // Locked after too many failed attempts (423).
  { id: "u_bilal", name: "Bilal Qureshi", email: "bilal.qureshi@alder.example", directoryVisible: false, memberships: [] },
  // Sign-in throttled (429, Retry-After 120).
  { id: "u_sofia", name: "Sofia Marin", email: "sofia.marin@alder.example", directoryVisible: false, memberships: [] },
  // Member of both camps with different roles: AUTH-08 lists two communities.
  {
    id: "u_grace_mensah",
    name: "Grace Mensah",
    email: "grace.mensah@example.com",
    directoryVisible: false,
    memberships: [
      { campId: "camp_alder", roles: ["resident"], status: "pending_verification" },
      { campId: "camp_birch", roles: ["camp_admin", "finance_officer"] },
    ],
  },
];

export const unverifiedSeed: { personId: string; code: string; expiresInMs: number }[] = [
  { personId: "u_tariq", code: "246810", expiresInMs: 7 * DAY },
  { personId: "u_chen", code: "246810", expiresInMs: -DAY },
];

export const lockedSeed = ["u_bilal"];
export const throttledSeed = ["u_sofia"];

export const VERIFICATION_CODE = "246810";

/** Passwords on the mock breach list (422 weak_password). */
export const breachedPasswords = ["password1234", "qwertyuiop12", "123456789012", "iloveyou1234", "letmein12345"];

export type SeedResetToken = { token: string; personId: string; expiresInMs: number; used: boolean };
export const resetTokenSeed: SeedResetToken[] = [
  { token: "reset-valid-3h8k", personId: "u_lena", expiresInMs: 2 * 3_600_000, used: false },
  { token: "reset-expired-7d2m", personId: "u_lena", expiresInMs: -3_600_000, used: false },
  { token: "reset-used-5q9w", personId: "u_lena", expiresInMs: 3_600_000, used: true },
];

export type SeedInvitation = {
  token: string;
  campId: string;
  email: string;
  role: RoleKey;
  householdId?: string;
  expiresInMs: number;
  status: "pending" | "used" | "revoked";
};
export const invitationSeed: SeedInvitation[] = [
  // Resident with a house, Birch Hollow, for a new account.
  {
    token: "inv-resident-8k2p",
    campId: "camp_birch",
    email: "hannah.whitfield@birch.example",
    role: "resident",
    householdId: "hh_b27",
    expiresInMs: 6 * DAY,
    status: "pending",
  },
  // Camp admin without a house, Alder Grove, for a new account.
  {
    token: "inv-admin-4m7q",
    campId: "camp_alder",
    email: "yusuf.rahimi@alder.example",
    role: "camp_admin",
    expiresInMs: 6 * DAY,
    status: "pending",
  },
  // Birch Hollow invitation for Noor, who belongs to Alder Grove only (account_exists signed out; accept signed in).
  {
    token: "inv-existing-2h6d",
    campId: "camp_birch",
    email: "noor.haddad@alder.example",
    role: "resident",
    expiresInMs: 6 * DAY,
    status: "pending",
  },
  {
    token: "inv-expired-9c1x",
    campId: "camp_alder",
    email: "omar.siddiqui@alder.example",
    role: "resident",
    householdId: "hh_118",
    expiresInMs: -2 * DAY,
    status: "pending",
  },
  {
    token: "inv-used-5t3w",
    campId: "camp_alder",
    email: "mariam.saleh@alder.example",
    role: "resident",
    householdId: "hh_221",
    expiresInMs: 3 * DAY,
    status: "used",
  },
  {
    token: "inv-revoked-1z4r",
    campId: "camp_birch",
    email: "oliver.grant@birch.example",
    role: "resident",
    expiresInMs: 3 * DAY,
    status: "revoked",
  },
];

export type SeedCode = {
  code: string;
  campId: string;
  requiresApproval: boolean;
  expiresInMs: number;
  uses: number;
  maxUses: number | null;
  /** Restricted to one house when set. */
  houseNumber?: string;
};
export const enrollmentCodeSeed: SeedCode[] = [
  { code: "ALDER-JOIN-2026", campId: "camp_alder", requiresApproval: false, expiresInMs: 90 * DAY, uses: 12, maxUses: null },
  { code: "BIRCH-NEWHOME", campId: "camp_birch", requiresApproval: true, expiresInMs: 60 * DAY, uses: 3, maxUses: 50 },
  { code: "ALDER-H305", campId: "camp_alder", requiresApproval: false, expiresInMs: 30 * DAY, uses: 0, maxUses: 4, houseNumber: "305" },
  { code: "ALDER-SPRING25", campId: "camp_alder", requiresApproval: false, expiresInMs: -40 * DAY, uses: 31, maxUses: null },
  { code: "BIRCH-OPEN-DAY", campId: "camp_birch", requiresApproval: false, expiresInMs: 20 * DAY, uses: 40, maxUses: 40 },
];
