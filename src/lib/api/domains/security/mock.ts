// Security mock (M4 Batch 6): two-step verification for privileged people and signed file links.
// - Privileged: camp admins, finance officers and platform admins; business owners, admins and finance; household
//   owners. They must set up an authenticator app (14 days' grace), then every password sign-in asks for a code.
// - Demo mode accepts the code in MOCK_MFA_CODE for any authenticator (there is no real app to scan with), plus the
//   person's unused backup codes (each works once).
// - Files open through a signed URL that expires after 5 minutes; a caller who isn't signed in gets 401.

import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { conflict, validation } from "../../errors";
import { defineDomainStore, delay, personFrom } from "../../mock/core";
import { store } from "../../mock/store";

import { MOCK_MFA_CODE, seedMfa } from "@/demo-data/security";
import { businessesDb } from "../businesses/mock";
import { householdsDb } from "../households/mock";
import type { SecurityApi } from "./contract";
import type { MfaStatus } from "./types";

const GRACE_DAYS = 14;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const secret = () => Array.from(randomBytes(20), (b) => B32[b % 32]).join("");
const backupCodes = () => Array.from({ length: 8 }, () => randomBytes(4).toString("hex").toUpperCase().replace(/(.{4})/, "$1-"));

type Stored = { enrolledOn: string | null; secret: string | null; pendingSecret: string | null; codes: string[] };

function build() {
  const people = new Map<string, Stored>();
  for (const s of seedMfa) people.set(s.personId, { enrolledOn: new Date(Date.now() - s.enrolledDaysAgo * 86_400_000).toISOString(), secret: secret(), pendingSecret: null, codes: [...s.backupCodes] });
  return { people, verifiedTokens: new Set<string>(), signKey: randomBytes(16).toString("hex") };
}
const db = defineDomainStore("security", build);

const CAMP_PRIVILEGED: Record<string, string> = { camp_admin: "Camp admin", finance_officer: "Finance officer", platform_admin: "Platform admin" };
const BIZ_PRIVILEGED: Record<string, string> = { owner: "Owner", admin: "Admin", finance: "Finance" };

function reasonsFor(personId: string): string[] {
  const person = store().people.find((p) => p.id === personId);
  const out: string[] = [];
  for (const m of person?.memberships ?? [])
    for (const r of m.roles) if (CAMP_PRIVILEGED[r]) out.push(r === "platform_admin" ? "Platform admin" : `${CAMP_PRIVILEGED[r]}, ${store().camps.find((c) => c.id === m.campId)?.name ?? "camp"}`);
  const biz = businessesDb();
  for (const m of biz.members.values())
    if (m.personId === personId && m.status === "active" && BIZ_PRIVILEGED[m.role]) out.push(`${BIZ_PRIVILEGED[m.role]}, ${biz.businesses.get(m.businessId)?.name ?? "business"}`);
  const hh = householdsDb();
  for (const m of hh.members.values()) if (m.personId === personId && m.status === "active" && m.role === "owner") out.push(`Owner, ${hh.households.get(m.householdId)?.name ?? "household"}`);
  return [...new Set(out)];
}

function entry(personId: string): Stored {
  let e = db().people.get(personId);
  if (!e) {
    e = { enrolledOn: null, secret: null, pendingSecret: null, codes: [] };
    db().people.set(personId, e);
  }
  return e;
}

function statusOf(personId: string): MfaStatus {
  const e = entry(personId);
  const reasons = reasonsFor(personId);
  return {
    enrolled: Boolean(e.enrolledOn),
    required: reasons.length > 0,
    reasons,
    method: e.enrolledOn ? "authenticator" : null,
    enrolledOn: e.enrolledOn,
    backupCodesLeft: e.codes.length,
    graceDaysLeft: reasons.length > 0 && !e.enrolledOn ? GRACE_DAYS : null,
  };
}

const bad = () => validation([{ field: "code", code: "invalid_code", message: "That code didn't work. Enter the 6-digit code from your authenticator app." }]);
const normal = (code: string) => code.trim().toUpperCase().replace(/\s/g, "");

/** An authenticator code (6 digits) or, when allowed, one unused backup code (used up). */
function check(e: Stored, code: string, allowBackup: boolean): { backup: boolean } {
  const c = normal(code);
  if (/^\d{6}$/.test(c)) {
    if (c !== MOCK_MFA_CODE) throw bad();
    return { backup: false };
  }
  const i = allowBackup ? e.codes.findIndex((x) => x.replace("-", "") === c.replace("-", "")) : -1;
  if (i < 0) throw bad();
  e.codes.splice(i, 1);
  return { backup: true };
}

export const securityMock: SecurityApi = {
  async mfaStatus(session) {
    await delay();
    return statusOf(personFrom(session).id);
  },

  async startMfaSetup(session) {
    await delay();
    const person = personFrom(session);
    const e = entry(person.id);
    e.pendingSecret = secret();
    const issuer = "CollabMint";
    const otpauthUri = `otpauth://totp/${issuer}:${encodeURIComponent(person.email)}?secret=${e.pendingSecret}&issuer=${issuer}&digits=6&period=30`;
    return { secret: e.pendingSecret, account: person.email, otpauthUri, qrDataUrl: await QRCode.toDataURL(otpauthUri, { margin: 1, width: 200 }) };
  },

  async confirmMfaSetup(session, code) {
    await delay();
    const person = personFrom(session);
    const e = entry(person.id);
    if (!e.pendingSecret) throw conflict("setup_expired", "Start the setup again to get a new QR code.");
    check(e, code, false);
    e.secret = e.pendingSecret;
    e.pendingSecret = null;
    e.enrolledOn = new Date().toISOString();
    e.codes = backupCodes();
    if (session.token) db().verifiedTokens.add(session.token);
    return { status: statusOf(person.id), backupCodes: [...e.codes] };
  },

  async regenerateMfaBackupCodes(session, code) {
    await delay();
    const person = personFrom(session);
    const e = entry(person.id);
    if (!e.enrolledOn) throw conflict("not_enrolled", "Set up two-step verification first.");
    check(e, code, false);
    e.codes = backupCodes();
    return { status: statusOf(person.id), backupCodes: [...e.codes] };
  },

  async disableMfa(session, code) {
    await delay();
    const person = personFrom(session);
    const e = entry(person.id);
    if (statusOf(person.id).required) throw conflict("mfa_required", "Your role requires two-step verification, so it can't be turned off.");
    check(e, code, true);
    Object.assign(e, { enrolledOn: null, secret: null, codes: [] });
    return statusOf(person.id);
  },

  async mfaChallenge(session) {
    await delay();
    const person = personFrom(session);
    const status = statusOf(person.id);
    return { needed: status.enrolled && !db().verifiedTokens.has(session.token ?? ""), status };
  },

  async verifyMfaChallenge(session, code) {
    await delay();
    const person = personFrom(session);
    const e = entry(person.id);
    if (!e.enrolledOn) throw conflict("not_enrolled", "Two-step verification isn't set up for this account.");
    const { backup } = check(e, code, true);
    db().verifiedTokens.add(session.token ?? "");
    return { verified: true, backupCodeUsed: backup };
  },

  async signFileUrl(session, url) {
    await delay();
    const person = personFrom(session);
    if (!url.startsWith("/") && !/^https:\/\//.test(url)) throw validation([{ field: "url", code: "invalid", message: "This file can't be opened." }]);
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    const sig = createHmac("sha256", db().signKey).update(`${person.id}|${url}|${expiresAt}`).digest("hex").slice(0, 32);
    const sep = url.includes("?") ? "&" : "?";
    return { url: `${url}${sep}expires=${encodeURIComponent(expiresAt)}&sig=${sig}`, expiresAt };
  },
};
