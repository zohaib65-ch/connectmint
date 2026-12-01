import "server-only";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay, personFrom, tokenFor } from "../../mock/core";
import type { SeedPerson } from "../../mock/seed/people";
import { DEMO_PASSWORD } from "../../mock/seed/people";
import { store } from "../../mock/store";
import { roleLabels } from "@/lib/permissions/keys";
import type { OnboardingApi } from "./contract";
import {
  authPeople,
  breachedPasswords,
  enrollmentCodeSeed,
  invitationSeed,
  lockedSeed,
  resetTokenSeed,
  throttledSeed,
  unverifiedSeed,
  VERIFICATION_CODE,
} from "./seed";
import type { PendingMembership } from "./types";

const MINUTE = 60_000;

/**
 * Auth state for the mock. Building it also adds the auth-only accounts to the core store's people,
 * so sessions for them (and for anyone who registers) resolve like any other account.
 */
export const authDb = defineDomainStore("onboarding", () => {
  const now = Date.now();
  const people = store().people;
  for (const p of authPeople) if (!people.some((x) => x.id === p.id)) people.push(structuredClone(p));
  return {
    passwords: new Map<string, string>(),
    unverified: new Map(unverifiedSeed.map((u) => [u.personId, { code: u.code, expiresAt: now + u.expiresInMs }])),
    locked: new Set(lockedSeed),
    throttled: new Set(throttledSeed),
    resetTokens: new Map(resetTokenSeed.map((t) => [t.token, { personId: t.personId, expiresAt: now + t.expiresInMs, used: t.used }])),
    invitations: new Map(invitationSeed.map((i) => [i.token, { ...i, expiresAt: now + i.expiresInMs }])),
    codes: new Map(enrollmentCodeSeed.map((c) => [c.code, { ...c, expiresAt: now + c.expiresInMs }])),
    forgotLog: new Map<string, number[]>(),
    resendLog: new Map<string, number[]>(),
    codeFails: new Map<string, number>(),
  };
});

const rateLimited = (title: string, detail: string, retryAfter: number) =>
  problem(429, "rate_limited", title, detail, { current: { retryAfter } });

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}•••@${domain}`;
}

function findByEmail(email: string): SeedPerson | undefined {
  authDb();
  const e = email.trim().toLowerCase();
  return store().people.find((p) => p.email.toLowerCase() === e);
}

/** Core sign-in support: the mock password for a person (registered accounts set their own). */
export function passwordOf(personId: string): string {
  return authDb().passwords.get(personId) ?? DEMO_PASSWORD;
}

export function isVerified(personId: string): boolean {
  return !authDb().unverified.has(personId);
}

/** Core sign-in support: 423 / 429 for the seeded locked and throttled accounts. */
export function signInGuard(personId: string): void {
  const db = authDb();
  if (db.locked.has(personId))
    throw problem(
      423,
      "account_locked",
      "Account locked",
      "This account is locked after too many failed sign-in attempts. Reset your password to unlock it.",
    );
  if (db.throttled.has(personId)) throw rateLimited("Too many attempts", "Too many attempts. Try again in 2 minutes.", 120);
}

function checkPassword(password: string | undefined, field = "password") {
  const p = password ?? "";
  if (p.length < 12) throw validation([{ field, code: "too_short", message: "Use at least 12 characters." }]);
  if (p.length > 128) throw validation([{ field, code: "too_long", message: "Use 128 characters or fewer." }]);
  if (breachedPasswords.includes(p.toLowerCase()))
    throw problem(422, "weak_password", "Choose a different password", undefined, {
      errors: [{ field, code: "weak_password", message: "This password has appeared in a data breach. Choose a different one." }],
    });
}

function checkName(name: string | undefined) {
  const n = (name ?? "").trim();
  if (n.length < 2) throw validation([{ field: "name", code: "required", message: "Enter your full name." }]);
  if (n.length > 80) throw validation([{ field: "name", code: "too_long", message: "Use 80 characters or fewer." }]);
  return n;
}

function newPerson(name: string, email: string, password: string): SeedPerson {
  const person: SeedPerson = {
    id: `u_${crypto.randomUUID().slice(0, 10)}`,
    name,
    email: email.trim().toLowerCase(),
    directoryVisible: false,
    memberships: [],
  };
  store().people.push(person);
  authDb().passwords.set(person.id, password);
  return person;
}

function camp(campId: string) {
  const c = store().camps.find((x) => x.id === campId);
  if (!c) throw notFound();
  return c;
}

const preview = (c: ReturnType<typeof camp>) => ({ name: c.name, initials: c.initials, brandColor: c.brandColor });

function liveInvitation(token: string) {
  const inv = authDb().invitations.get(token);
  if (!inv || inv.status === "revoked") throw problem(404, "invalid_token", "Invitation not found", "This invitation link isn't valid.");
  if (inv.status === "used") throw conflict("invitation_used", "This invitation was already used.");
  if (inv.expiresAt < Date.now()) throw problem(410, "invitation_expired", "Invitation expired", "This invitation has expired.");
  return inv;
}

function rateKey(session: Session) {
  return session.token ?? "anonymous";
}

function liveCode(session: Session, raw: string) {
  const db = authDb();
  const code = raw.trim().toUpperCase();
  const key = rateKey(session);
  const entry = db.codes.get(code);
  if (!entry) {
    const fails = (db.codeFails.get(key) ?? 0) + 1;
    db.codeFails.set(key, fails);
    if (fails >= 5) {
      db.codeFails.set(key, 0);
      throw rateLimited("Too many tries", "Too many tries. Try again in 5 minutes.", 300);
    }
    throw problem(404, "invalid_code", "Code not found", undefined, {
      errors: [
        { field: "code", code: "invalid_code", message: "We couldn't find that code. Check it with your camp admin and try again." },
      ],
    });
  }
  db.codeFails.delete(key);
  const c = camp(entry.campId);
  if (entry.expiresAt < Date.now())
    throw problem(410, "code_expired", "Code expired", undefined, {
      errors: [{ field: "code", code: "code_expired", message: "This code has expired. Ask your camp admin for a new one." }],
    });
  if (entry.maxUses !== null && entry.uses >= entry.maxUses)
    throw problem(409, "code_exhausted", "Code used up", undefined, {
      errors: [{ field: "code", code: "code_exhausted", message: "This code has reached its limit. Ask your camp admin for a new one." }],
    });
  return { entry, camp: c };
}

function throttle(log: Map<string, number[]>, key: string, max: number, windowMs: number): number | null {
  const now = Date.now();
  const recent = (log.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    log.set(key, recent);
    return Math.max(1, Math.ceil((recent[0]! + windowMs - now) / 1000));
  }
  recent.push(now);
  log.set(key, recent);
  return null;
}

export const onboardingMock: OnboardingApi = {
  async forgotPassword({ email }) {
    await delay();
    const wait = throttle(authDb().forgotLog, email.trim().toLowerCase(), 3, 10 * MINUTE);
    if (wait) throw rateLimited("Too many requests", `You've asked for several links. Try again in ${Math.ceil(wait / 60)} minutes.`, wait);
    // 202 whether or not the account exists (no account enumeration). The mock sends nothing.
  },

  async checkResetToken({ token }) {
    await delay();
    const t = authDb().resetTokens.get(token);
    if (!t) throw problem(404, "invalid_token", "Link not valid", "This reset link isn't valid.");
    if (t.used) throw conflict("token_used", "This reset link was already used.");
    if (t.expiresAt < Date.now()) throw problem(410, "token_expired", "Link expired", "This reset link has expired.");
    return { expiresAt: new Date(t.expiresAt).toISOString() };
  },

  async resetPassword({ token, password }) {
    await delay();
    const db = authDb();
    const t = db.resetTokens.get(token);
    if (!t) throw problem(404, "invalid_token", "Link not valid", "This reset link isn't valid.");
    if (t.used) throw conflict("token_used", "This reset link was already used.");
    if (t.expiresAt < Date.now()) throw problem(410, "token_expired", "Link expired", "This reset link has expired.");
    checkPassword(password);
    t.used = true;
    db.passwords.set(t.personId, password);
    db.locked.delete(t.personId);
  },

  async register({ name, email, password, acceptTerms }) {
    await delay();
    const cleanName = checkName(name);
    const e = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254)
      throw validation([{ field: "email", code: "invalid", message: "Enter an email address like name@example.com." }]);
    checkPassword(password);
    if (!acceptTerms) throw validation([{ field: "acceptTerms", code: "required", message: "Agree to the terms to create your account." }]);
    if (findByEmail(e))
      throw problem(409, "email_taken", "Email already registered", undefined, {
        errors: [{ field: "email", code: "email_taken", message: "An account with this email already exists. Sign in instead." }],
      });
    const person = newPerson(cleanName, e, password);
    authDb().unverified.set(person.id, { code: VERIFICATION_CODE, expiresAt: Date.now() + 10 * MINUTE });
    return { userId: person.id, token: tokenFor(person.id) };
  },

  async verifyEmail(session, { code }) {
    await delay();
    const person = personFrom(session);
    const db = authDb();
    const pending = db.unverified.get(person.id);
    if (!pending) return;
    if (pending.expiresAt < Date.now())
      throw problem(410, "code_expired", "Code expired", "This code has expired. Send a new code and enter it within 10 minutes.");
    if (code !== pending.code)
      throw problem(422, "invalid_code", "Code doesn't match", undefined, {
        errors: [
          { field: "code", code: "invalid_code", message: "That code doesn't match. Check the latest email from us and try again." },
        ],
      });
    db.unverified.delete(person.id);
  },

  async resendVerification(session) {
    await delay();
    const person = personFrom(session);
    const db = authDb();
    const pending = db.unverified.get(person.id);
    if (!pending) return;
    const wait = throttle(db.resendLog, person.id, 3, 10 * MINUTE);
    if (wait) throw rateLimited("Too many requests", `Too many tries. Try again in ${Math.ceil(wait / 60)} minutes.`, wait);
    // Mock: the new code is always the seeded verification code, valid for 10 minutes.
    db.unverified.set(person.id, { code: VERIFICATION_CODE, expiresAt: Date.now() + 10 * MINUTE });
  },

  async invitation(_session, token) {
    await delay();
    const inv = liveInvitation(token);
    const c = camp(inv.campId);
    const household = inv.householdId ? store().households.find((h) => h.id === inv.householdId) : undefined;
    return {
      camp: { ...preview(c), slug: c.slug },
      invitedEmail: maskEmail(inv.email),
      role: inv.role,
      roleLabel: roleLabels[inv.role],
      household: household ? { houseNumber: household.houseNumber } : undefined,
      expiresAt: new Date(inv.expiresAt).toISOString(),
    };
  },

  async acceptInvitation(session, token, input) {
    await delay();
    const inv = liveInvitation(token);
    const c = camp(inv.campId);
    let person: SeedPerson;
    let newToken: string | undefined;
    if (session.token) {
      person = personFrom(session);
      if (person.email.toLowerCase() !== inv.email.toLowerCase())
        throw conflict("email_mismatch", `This invitation was sent to ${maskEmail(inv.email)}.`);
    } else {
      if (findByEmail(inv.email))
        throw conflict("account_exists", "You already have a ConnectMint account with this email. Sign in to accept the invitation.");
      const name = checkName(input.name);
      checkPassword(input.password);
      person = newPerson(name, inv.email, input.password!);
      newToken = tokenFor(person.id);
    }
    // Only this camp changes; the person's other memberships are untouched (test 15).
    const existing = person.memberships.find((m) => m.campId === c.id);
    if (existing) {
      if (!existing.roles.includes(inv.role)) existing.roles.push(inv.role);
    } else {
      person.memberships.push({ campId: c.id, roles: [inv.role], householdId: inv.householdId });
    }
    inv.status = "used";
    // Accepting an invitation verifies the email (rule 8).
    authDb().unverified.delete(person.id);
    return { campSlug: c.slug, campName: c.name, token: newToken };
  },

  async checkEnrollmentCode(session, { code }) {
    await delay();
    const { entry, camp: c } = liveCode(session, code);
    return {
      camp: preview(c),
      requiresHouseNumber: true,
      requiresApproval: entry.requiresApproval,
      expiresAt: new Date(entry.expiresAt).toISOString(),
    };
  },

  async redeemEnrollmentCode(session, { code, houseNumber }) {
    await delay();
    const person = personFrom(session);
    if (!isVerified(person.id)) throw forbidden("Verify your email before you join a community.");
    const { entry, camp: c } = liveCode(session, code);
    const house = houseNumber.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,10}$/.test(house))
      throw validation([{ field: "houseNumber", code: "invalid", message: "Enter your house number, as shown on your gate." }]);
    const household = store().households.find((h) => h.campId === c.id && h.houseNumber.toUpperCase() === house);
    if (!household || (entry.houseNumber && entry.houseNumber !== house))
      throw validation([
        {
          field: "houseNumber",
          code: "unknown_house",
          message: `House ${house} isn't in this camp. Check the number or ask your camp admin.`,
        },
      ]);
    const db = authDb();
    if (person.memberships.some((m) => m.campId === c.id))
      throw conflict("already_member", `You're already a member of ${c.name}.`);
    entry.uses += 1;
    if (entry.requiresApproval) {
      person.memberships.push({ campId: c.id, roles: ["resident"], householdId: household.id, status: "pending_verification" });
      return { campSlug: c.slug, campName: c.name, status: "pending_verification" };
    }
    person.memberships.push({ campId: c.id, roles: ["resident"], householdId: household.id });
    return { campSlug: c.slug, campName: c.name, status: "active" };
  },

  async pendingMemberships(session) {
    await delay();
    const person = personFrom(session);
    return person.memberships
      .filter((m) => m.status === "pending_verification")
      .map((m): PendingMembership => {
        const c = camp(m.campId);
        return { ...preview(c), campId: c.id, slug: c.slug, status: "pending_verification" };
      });
  },
};
