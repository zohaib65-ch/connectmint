// Shared state and helpers for the camp admin mock (batch 10). The audit log here is also written by the
// delegation, billing and AI-source mocks, so ADM-19 shows every admin-side change.

import "server-only";
import type { Session } from "../../contract";
import { forbidden, problem } from "../../errors";
import { accessIn, defineDomainStore } from "../../mock/core";
import { campStatusOf } from "../../mock/overrides";
import { store } from "../../mock/store";
import { can } from "@/lib/permissions/access";
import { roleLabels } from "@/lib/permissions/keys";
import {
  adminAuditSeed,
  adminCodes,
  adminCorrections,
  adminExports,
  adminInvitations,
  adminSchoolItems,
  campProfiles,
  customPolicyCategories,
  policyCategoryOf,
  policyRevisions,
  staffListings,
} from "@/demo-data/admin";
import type { AuditCategory, AuditRecord, ImportJob, ImportRow, SecuritySettings, SsoSettings } from "./types";

const DAY = 86_400_000;
export const isoDays = (days: number, from = Date.now()) => new Date(from + days * DAY).toISOString();
export const dateDays = (days: number) => isoDays(days).slice(0, 10);
export const nowIso = () => new Date().toISOString();
export const reqId = () => `req_${Math.random().toString(36).slice(2, 12)}`;

type StoredAudit = AuditRecord & { campId: string };

function build() {
  const now = Date.now();
  return {
    invitations: adminInvitations.map((i) => ({
      ...i,
      createdAt: isoDays(i.createdDay, now),
      expiresAt: isoDays(i.expiresDay, now),
    })),
    codes: adminCodes.map((c) => ({ ...c, expiresAt: isoDays(c.expiresDay, now), revoked: !!c.revoked })),
    corrections: adminCorrections.map((c) => ({
      ...c,
      createdAt: isoDays(c.createdDay, now),
      decidedAt: c.decidedBy ? isoDays(c.createdDay + 1, now) : undefined,
      version: 1,
    })),
    correctionRaced: false,
    listings: staffListings.map((l) => ({
      ...l,
      submittedAt: isoDays(l.submittedDay, now),
      history:
        l.status === "pending"
          ? []
          : [
              {
                at: isoDays(l.submittedDay + 1, now),
                by: "Aiko Tanaka",
                action: l.status === "verified" ? "Verified" : "Rejected",
                reason: l.status === "rejected" ? "No identity document or references." : undefined,
              },
            ],
      version: 1,
    })),
    exports: adminExports.map((x) => ({
      ...x,
      requestedAt: new Date(now - x.requestedMinutesAgo * 60_000).toISOString(),
      availableUntil:
        x.status === "ready" || x.status === "expired" ? new Date(now - x.requestedMinutesAgo * 60_000 + 7 * DAY).toISOString() : undefined,
    })),
    audit: adminAuditSeed.map<StoredAudit>((a) => ({
      id: a.id,
      campId: a.campId,
      at: new Date(now - a.minutesAgo * 60_000).toISOString(),
      actor: { name: a.actor, roleLabel: a.roleLabel },
      category: a.category,
      action: a.action,
      target: { type: a.target.type, id: a.target.id, label: a.target.label, href: a.target.path },
      reason: a.reason,
      before: a.before,
      after: a.after,
      reversalOf: a.reversalOf,
      requestId: `req_seed_${a.id}`,
    })),
    school: adminSchoolItems.map((x) => ({
      ...x,
      start: x.startDay !== undefined ? dateDays(x.startDay) : undefined,
      end: x.endDay !== undefined ? dateDays(x.endDay) : undefined,
      updatedAt: isoDays(-3, now),
      version: 1,
    })),
    /** ADM-08 / ADM-11 article metadata the guide seed doesn't carry. */
    articleMeta: new Map<
      string,
      { status: "draft" | "published" | "archived"; version: number; updatedBy: string; dirty: boolean; categoryId?: string }
    >(),
    revisions: new Map(
      Object.entries(policyRevisions).map(([id, list]) => [
        id,
        list.map((r) => ({ revision: r.revision, revisedOn: dateDays(r.revisedDay), note: r.note, publishedBy: r.publishedBy })),
      ]),
    ),
    customCategories: customPolicyCategories.map((c) => ({ ...c })),
    policyCategoryOf: { ...policyCategoryOf } as Record<string, string>,
    imports: new Map<string, ImportJob & { campId: string; rows: ImportRow[]; startedAt: number; commitAt?: number }>(),
    importsPrior: [] as (ImportJob & { campId: string })[],
    versions: new Map<string, number>(),
    householdSince: new Map<string, string>(),
    householdVerifiedOn: new Map<string, string>(),
    primary: new Map<string, string>(),
    security: new Map<string, SecuritySettings>(),
    sso: new Map<string, SsoSettings>(),
    profiles: structuredClone(campProfiles),
    settingsVersion: new Map<string, number>(),
    brandingVersion: new Map<string, number>(),
    matrixVersion: new Map<string, number>(),
    exportTimers: new Set<string>(),
    exportRequests: [] as { campId: string; at: number }[],
    seq: 100,
  };
}

export const adminDb = defineDomainStore("admin", build);
export const nextAdminId = (prefix: string) => `${prefix}_${++adminDb().seq}`;

/** Version of any admin-versioned record (`kind:id`). */
export const versionOf = (key: string) => adminDb().versions.get(key) ?? 1;
export const bump = (key: string) => {
  const v = versionOf(key) + 1;
  adminDb().versions.set(key, v);
  return v;
};
export function checkVersion(key: string, version: number | undefined) {
  if (version !== undefined && version !== versionOf(key))
    throw problem(
      412,
      "precondition_failed",
      "Changed by someone else",
      "Someone else changed this while you were editing. Review the latest version and apply your change again.",
    );
}

/** The caller in this camp. `need` is the permission key; camp admins pass every admin check. */
export function adminWho(session: Session, campId: string, need = "admin.access", denied?: string) {
  const ctx = accessIn(session, campId);
  if (!can(ctx.access, need) && !can(ctx.access, "admin.access"))
    throw forbidden(denied ?? "Only camp admins can open the admin area. Ask a camp admin if you need access.");
  const isAdmin = can(ctx.access, "admin.access");
  const m = ctx.person.memberships.find((x) => x.campId === campId);
  const roleLabel = m?.roles.includes("camp_admin") ? "Camp admin" : m?.roles.map((r) => roleLabels[r]).join(", ") || "Member";
  return { ...ctx, isAdmin, roleLabel };
}

/** Suspended camps are read-only (BIL rule 10): writes answer 423 tenant_suspended. Exports and billing are exempt. */
export function writable(campId: string) {
  if (campStatusOf(campId).status === "suspended")
    throw problem(
      423,
      "tenant_suspended",
      "Camp suspended",
      "This camp is suspended, so changes are paused. Your camp admin can restore it.",
    );
}

export function recordAudit(
  campId: string,
  actor: { name: string; roleLabel: string },
  entry: Omit<AuditRecord, "id" | "at" | "actor" | "requestId">,
): AuditRecord {
  const rec: StoredAudit = { ...entry, id: nextAdminId("aud"), at: nowIso(), actor, requestId: reqId(), campId };
  adminDb().audit.unshift(rec);
  return rec;
}

export const auditCategoryLabels: Record<AuditCategory, string> = {
  people: "People",
  roles: "Roles and permissions",
  delegations: "Delegations",
  content: "Content",
  map: "Map",
  finance: "Finance",
  bus: "Bus",
  facilities: "Facilities",
  moderation: "Moderation",
  security: "Security",
  settings: "Settings",
  billing: "Billing",
};

export const personById = (id: string) => store().people.find((p) => p.id === id);
export const campById = (id: string) => store().camps.find((c) => c.id === id);

export function paginate<T>(items: T[], page = 1, pageSize = 20) {
  const p = Math.max(1, page);
  return { items: items.slice((p - 1) * pageSize, p * pageSize), total: items.length, page: p, pageSize };
}

export const splitName = (name: string) => {
  const [first = "", ...rest] = name.split(" ");
  return { firstName: first, lastName: rest.join(" ") };
};
