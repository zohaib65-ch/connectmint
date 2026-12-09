// ADM-18…21 mock: data exports, the audit log, security and SSO, camp settings.

import "server-only";
import type { AdminApi } from "./contract";
import type { AuditRecord, CampSettings, ExportJob, SecuritySettings, SsoSettings } from "./types";
import { conflict, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { effectiveFeatures, overrides } from "../../mock/overrides";
import { emit, store } from "../../mock/store";
import { financeDb } from "../finance/mock";
import { featureLabels } from "@/lib/entitlements/feature-labels";
import { featurePlan, featuresForPlan, type FeatureKey } from "@/lib/entitlements/plans";
import { adminDb, adminWho, campById, nextAdminId, nowIso, paginate, recordAudit, writable } from "./mock-shared";

const actor = (w: ReturnType<typeof adminWho>) => ({ name: w.person.name, roleLabel: w.roleLabel });
const DAY = 86_400_000;
const stripCamp = (a: AuditRecord & { campId: string }): AuditRecord => ({
  id: a.id,
  at: a.at,
  actor: a.actor,
  category: a.category,
  action: a.action,
  target: a.target,
  reason: a.reason,
  before: a.before,
  after: a.after,
  reversalOf: a.reversalOf,
  requestId: a.requestId,
});

/** Core features that can't be switched off. */
const ALWAYS_ON: FeatureKey[] = ["portal", "messaging", "directory", "guide"];

// ---------------------------------------------------------------- exports

type StoredExport = ReturnType<typeof adminDb>["exports"][number] & { from?: string; to?: string };
const toExport = (x: StoredExport): ExportJob => {
  const expired = x.status === "ready" && x.availableUntil && Date.parse(x.availableUntil) < Date.now();
  return {
    id: x.id,
    kind: x.kind,
    format: x.format,
    from: x.from,
    to: x.to,
    requestedBy: x.requestedBy,
    requestedAt: x.requestedAt,
    status: expired ? "expired" : x.status,
    sizeBytes: x.sizeBytes,
    availableUntil: x.availableUntil,
  };
};

/** Queued exports run for a few seconds and then become ready (mock timer, once per job). */
function schedule(campId: string, x: StoredExport, ms: number) {
  const db = adminDb();
  if (db.exportTimers.has(x.id)) return;
  db.exportTimers.add(x.id);
  setTimeout(() => {
    if (adminDb() !== db) return;
    x.status = "running";
    setTimeout(() => {
      if (adminDb() !== db) return;
      x.status = "ready";
      x.sizeBytes = 120_000 + Math.round(Math.random() * 4_000_000);
      x.availableUntil = new Date(Date.now() + 7 * DAY).toISOString();
      emit(campId, { topic: `camp:${campId}:exports`, type: "export.ready", occurredAt: nowIso(), data: { id: x.id } });
    }, ms / 2);
  }, ms / 2);
}

// ---------------------------------------------------------------- security

const defaultSecurity = (): SecuritySettings => ({
  idleTimeout: "30m",
  maxSession: "30d",
  inviteExpiryDays: "14",
  codeExpiryDays: "30",
  version: 1,
});
const defaultSso = (): SsoSettings => ({ status: "not_set_up", secretSaved: false, domains: [], enforce: false, version: 1 });
const security = (campId: string) => {
  const db = adminDb();
  if (!db.security.has(campId)) db.security.set(campId, defaultSecurity());
  return db.security.get(campId)!;
};
const sso = (campId: string) => {
  const db = adminDb();
  if (!db.sso.has(campId)) db.sso.set(campId, defaultSso());
  return db.sso.get(campId)!;
};

// ---------------------------------------------------------------- settings

function settings(campId: string): CampSettings {
  const camp = campById(campId);
  if (!camp) throw notFound();
  const profile = adminDb().profiles[campId] ?? { description: "", contactEmail: "", address: "", fiscalYearStartMonth: 1 };
  const inPlan = new Set(
    effectiveFeatures(campId, featuresForPlan(camp.plan)).concat([...(overrides().disabledFeatures.get(campId) ?? [])]),
  );
  const planSet = new Set(featuresForPlan(camp.plan));
  const disabled = overrides().disabledFeatures.get(campId) ?? new Set<FeatureKey>();
  return {
    name: camp.name,
    description: profile.description,
    contactEmail: profile.contactEmail,
    address: profile.address,
    timeZone: camp.timeZone,
    currency: camp.currency,
    // Rule: the currency is locked once finance records exist.
    currencyLocked: financeDb().requests.some((r) => r.campId === campId),
    locale: camp.locale,
    fiscalYearStartMonth: profile.fiscalYearStartMonth,
    plan: camp.plan,
    features: (Object.keys(featurePlan) as FeatureKey[])
      .filter((f) => !ALWAYS_ON.includes(f))
      .map((f) => ({
        key: f,
        label: featureLabels[f],
        inPlan: inPlan.has(f) || planSet.has(f),
        enabled: (inPlan.has(f) || planSet.has(f)) && !disabled.has(f),
        plan: featurePlan[f],
      })),
    version: adminDb().settingsVersion.get(campId) ?? 1,
  };
}

export const adminOpsMock: Pick<
  AdminApi,
  | "exports"
  | "requestExport"
  | "exportDownload"
  | "auditLog"
  | "auditEntry"
  | "householdHistory"
  | "securitySettings"
  | "saveSecuritySettings"
  | "signOutAll"
  | "ssoSettings"
  | "saveSsoSettings"
  | "testSso"
  | "campSettings"
  | "saveCampSettings"
> = {
  async exports(s, campId, q) {
    await delay();
    adminWho(s, campId);
    const list = adminDb().exports.filter((x) => x.campId === campId) as StoredExport[];
    for (const x of list) if (x.status === "queued" || x.status === "running") schedule(campId, x, 20_000);
    const items = list
      .map(toExport)
      .filter((x) => (!q.status || x.status === q.status) && (!q.kind || x.kind === q.kind))
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return paginate(items, q.page);
  },

  async requestExport(s, campId, input) {
    await delay();
    // Exports stay available to admins while the camp is suspended (BIL rule 10).
    const w = adminWho(s, campId);
    const camp = campById(campId)!;
    const features = effectiveFeatures(campId, featuresForPlan(camp.plan));
    const needs: Partial<Record<string, FeatureKey>> = { finance: "finance", bus: "bus" };
    const need = needs[input.kind];
    if (need && !features.includes(need))
      throw problem(423, "plan_locked", "Not in your plan", `${featureLabels[need]} exports need the ${featurePlan[need]} plan.`, {
        current: { feature: need },
      });
    if (input.from && input.to && input.to < input.from)
      throw validation([{ field: "to", code: "before_start", message: "End must be on or after the start." }]);
    const db = adminDb();
    const hour = Date.now() - 3_600_000;
    if (db.exportRequests.filter((r) => r.campId === campId && r.at > hour).length >= 5)
      throw problem(429, "rate_limited", "Too many exports", "You can request 5 exports an hour. Try again later.", {
        current: { retryAfter: 600 },
      });
    db.exportRequests.push({ campId, at: Date.now() });
    if (
      db.exports.some(
        (x) =>
          x.campId === campId && x.kind === input.kind && x.format === input.format && (x.status === "queued" || x.status === "running"),
      )
    )
      throw conflict("export_in_progress", "The same export is already being prepared.", null);
    const x: StoredExport = {
      id: nextAdminId("exp"),
      campId,
      kind: input.kind,
      format: input.format,
      from: input.from,
      to: input.to,
      requestedBy: w.person.name,
      requestedMinutesAgo: 0,
      requestedAt: nowIso(),
      status: "queued",
      availableUntil: undefined,
    };
    db.exports.unshift(x);
    schedule(campId, x, 8_000);
    recordAudit(campId, actor(w), {
      category: "settings",
      action: "Requested export",
      target: { type: "export", id: x.id, label: `${input.kind} (${input.format.toUpperCase()})`, href: "/admin/exports" },
    });
    return toExport(x);
  },

  async exportDownload(s, campId, id) {
    await delay();
    adminWho(s, campId);
    const x = adminDb().exports.find((e) => e.id === id && e.campId === campId);
    if (!x) throw notFound();
    const job = toExport(x);
    if (job.status === "expired")
      throw problem(410, "export_expired", "Download expired", "This export is older than 7 days. Request a new one.");
    if (job.status !== "ready") throw conflict("export_not_ready", "This export isn't ready yet.", job);
    return {
      url: x.format === "csv" ? "/mock/admin/export-sample.csv" : "/mock/admin/export-sample.csv",
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    };
  },

  async auditLog(s, campId, q) {
    await delay();
    adminWho(s, campId);
    const needle = q.actor?.trim().toLowerCase();
    const items: AuditRecord[] = adminDb()
      .audit.filter((a) => a.campId === campId)
      .filter((a) => !q.category || a.category === q.category)
      .filter((a) => !needle || a.actor.name.toLowerCase().includes(needle))
      .filter((a) => !q.targetType || a.target.type === q.targetType)
      .filter((a) => !q.targetId || a.target.id === q.targetId)
      .filter((a) => !q.from || a.at.slice(0, 10) >= q.from)
      .filter((a) => !q.to || a.at.slice(0, 10) <= q.to)
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(stripCamp);
    return paginate(items, q.page, 25);
  },

  async auditEntry(s, campId, id) {
    await delay();
    adminWho(s, campId);
    const a = adminDb().audit.find((x) => x.id === id && x.campId === campId);
    if (!a) throw notFound();
    return stripCamp(a);
  },

  async householdHistory(s, campId, householdId) {
    await delay();
    adminWho(s, campId);
    return adminDb()
      .audit.filter((a) => a.campId === campId && a.target.type === "household" && a.target.id === householdId)
      .map((a) => ({ id: a.id, actor: a.actor.name, action: a.action, at: a.at, reason: a.reason }));
  },

  async securitySettings(s, campId) {
    await delay();
    adminWho(s, campId);
    return { ...security(campId) };
  },

  async saveSecuritySettings(s, campId, input, version) {
    await delay();
    const w = adminWho(s, campId);
    writable(campId);
    const cur = security(campId);
    if (cur.version !== version)
      throw problem(
        412,
        "precondition_failed",
        "Changed by someone else",
        "Another admin changed these settings. Review the latest values.",
      );
    const before = {
      idleTimeout: cur.idleTimeout,
      maxSession: cur.maxSession,
      inviteExpiryDays: cur.inviteExpiryDays,
      codeExpiryDays: cur.codeExpiryDays,
    };
    Object.assign(cur, input, { version: cur.version + 1 });
    recordAudit(campId, actor(w), {
      category: "security",
      action: "Changed session settings",
      target: { type: "security", id: campId, label: "Security settings", href: "/admin/security" },
      before,
      after: { ...input },
    });
    return { ...cur };
  },

  async signOutAll(s, campId, reason) {
    await delay();
    const w = adminWho(s, campId);
    if (!reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
    const others = store().people.filter((p) => p.id !== w.person.id && p.memberships.some((m) => m.campId === campId));
    for (const p of others) emit(campId, { topic: `user:${p.id}`, type: "session.revoked", occurredAt: nowIso(), data: {} });
    recordAudit(campId, actor(w), {
      category: "security",
      action: "Signed everyone out",
      target: { type: "security", id: campId, label: "All sessions" },
      reason,
    });
    return { signedOut: others.length };
  },

  async ssoSettings(s, campId) {
    await delay();
    adminWho(s, campId);
    return structuredClone(sso(campId));
  },

  async saveSsoSettings(s, campId, input, version) {
    await delay();
    const w = adminWho(s, campId);
    writable(campId);
    const camp = campById(campId)!;
    if (!effectiveFeatures(campId, featuresForPlan(camp.plan)).includes("sso"))
      throw problem(423, "plan_locked", "Not in your plan", "Single sign-on is part of Enterprise.", { current: { feature: "sso" } });
    const cur = sso(campId);
    if (cur.version !== version)
      throw problem(412, "precondition_failed", "Changed by someone else", "Another admin changed SSO. Review the latest values.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!/^https:\/\//.test(input.metadataUrl))
      errors.push({ field: "metadataUrl", code: "invalid_url", message: "Enter an https:// address." });
    if (input.protocol === "oidc" && !input.clientId?.trim())
      errors.push({ field: "clientId", code: "required", message: "Enter the client ID." });
    if (!input.domains.length) errors.push({ field: "domains", code: "required", message: "Add at least one email domain." });
    if (errors.length) throw validation(errors);
    const changedConnection = cur.metadataUrl !== input.metadataUrl || cur.protocol !== input.protocol || !!input.clientSecret;
    if (input.enforce && (changedConnection || !cur.lastTest?.ok))
      throw conflict("sso_untested", "Test the connection before you require single sign-on.", null);
    Object.assign(cur, {
      protocol: input.protocol,
      metadataUrl: input.metadataUrl,
      clientId: input.clientId,
      secretSaved: cur.secretSaved || !!input.clientSecret,
      domains: input.domains,
      enforce: input.enforce,
      status: input.enforce ? "active" : "testing",
      lastTest: changedConnection ? undefined : cur.lastTest,
      version: cur.version + 1,
    });
    recordAudit(campId, actor(w), {
      category: "security",
      action: "Changed single sign-on",
      target: { type: "security", id: campId, label: "SSO", href: "/admin/security" },
      after: { protocol: input.protocol, enforce: String(input.enforce) },
    });
    return structuredClone(cur);
  },

  async testSso(s, campId) {
    await delay();
    adminWho(s, campId);
    const cur = sso(campId);
    if (!cur.metadataUrl) throw conflict("sso_not_configured", "Save the connection details first.", null);
    const ok = !cur.metadataUrl.includes("fail");
    cur.lastTest = {
      ok,
      at: nowIso(),
      message: ok ? "Signed in a test user and read their email." : "The identity provider rejected the request. Check the metadata URL.",
    };
    cur.version += 1;
    return structuredClone(cur);
  },

  async campSettings(s, campId) {
    await delay();
    adminWho(s, campId);
    return settings(campId);
  },

  async saveCampSettings(s, campId, input, version) {
    await delay();
    const w = adminWho(s, campId);
    writable(campId);
    const cur = settings(campId);
    if (cur.version !== version)
      throw problem(412, "precondition_failed", "Changed by someone else", "Another admin changed the settings. Review the latest values.");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.name.trim()) errors.push({ field: "name", code: "required", message: "Enter the camp name." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.contactEmail))
      errors.push({ field: "contactEmail", code: "invalid_email", message: "Enter an email address like office@camp.com." });
    if (cur.currencyLocked && input.currency !== cur.currency)
      errors.push({ field: "currency", code: "currency_locked", message: "The currency can't change once finance records exist." });
    if (errors.length) throw validation(errors);
    const camp = campById(campId)!;
    const before = { name: camp.name, timeZone: camp.timeZone, currency: camp.currency };
    camp.name = input.name.trim();
    camp.timeZone = input.timeZone;
    camp.currency = input.currency;
    camp.locale = input.locale;
    adminDb().profiles[campId] = {
      description: input.description,
      contactEmail: input.contactEmail,
      address: input.address,
      fiscalYearStartMonth: input.fiscalYearStartMonth,
    };
    overrides().disabledFeatures.set(campId, new Set(input.disabledFeatures.filter((f) => !ALWAYS_ON.includes(f))));
    adminDb().settingsVersion.set(campId, cur.version + 1);
    recordAudit(campId, actor(w), {
      category: "settings",
      action: "Changed camp settings",
      target: { type: "camp", id: campId, label: "Camp settings", href: "/admin/settings" },
      before,
      after: {
        name: camp.name,
        timeZone: camp.timeZone,
        currency: camp.currency,
        featuresOff: input.disabledFeatures.join(", ") || "none",
      },
    });
    for (const p of store().people.filter((x) => x.memberships.some((m) => m.campId === campId)))
      emit(campId, { topic: `user:${p.id}`, type: "access.changed", occurredAt: nowIso(), data: {} });
    return settings(campId);
  },
};
