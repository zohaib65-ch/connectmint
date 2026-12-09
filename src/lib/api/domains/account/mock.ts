import "server-only";
import { mockUploadUrl } from "../../mock/uploads";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay, memberCamp, personFrom } from "../../mock/core";
import { DEMO_PASSWORD } from "@/demo-data/people";
import { store } from "../../mock/store";
import type { AccountApi } from "./contract";
import {
  breachedPasswords,
  categoryLabels,
  correctionSeed,
  MENTIONS_CATEGORIES,
  muteSeed,
  profileSeed,
  sessionSeed,
  type SeedCorrection,
} from "@/demo-data/account";
import type {
  AuthSession,
  Correction,
  Mute,
  NotificationCategoryKey,
  NotificationCategoryPreference,
  NotificationPreferences,
  QuietHours,
} from "./types";

type StoredPrefs = { categories: NotificationCategoryPreference[]; quietHours: QuietHours; version: number };

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const days = (n: number) => n * 24 * 60;

/** Exported for tests. Rebuilt by "Reset demo data". */
export const accountDb = defineDomainStore("account", () => ({
  profiles: new Map(Object.entries(profileSeed).map(([id, p]) => [id, { ...p } as { phone?: string; bio?: string; avatarUrl?: string }])),
  prefs: new Map<string, StoredPrefs>(),
  mutes: new Map<string, Mute[]>(
    Object.entries(muteSeed).map(([personId, list]) => [
      `camp_alder:${personId}`,
      list.map(({ untilDays, ...m }) => ({
        ...m,
        until: untilDays ? new Date(Date.now() + days(untilDays) * 60_000).toISOString() : undefined,
      })),
    ]),
  ),
  corrections: correctionSeed.map((c) => ({ ...c, campId: "camp_alder" })) as (SeedCorrection & { campId: string; createdAt?: string })[],
  sessions: new Map<string, AuthSession[]>(),
  passwords: new Map<string, string>(),
  pushEndpoints: new Map<string, Set<string>>(),
  idempotency: new Map<string, Correction>(),
  sequence: 0,
}));

const etagOf = (v: number) => `W/"${v}"`;

function categoriesFor(campId: string, personId: string): NotificationCategoryKey[] {
  const s = store();
  const person = s.people.find((p) => p.id === personId)!;
  const m = person.memberships.find((x) => x.campId === campId)!;
  const household = s.households.find((h) => h.id === m.householdId);
  const roles = m.roles;
  const keys: NotificationCategoryKey[] = ["announcements", "urgent", "events", "messages"];
  if (household) keys.push("groups", "wall");
  if (household || roles.includes("committee_chair") || roles.includes("committee_member")) keys.push("committees");
  if (household?.busStatus === "enrolled" || roles.includes("bus_volunteer") || m.coordinatorArea === "bus") keys.push("bus");
  if (household) keys.push("facilities");
  if (household?.children.length) keys.push("school");
  keys.push("maintenance");
  if (household || roles.includes("finance_officer")) keys.push("finance");
  if (household || roles.includes("household_staff")) keys.push("home_connect");
  return keys;
}

function prefsFor(campId: string, personId: string): StoredPrefs {
  const key = `${campId}:${personId}`;
  const db = accountDb();
  let prefs = db.prefs.get(key);
  if (!prefs) {
    prefs = {
      categories: categoriesFor(campId, personId).map((k) => ({
        key: k,
        label: categoryLabels[k],
        inApp: true,
        push: k === "urgent" || k === "bus" || k === "messages",
        email: k === "announcements" || k === "finance",
        ...(MENTIONS_CATEGORIES.includes(k) ? { mentionsOnly: k !== "messages" } : {}),
        ...(k === "urgent" ? { locked: true } : {}),
      })),
      quietHours: { enabled: false, from: "22:00", to: "07:00" },
      version: 1,
    };
    db.prefs.set(key, prefs);
  }
  return prefs;
}

const toPrefs = ({ version, ...rest }: StoredPrefs): NotificationPreferences => ({ ...structuredClone(rest), etag: etagOf(version) });

function residentHousehold(session: Parameters<typeof accessIn>[0], campId: string) {
  const { person, camp } = memberCamp(session, campId);
  const m = person.memberships.find((x) => x.campId === camp.id)!;
  if (!m.householdId) throw forbidden("Households are for residents.");
  const household = store().households.find((h) => h.id === m.householdId);
  if (!household) throw notFound();
  return { person, camp, household, membership: m };
}

function sessionsFor(personId: string): AuthSession[] {
  const db = accountDb();
  let list = db.sessions.get(personId);
  if (!list) {
    list = sessionSeed.map(({ minutesAgo, ...s }) => ({ ...s, lastActiveAt: ago(minutesAgo) }));
    db.sessions.set(personId, list);
  }
  return list;
}

function toCorrection(c: SeedCorrection & { createdAt?: string }): Correction {
  return {
    id: c.id,
    field: c.field,
    memberId: c.memberId,
    requestedValue: c.requestedValue,
    note: c.note,
    status: c.status,
    reason: c.reason,
    createdAt: c.createdAt ?? ago(days(c.daysAgo)),
    decidedAt: c.decidedDaysAgo !== undefined ? ago(days(c.decidedDaysAgo)) : undefined,
  };
}

const PHONE = /^\+?[\d\s-]*$/;
const digits = (v: string) => v.replace(/\D/g, "").length;

export const accountMock: AccountApi = {
  async profile(session) {
    await delay();
    const p = personFrom(session);
    const extra = accountDb().profiles.get(p.id) ?? {};
    return { id: p.id, name: p.name, email: p.email, ...extra };
  },

  async updateProfile(session, campId, input) {
    await delay();
    const { person } = memberCamp(session, campId);
    const errors: { field: string; code: string; message: string }[] = [];
    const name = input.name?.trim() ?? "";
    if (name.length < 2) errors.push({ field: "name", code: "required", message: "Enter your full name." });
    else if (name.length > 80) errors.push({ field: "name", code: "too_long", message: "Use 80 characters or fewer." });
    const phone = input.phone?.trim() || undefined;
    if (phone && (!PHONE.test(phone) || digits(phone) < 7 || digits(phone) > 20))
      errors.push({ field: "phone", code: "invalid", message: "Enter a phone number with 7 to 20 digits." });
    const bio = input.bio?.trim() || undefined;
    if (bio && bio.length > 280) errors.push({ field: "bio", code: "too_long", message: "Keep your bio under 280 characters." });
    if (errors.length) throw validation(errors);

    const db = accountDb();
    const extra = { ...(db.profiles.get(person.id) ?? {}) };
    if (input.avatarUploadId === null) delete extra.avatarUrl;
    else if (input.avatarUploadId) {
      const upload = store().uploads.get(input.avatarUploadId);
      if (!upload || upload.status !== "ready")
        throw validation([{ field: "photo", code: "upload_not_ready", message: "The photo didn't finish uploading. Try again." }]);
      // Mock uploads have no public URL; real mode returns the CDN URL from the upload.
      extra.avatarUrl = mockUploadUrl(input.avatarUploadId);
    }
    extra.phone = phone;
    extra.bio = bio;
    db.profiles.set(person.id, extra);
    // The name is global (GET /me), so the top bar shows it after the refresh.
    person.name = name;
    return { id: person.id, name: person.name, email: person.email, ...extra };
  },

  async notificationPreferences(session, campId) {
    await delay();
    const { person } = memberCamp(session, campId);
    return toPrefs(prefsFor(campId, person.id));
  },

  async updateNotificationPreferences(session, campId, input, ifMatch) {
    await delay();
    const { person } = memberCamp(session, campId);
    const current = prefsFor(campId, person.id);
    if (ifMatch !== etagOf(current.version))
      throw problem(412, "precondition_failed", "Settings changed", "Your settings changed on another device. Review them and save again.");
    const q = input.quietHours;
    if (q.enabled) {
      if (!q.from || !q.to)
        throw validation([{ field: "quietHours.from", code: "required", message: "Choose when quiet hours start and end." }]);
      if (q.from === q.to)
        throw validation([{ field: "quietHours.to", code: "same_time", message: "Start and end can't be the same time." }]);
    }
    const byKey = new Map(input.categories.map((c) => [c.key, c]));
    const next: StoredPrefs = {
      categories: current.categories.map((c) => {
        const change = byKey.get(c.key);
        if (!change) return c;
        return {
          ...c,
          inApp: c.locked ? true : change.inApp,
          push: c.locked ? true : change.push,
          email: change.email,
          ...(c.mentionsOnly !== undefined ? { mentionsOnly: Boolean(change.mentionsOnly) } : {}),
        };
      }),
      quietHours: { enabled: q.enabled, from: q.from || current.quietHours.from, to: q.to || current.quietHours.to },
      version: current.version + 1,
    };
    accountDb().prefs.set(`${campId}:${person.id}`, next);
    return toPrefs(next);
  },

  async addPushSubscription(session, input) {
    await delay();
    const person = personFrom(session);
    if (!input.endpoint) throw validation([{ field: "endpoint", code: "required", message: "The browser didn't return a subscription." }]);
    const db = accountDb();
    const set = db.pushEndpoints.get(person.id) ?? new Set<string>();
    set.add(input.endpoint);
    db.pushEndpoints.set(person.id, set);
  },

  async removePushSubscription(session, endpoint) {
    await delay();
    const person = personFrom(session);
    accountDb().pushEndpoints.get(person.id)?.delete(endpoint);
  },

  async mutes(session, campId) {
    await delay();
    const { person } = memberCamp(session, campId);
    const now = Date.now();
    return (accountDb().mutes.get(`${campId}:${person.id}`) ?? []).filter((m) => !m.until || Date.parse(m.until) > now);
  },

  async unmute(session, campId, muteId) {
    await delay();
    const { person } = memberCamp(session, campId);
    const key = `${campId}:${person.id}`;
    const db = accountDb();
    const list = db.mutes.get(key) ?? [];
    if (!list.some((m) => m.id === muteId)) throw notFound();
    db.mutes.set(
      key,
      list.filter((m) => m.id !== muteId),
    );
  },

  async myHousehold(session, campId) {
    await delay();
    const { person, household, camp } = residentHousehold(session, campId);
    const s = store();
    const db = accountDb();
    return {
      id: household.id,
      houseNumber: household.houseNumber,
      membershipStatus: household.status === "pending_verification" ? "pending_verification" : "active",
      members: household.adultIds
        .map((id) => s.people.find((p) => p.id === id))
        .filter((p) => p !== undefined)
        .map((p) => {
          const avatarUrl = db.profiles.get(p.id)?.avatarUrl;
          return {
            personId: p.id,
            name: p.name,
            ...(avatarUrl ? { avatarUrl } : {}),
            isGuardian: Boolean(p.memberships.find((m) => m.campId === camp.id)?.roles.includes("guardian")),
            isMe: p.id === person.id,
          };
        }),
      hasChildren: household.children.length > 0,
      confirmedAt: ago(days(120)),
      etag: etagOf(1),
    };
  },

  async householdCorrections(session, campId) {
    await delay();
    const { household } = residentHousehold(session, campId);
    const adults = new Set(household.adultIds);
    return accountDb()
      .corrections.filter((c) => c.campId === campId && adults.has(c.personId))
      .map(toCorrection)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async requestCorrection(session, campId, input, idempotencyKey) {
    await delay();
    const { person, household } = residentHousehold(session, campId);
    const db = accountDb();
    const replay = db.idempotency.get(idempotencyKey);
    if (replay) return replay;

    const needsMember = input.field === "adult_name" || input.field === "phone" || input.field === "remove_member";
    const needsValue = input.field !== "remove_member" && input.field !== "other";
    const value = input.requestedValue?.trim() || undefined;
    const note = input.note?.trim() || undefined;
    const errors: { field: string; code: string; message: string }[] = [];
    if (needsMember && (!input.memberId || !household.adultIds.includes(input.memberId)))
      errors.push({ field: "memberId", code: "required", message: "Choose who this is about." });
    if (needsValue && !value) errors.push({ field: "requestedValue", code: "required", message: "Enter the correct value." });
    if (value && value.length > 120) errors.push({ field: "requestedValue", code: "too_long", message: "Use 120 characters or fewer." });
    if ((input.field === "other" && !note) || (note && (note.length < 5 || note.length > 500)))
      errors.push({ field: "note", code: "invalid", message: "Tell your camp admin what's wrong in at least 5 characters." });
    if (errors.length) throw validation(errors);

    const adults = new Set(household.adultIds);
    const memberId = needsMember ? input.memberId : undefined;
    const duplicate = db.corrections.some(
      (c) => c.campId === campId && adults.has(c.personId) && c.status === "open" && c.field === input.field && c.memberId === memberId,
    );
    if (duplicate) throw conflict("duplicate", "You already have an open request for this. Wait for your camp admin to review it.");

    db.sequence += 1;
    const created = {
      id: `cor_new_${db.sequence}`,
      campId,
      personId: person.id,
      field: input.field,
      memberId,
      requestedValue: needsValue ? value : undefined,
      note,
      status: "open" as const,
      daysAgo: 0,
      createdAt: new Date().toISOString(),
    };
    db.corrections.push(created);
    const result = toCorrection(created);
    db.idempotency.set(idempotencyKey, result);
    return result;
  },

  async withdrawCorrection(session, campId, correctionId) {
    await delay();
    const { household } = residentHousehold(session, campId);
    const c = accountDb().corrections.find((x) => x.id === correctionId && x.campId === campId && household.adultIds.includes(x.personId));
    if (!c) throw notFound();
    if (c.decideOnWithdraw && c.status === "open") {
      c.status = "approved";
      c.decidedDaysAgo = 0;
      c.decideOnWithdraw = false;
    }
    if (c.status !== "open") throw conflict("already_decided", "Your camp admin decided this request a moment ago.");
    c.status = "withdrawn";
    c.decidedDaysAgo = 0;
  },

  async changePassword(session, { currentPassword, newPassword }) {
    await delay();
    const person = personFrom(session);
    const db = accountDb();
    const current = db.passwords.get(person.id) ?? DEMO_PASSWORD;
    if (currentPassword !== current) throw problem(403, "invalid_password", "Wrong password", "That's not your current password.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (newPassword.length < 12 || newPassword.length > 128)
      errors.push({ field: "newPassword", code: "too_short", message: "Use at least 12 characters." });
    else if (newPassword === current)
      errors.push({ field: "newPassword", code: "reused", message: "Choose a password you haven't used here." });
    else if (breachedPasswords.includes(newPassword.toLowerCase()))
      errors.push({
        field: "newPassword",
        code: "breached",
        message: "This password has appeared in a data breach. Choose a different one.",
      });
    if (errors.length) throw validation(errors);
    db.passwords.set(person.id, newPassword);
    db.sessions.set(
      person.id,
      sessionsFor(person.id).filter((s) => s.current),
    );
  },

  async authSessions(session) {
    await delay();
    const person = personFrom(session);
    return structuredClone(sessionsFor(person.id)).sort(
      (a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt),
    );
  },

  async revokeSession(session, sessionId) {
    await delay();
    const person = personFrom(session);
    const list = sessionsFor(person.id);
    const target = list.find((s) => s.id === sessionId);
    if (!target) throw notFound();
    if (target.current) throw conflict("current_session", "This is the device you're using. Use Sign out instead.");
    accountDb().sessions.set(
      person.id,
      list.filter((s) => s.id !== sessionId),
    );
  },

  async revokeOtherSessions(session) {
    await delay();
    const person = personFrom(session);
    const list = sessionsFor(person.id);
    accountDb().sessions.set(
      person.id,
      list.filter((s) => s.current),
    );
    return { revoked: list.filter((s) => !s.current).length };
  },

  async leaveCommunity(session, campId) {
    await delay();
    const { person, camp } = memberCamp(session, campId);
    const s = store();
    const m = person.memberships.find((x) => x.campId === camp.id)!;
    if (m.roles.includes("camp_admin")) {
      const otherAdmins = s.people.filter(
        (p) => p.id !== person.id && p.memberships.some((x) => x.campId === camp.id && x.roles.includes("camp_admin")),
      );
      if (otherAdmins.length === 0)
        throw conflict("last_admin", "You're the only camp admin. Make someone else an admin before you leave.");
    }
    person.memberships = person.memberships.filter((x) => x.campId !== camp.id);
  },
};
