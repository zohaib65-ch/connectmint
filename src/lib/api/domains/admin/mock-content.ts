// ADM-07, ADM-08, ADM-10…12, ADM-16 mock: branding, Camp Guide and School content, policies with revisions,
// committees, the permission matrix and staff-directory verification.

import "server-only";
import type { AdminApi } from "./contract";
import type {
  AdminArticle,
  AdminCommittee,
  ArticleDraft,
  ArticleInput,
  ArticleType,
  ContentStatus,
  PermissionMatrix,
  SchoolItem,
  SchoolItemInput,
  StaffListing,
} from "./types";
import type { RoleKey } from "../../types";
import { conflict, notFound, problem, validation } from "../../errors";
import { delay } from "../../mock/core";
import { effectiveFeatures, overrides, roleKeysIn } from "../../mock/overrides";
import { emit, store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import { guideDb } from "../guide/mock";
import { committeesMock } from "../committees/mock";
import { STAFF_ROLES, type SeedArticle } from "@/demo-data/guide";
import type { Block, GuideCategory, Span } from "../guide/types";
import { adminSchoolAudiences, standardPolicyCategories } from "@/demo-data/admin";
import { BRAND } from "@/lib/brand-colors";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { ensureContrast, isHexColor } from "@/lib/format/color";
import { roleGrants, roleLabels } from "@/lib/permissions/keys";
import { adminDb, adminWho, campById, nextAdminId, nowIso, paginate, recordAudit, writable } from "./mock-shared";

const actor = (w: ReturnType<typeof adminWho>) => ({ name: w.person.name, roleLabel: w.roleLabel });
const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------- branding

function branding(campId: string) {
  const camp = campById(campId);
  if (!camp) throw notFound();
  const chosen = camp.brandColor || null;
  return {
    brandColor: chosen,
    effectiveColor: ensureContrast(chosen ?? BRAND.royal).color,
    logoUrl: overrides().logos.get(campId),
    initials: camp.initials,
    campName: camp.name,
    version: adminDb().brandingVersion.get(campId) ?? 1,
  };
}

// ---------------------------------------------------------------- articles

const typeOf = (a: SeedArticle): ArticleType | null =>
  a.category === "policies" ? "policy" : a.category === "maps" ? null : (a.category as ArticleType);

function meta(a: SeedArticle) {
  const db = adminDb();
  let m = db.articleMeta.get(a.id);
  if (!m) {
    m = {
      status: a.published ? "published" : "draft",
      version: 1,
      updatedBy: "Aiko Tanaka",
      dirty: false,
      categoryId: db.policyCategoryOf[a.id],
    };
    db.articleMeta.set(a.id, m);
  }
  return m;
}

function toArticle(a: SeedArticle): AdminArticle {
  const m = meta(a);
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    type: typeOf(a)!,
    categoryId: m.categoryId,
    audience: a.audience?.length ? a.audience.map((r) => roleLabels[r]).join(", ") : "Everyone",
    status: m.status,
    updatedAt: a.updatedAt,
    updatedBy: m.updatedBy,
    revision: a.revision ?? 1,
    revisedOn: a.revisedOn,
    hasUnpublishedChanges: m.dirty,
    version: m.version,
  };
}

function article(campId: string, id: string) {
  const a = guideDb().articles.find((x) => x.id === id && x.campId === campId);
  if (!a || !typeOf(a)) throw notFound();
  return a;
}

function checkArticle(a: SeedArticle, version: number) {
  if (meta(a).version !== version)
    throw problem(
      412,
      "precondition_failed",
      "Changed by someone else",
      "Someone else changed this article while you were editing. Review the latest version.",
    );
}

function policyCategoriesOf(campId: string) {
  return [
    ...standardPolicyCategories.map((c) => ({ ...c, custom: false })),
    ...adminDb()
      .customCategories.filter((c) => c.campId === campId)
      .map((c) => ({ id: c.id, name: c.name, custom: true })),
  ];
}

function campFeatures(campId: string) {
  const camp = campById(campId);
  return camp ? effectiveFeatures(campId, featuresForPlan(camp.plan)) : [];
}

// ADM-08 editor (ADM-22/23 fold in): plain-text body <-> guide blocks.
const spansText = (spans: Span[]) => spans.map((x) => x.text).join("");
function blocksToText(blocks: Block[]) {
  return blocks
    .map((b) =>
      b.type === "heading"
        ? `## ${b.text}`
        : b.type === "paragraph" || b.type === "callout"
          ? spansText(b.spans)
          : b.type === "list"
            ? b.items.map((i) => `- ${spansText(i)}`).join("\n")
            : "",
    )
    .filter(Boolean)
    .join("\n\n");
}
function textToBlocks(text: string): Block[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map<Block>((p) => {
      if (p.startsWith("## ")) return { type: "heading", level: 2, text: p.slice(3).trim() };
      const lines = p.split("\n");
      if (lines.every((l) => l.trim().startsWith("- ")))
        return { type: "list", ordered: false, items: lines.map((l) => [{ text: l.trim().slice(2) }]) };
      return { type: "paragraph", spans: [{ text: p.replace(/\n/g, " ") }] };
    });
}
const slugify = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "article";
const categoryOf = (t: ArticleType): GuideCategory => (t === "policy" ? "policies" : t);

function checkArticleInput(campId: string, input: ArticleInput) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (!input.title.trim()) errors.push({ field: "title", code: "required", message: "Add a title." });
  if (input.title.length > 120) errors.push({ field: "title", code: "too_long", message: "Keep the title under 120 characters." });
  if (!input.body.trim()) errors.push({ field: "body", code: "required", message: "Write the article." });
  if (input.type === "policy" && input.categoryId && !policyCategoriesOf(campId).some((c) => c.id === input.categoryId))
    errors.push({ field: "categoryId", code: "invalid", message: "Choose a category from the list." });
  if (errors.length) throw validation(errors);
}

// ---------------------------------------------------------------- school

type StoredSchool = ReturnType<typeof adminDb>["school"][number];
const toSchool = (x: StoredSchool): SchoolItem => ({
  id: x.id,
  kind: x.kind,
  title: x.title,
  details: x.details,
  start: x.start,
  end: x.end,
  holiday: x.holiday,
  audience: x.audience,
  status: x.status,
  attachmentName: x.attachmentName,
  updatedAt: x.updatedAt,
  version: x.version,
});

function schoolItem(campId: string, id: string) {
  const x = adminDb().school.find((s) => s.id === id && s.campId === campId);
  if (!x) throw notFound();
  return x;
}

function checkSchool(input: SchoolItemInput) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (!input.title.trim()) errors.push({ field: "title", code: "required", message: "Add a title." });
  if (!input.audience.length) errors.push({ field: "audience", code: "required", message: "Choose who sees it." });
  if (input.kind === "calendar" && !input.start) errors.push({ field: "start", code: "required", message: "Add a start date." });
  if (input.start && input.end && input.end < input.start)
    errors.push({ field: "end", code: "before_start", message: "End must be on or after the start." });
  if (input.kind === "document" && !input.attachmentName)
    errors.push({ field: "attachment", code: "required", message: "Attach the document." });
  if (errors.length) throw validation(errors);
}

// ---------------------------------------------------------------- permission matrix

const MATRIX_ROLES: RoleKey[] = [
  "resident",
  "guardian",
  "finance_officer",
  "coordinator",
  "bus_volunteer",
  "maintenance_crew",
  "household_staff",
  "camp_admin",
];
const MATRIX: { area: string; permissions: { key: string; label: string; sensitive?: boolean }[] }[] = [
  {
    area: "People",
    permissions: [
      { key: "directory.view", label: "See the directory" },
      { key: "members.manage", label: "Manage residents and households", sensitive: true },
      { key: "children.manage", label: "Manage their children's details", sensitive: true },
    ],
  },
  {
    area: "Content and communication",
    permissions: [
      { key: "wall.post", label: "Post on the community wall" },
      { key: "messages.send", label: "Send messages" },
      { key: "notices.send", label: "Send camp notices" },
      { key: "content.manage", label: "Edit Camp Guide and School content" },
      { key: "branding.manage", label: "Change branding" },
      { key: "moderation.manage", label: "Moderate content", sensitive: true },
    ],
  },
  {
    area: "Events and committees",
    permissions: [
      { key: "events.rsvp", label: "RSVP to events" },
      { key: "event.create", label: "Create events" },
      { key: "event.publish", label: "Publish events" },
      { key: "committee.create", label: "Create committees" },
      { key: "groups.create", label: "Create interest groups" },
    ],
  },
  {
    area: "Finance",
    permissions: [
      { key: "finance.view", label: "See camp finances", sensitive: true },
      { key: "finance.approve", label: "Approve spending", sensitive: true },
      { key: "finance.allocate", label: "Allocate budgets", sensitive: true },
      { key: "finance.audit", label: "See the finance audit trail", sensitive: true },
    ],
  },
  {
    area: "Services",
    permissions: [
      { key: "facilities.book", label: "Book facilities" },
      { key: "facility.manage", label: "Manage facilities" },
      { key: "maintenance.request", label: "Report maintenance issues" },
      { key: "maintenance.manage", label: "Manage maintenance" },
      { key: "bus.shift.claim", label: "Claim bus duty shifts" },
    ],
  },
  {
    area: "Administration",
    permissions: [
      { key: "admin.access", label: "Open the admin area", sensitive: true },
      { key: "delegations.manage", label: "Appoint coordinators", sensitive: true },
      { key: "billing.manage", label: "Manage billing", sensitive: true },
      { key: "reports.view", label: "See reports" },
    ],
  },
];
const LOCKED = [
  { role: "camp_admin", key: "admin.access", reason: "Camp admins always open the admin area." },
  { role: "camp_admin", key: "members.manage", reason: "Removing this would lock every admin out of people management." },
  { role: "camp_admin", key: "billing.manage", reason: "Billing stays with camp admins." },
];
const matrixKeys = MATRIX.flatMap((g) => g.permissions.map((p) => p.key));

function matrix(campId: string): PermissionMatrix {
  const grants: Record<string, string[]> = {};
  for (const r of MATRIX_ROLES) grants[r] = roleKeysIn(campId, r, roleGrants[r]).filter((k) => matrixKeys.includes(k));
  return {
    roles: MATRIX_ROLES.map((r) => ({
      key: r,
      label: roleLabels[r],
      people: store().people.filter((p) => p.memberships.some((m) => m.campId === campId && m.roles.includes(r))).length,
    })),
    groups: MATRIX.map((g) => ({
      area: g.area,
      permissions: g.permissions.map((p) => ({ key: p.key, label: p.label, sensitive: !!p.sensitive })),
    })),
    grants,
    locked: LOCKED,
    version: adminDb().matrixVersion.get(campId) ?? 1,
  };
}

// ---------------------------------------------------------------- staff listings

type StoredListing = ReturnType<typeof adminDb>["listings"][number];
const toListing = (l: StoredListing): StaffListing => ({
  id: l.id,
  name: l.name,
  services: l.services,
  languages: l.languages,
  availability: l.availability,
  experience: l.experience,
  submittedBy: l.submittedBy,
  documents: l.documents,
  submittedAt: l.submittedAt,
  status: l.status,
  history: [...l.history].reverse(),
  version: l.version,
});

// ---------------------------------------------------------------- the API

export const adminContentMock: Pick<
  AdminApi,
  | "branding"
  | "saveBranding"
  | "adminArticles"
  | "publishArticle"
  | "unpublishArticle"
  | "archiveArticle"
  | "articleRevisions"
  | "adminArticle"
  | "createArticle"
  | "updateArticle"
  | "policyCategories"
  | "addPolicyCategory"
  | "renamePolicyCategory"
  | "schoolItems"
  | "schoolAudiences"
  | "createSchoolItem"
  | "updateSchoolItem"
  | "publishSchoolItem"
  | "archiveSchoolItem"
  | "adminCommittees"
  | "archiveCommittee"
  | "restoreCommittee"
  | "permissionMatrix"
  | "savePermissionMatrix"
  | "staffListings"
  | "staffListing"
  | "decideStaffListing"
> = {
  async branding(s, campId) {
    await delay();
    adminWho(s, campId, "branding.manage");
    return branding(campId);
  },

  async saveBranding(s, campId, input, version) {
    await delay();
    const w = adminWho(s, campId, "branding.manage");
    writable(campId);
    const current = branding(campId);
    if (version !== current.version)
      throw problem(
        412,
        "precondition_failed",
        "Changed by someone else",
        "Another admin changed the branding. Review the latest version.",
      );
    if (input.brandColor !== null && !isHexColor(input.brandColor))
      throw validation([{ field: "brandColor", code: "invalid_color", message: "Enter a six-digit hex colour." }]);
    const camp = campById(campId)!;
    const before = { colour: camp.brandColor, logo: current.logoUrl ? "Uploaded" : "Initials" };
    // Contrast guard (rule 3): a colour under 4.5:1 with white text is darkened until it passes and saved that way.
    const result = ensureContrast(input.brandColor ?? BRAND.royal);
    camp.brandColor = input.brandColor === null ? BRAND.royal : result.color;
    if (input.removeLogo) overrides().logos.delete(campId);
    else if (input.logoUploadId) {
      const upload = store().uploads.get(input.logoUploadId);
      if (!upload || upload.status !== "ready")
        throw validation([{ field: "logo", code: "upload_not_ready", message: "The logo didn't finish uploading. Try again." }]);
      overrides().logos.set(campId, mockUploadUrl(input.logoUploadId));
    }
    adminDb().brandingVersion.set(campId, current.version + 1);
    const next = branding(campId);
    recordAudit(campId, actor(w), {
      category: "settings",
      action: "Changed branding",
      target: { type: "camp", id: campId, label: "Branding", href: "/admin/branding" },
      before,
      after: { colour: camp.brandColor, logo: next.logoUrl ? "Uploaded" : "Initials" },
    });
    emit(campId, { topic: `camp:${campId}`, type: "camp.branding", occurredAt: nowIso(), data: { brandColor: camp.brandColor } });
    return { ...next, adjustedBrandColor: result.adjusted && input.brandColor ? result.color : undefined, contrastRatio: result.ratio };
  },

  async adminArticles(s, campId, q) {
    await delay();
    adminWho(s, campId, "content.manage");
    const needle = q.q?.trim().toLowerCase();
    const items = guideDb()
      .articles.filter((a) => a.campId === campId && typeOf(a))
      .map(toArticle)
      .filter((a) => (q.policies ? a.type === "policy" : q.type ? a.type === q.type : a.type !== "policy"))
      .filter((a) => !q.status || a.status === q.status)
      .filter((a) => !q.categoryId || a.categoryId === q.categoryId)
      .filter((a) => !needle || a.title.toLowerCase().includes(needle))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return paginate(items, q.page);
  },

  async publishArticle(s, campId, id, input, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const a = article(campId, id);
    checkArticle(a, version);
    const m = meta(a);
    if (typeOf(a) === "policy") {
      if (!input.note?.trim()) throw validation([{ field: "note", code: "required", message: "Say what changed in this revision." }]);
      const revisedOn = input.revisedOn ?? today();
      if (revisedOn > today())
        throw validation([{ field: "revisedOn", code: "future", message: "The revision date can't be in the future." }]);
      a.revision = (a.revision ?? 1) + (m.status === "published" || m.dirty ? 1 : 0);
      a.revisedOn = revisedOn;
      const list = adminDb().revisions.get(a.id) ?? [];
      list.push({ revision: a.revision, revisedOn, note: input.note.trim(), publishedBy: w.person.name });
      adminDb().revisions.set(a.id, list);
    }
    a.published = true;
    a.updatedAt = nowIso();
    m.status = "published";
    m.dirty = false;
    m.updatedBy = w.person.name;
    m.version += 1;
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Published",
      target: { type: "article", id: a.id, label: a.title, href: `/guide/${a.slug}` },
      reason: input.note,
    });
    return toArticle(a);
  },

  async unpublishArticle(s, campId, id, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const a = article(campId, id);
    checkArticle(a, version);
    const m = meta(a);
    a.published = false;
    m.status = "draft";
    m.updatedBy = w.person.name;
    m.version += 1;
    recordAudit(campId, actor(w), { category: "content", action: "Unpublished", target: { type: "article", id: a.id, label: a.title } });
    return toArticle(a);
  },

  async archiveArticle(s, campId, id, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const a = article(campId, id);
    checkArticle(a, version);
    const m = meta(a);
    a.published = false;
    m.status = "archived";
    m.updatedBy = w.person.name;
    m.version += 1;
    recordAudit(campId, actor(w), { category: "content", action: "Archived", target: { type: "article", id: a.id, label: a.title } });
    return toArticle(a);
  },

  async articleRevisions(s, campId, id) {
    await delay();
    adminWho(s, campId, "content.manage");
    const a = article(campId, id);
    const list = adminDb().revisions.get(a.id);
    if (list?.length) return [...list].reverse();
    return [
      { revision: a.revision ?? 1, revisedOn: a.revisedOn ?? a.updatedAt.slice(0, 10), note: "First version.", publishedBy: "Aiko Tanaka" },
    ];
  },

  async adminArticle(s, campId, id) {
    await delay();
    adminWho(s, campId, "content.manage");
    const a = article(campId, id);
    const m = meta(a);
    return {
      id: a.id,
      slug: a.slug,
      type: typeOf(a)!,
      title: a.title,
      summary: a.summary,
      body: blocksToText(a.blocks),
      audience: a.audience?.length ? "staff" : "everyone",
      categoryId: m.categoryId,
      version: m.version,
    } satisfies ArticleDraft;
  },

  async createArticle(s, campId, input) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    checkArticleInput(campId, input);
    const base = slugify(input.title);
    const taken = (slug: string) => guideDb().articles.some((x) => x.campId === campId && x.slug === slug);
    if (taken(base))
      throw validation([
        { field: "title", code: "slug_taken", message: "Another article already uses this title. Choose a different one." },
      ]);
    const a: SeedArticle = {
      id: nextAdminId("art"),
      campId,
      slug: base,
      title: input.title.trim(),
      category: categoryOf(input.type),
      summary: input.summary.trim(),
      updatedAt: nowIso(),
      revision: 1,
      published: false,
      audience: input.audience === "staff" ? [...STAFF_ROLES] : undefined,
      blocks: textToBlocks(input.body),
    };
    guideDb().articles.unshift(a);
    adminDb().articleMeta.set(a.id, {
      status: "draft",
      version: 1,
      updatedBy: w.person.name,
      dirty: false,
      categoryId: input.type === "policy" ? input.categoryId : undefined,
    });
    recordAudit(campId, actor(w), { category: "content", action: "Created draft", target: { type: "article", id: a.id, label: a.title } });
    return toArticle(a);
  },

  async updateArticle(s, campId, id, input, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const a = article(campId, id);
    checkArticle(a, version);
    if (input.type !== typeOf(a))
      throw validation([{ field: "type", code: "type_locked", message: "The section can't change after an article is created." }]);
    checkArticleInput(campId, input);
    const m = meta(a);
    a.title = input.title.trim();
    a.summary = input.summary.trim();
    a.blocks = textToBlocks(input.body);
    a.audience = input.audience === "staff" ? [...STAFF_ROLES] : undefined;
    a.updatedAt = nowIso();
    if (input.type === "policy") m.categoryId = input.categoryId;
    // Published policies keep their live revision until a new revision is published (ADM-11); other articles update live.
    m.dirty = m.status === "published" && input.type === "policy";
    m.updatedBy = w.person.name;
    m.version += 1;
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Edited",
      target: { type: "article", id: a.id, label: a.title, href: `/guide/${a.slug}` },
    });
    return toArticle(a);
  },

  async policyCategories(s, campId) {
    await delay();
    adminWho(s, campId, "content.manage");
    return policyCategoriesOf(campId);
  },

  async addPolicyCategory(s, campId, name) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    if (!campFeatures(campId).includes("policies.custom"))
      throw problem(423, "plan_locked", "Not in your plan", "Custom policy categories are part of Enterprise.", {
        current: { feature: "policies.custom" },
      });
    const clean = name.trim();
    if (!clean) throw validation([{ field: "name", code: "required", message: "Name the category." }]);
    if (policyCategoriesOf(campId).some((c) => c.name.toLowerCase() === clean.toLowerCase()))
      throw conflict("duplicate_category", "A category with this name already exists.", null);
    const c = { id: nextAdminId("pc"), campId, name: clean };
    adminDb().customCategories.push(c);
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Added policy category",
      target: { type: "policy_category", id: c.id, label: clean },
    });
    return { id: c.id, name: c.name, custom: true };
  },

  async renamePolicyCategory(s, campId, id, name) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const c = adminDb().customCategories.find((x) => x.id === id && x.campId === campId);
    if (!c) throw problem(403, "forbidden", "Standard category", "Standard categories can't be renamed.");
    if (!name.trim()) throw validation([{ field: "name", code: "required", message: "Name the category." }]);
    const before = c.name;
    c.name = name.trim();
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Renamed policy category",
      target: { type: "policy_category", id, label: c.name },
      before: { name: before },
      after: { name: c.name },
    });
    return { id: c.id, name: c.name, custom: true };
  },

  async schoolItems(s, campId, q) {
    await delay();
    adminWho(s, campId, "content.manage");
    if (!campFeatures(campId).includes("school"))
      throw problem(423, "plan_locked", "Not in your plan", "School is part of Plus.", { current: { feature: "school" } });
    const items = adminDb()
      .school.filter((x) => x.campId === campId && (!q.kind || x.kind === q.kind) && (!q.status || x.status === q.status))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toSchool);
    return paginate(items, q.page);
  },

  async schoolAudiences(s, campId) {
    await delay();
    adminWho(s, campId, "content.manage");
    return adminSchoolAudiences;
  },

  async createSchoolItem(s, campId, input) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    checkSchool(input);
    const x: StoredSchool = {
      ...input,
      start: input.start,
      end: input.end,
      id: nextAdminId("sch"),
      campId,
      status: "draft",
      updatedAt: nowIso(),
      version: 1,
    };
    adminDb().school.unshift(x);
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Created school item",
      target: { type: "school_item", id: x.id, label: x.title },
    });
    return toSchool(x);
  },

  async updateSchoolItem(s, campId, id, input, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const x = schoolItem(campId, id);
    if (x.version !== version)
      throw problem(412, "precondition_failed", "Changed by someone else", "Someone else changed this item. Review the latest version.");
    checkSchool(input);
    Object.assign(x, input, { updatedAt: nowIso(), version: x.version + 1 });
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Edited school item",
      target: { type: "school_item", id: x.id, label: x.title },
    });
    return toSchool(x);
  },

  async publishSchoolItem(s, campId, id, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const x = schoolItem(campId, id);
    if (x.version !== version)
      throw problem(412, "precondition_failed", "Changed by someone else", "Someone else changed this item. Review the latest version.");
    x.status = "published";
    x.updatedAt = nowIso();
    x.version += 1;
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Published school item",
      target: { type: "school_item", id: x.id, label: x.title },
    });
    return toSchool(x);
  },

  async archiveSchoolItem(s, campId, id, version) {
    await delay();
    const w = adminWho(s, campId, "content.manage");
    writable(campId);
    const x = schoolItem(campId, id);
    if (x.version !== version)
      throw problem(412, "precondition_failed", "Changed by someone else", "Someone else changed this item. Review the latest version.");
    x.status = "archived" as ContentStatus;
    x.updatedAt = nowIso();
    x.version += 1;
    recordAudit(campId, actor(w), {
      category: "content",
      action: "Archived school item",
      target: { type: "school_item", id: x.id, label: x.title },
    });
    return toSchool(x);
  },

  async adminCommittees(s, campId, q) {
    adminWho(s, campId);
    const page = await committeesMock.committees(s, campId, { limit: 200, status: ["active", "paused", "archived"], q: q.q || undefined });
    const needle = q.q?.trim().toLowerCase();
    const items = page.items
      .map<AdminCommittee>((c) => {
        const seed = store().committees.find((x) => x.id === c.id) as
          { budget?: { allocated?: { amountMinor: number; currency: string } } } | undefined;
        return {
          id: c.id,
          name: c.name,
          parent: c.parent?.name,
          visibility: c.visibility === "private" ? "private" : "public",
          chair: c.chair?.name,
          members: c.memberCount ?? 0,
          budget: seed?.budget?.allocated,
          status: c.status === "paused" ? "inactive" : c.status,
          version: 1,
        };
      })
      .filter((c) => !q.status || c.status === q.status)
      .filter((c) => !q.visibility || c.visibility === q.visibility)
      .filter((c) => !needle || c.name.toLowerCase().includes(needle));
    return paginate(items, q.page);
  },

  async archiveCommittee(s, campId, id, reason) {
    const w = adminWho(s, campId);
    writable(campId);
    if (!reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
    const c = await committeesMock.committee(s, campId, id);
    const next = await committeesMock.updateCommittee(s, campId, id, { status: "archived", statusReason: reason.trim() }, c.version);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Archived committee",
      target: { type: "committee", id, label: c.name, href: `/committees/${id}` },
      reason,
    });
    return {
      id,
      name: next.name,
      parent: next.parent?.name,
      visibility: next.visibility === "private" ? "private" : "public",
      chair: next.chair?.name,
      members: next.memberCount ?? 0,
      status: "archived",
      version: next.version,
    };
  },

  async restoreCommittee(s, campId, id) {
    const w = adminWho(s, campId);
    writable(campId);
    const c = await committeesMock.committee(s, campId, id);
    const next = await committeesMock.updateCommittee(s, campId, id, { status: "active" }, c.version);
    recordAudit(campId, actor(w), {
      category: "people",
      action: "Restored committee",
      target: { type: "committee", id, label: c.name, href: `/committees/${id}` },
    });
    return {
      id,
      name: next.name,
      parent: next.parent?.name,
      visibility: next.visibility === "private" ? "private" : "public",
      chair: next.chair?.name,
      members: next.memberCount ?? 0,
      status: "active",
      version: next.version,
    };
  },

  async permissionMatrix(s, campId) {
    await delay();
    adminWho(s, campId);
    return matrix(campId);
  },

  async savePermissionMatrix(s, campId, grants, version) {
    await delay();
    const w = adminWho(s, campId);
    writable(campId);
    const current = matrix(campId);
    if (version !== current.version)
      throw problem(412, "precondition_failed", "Changed by someone else", "Another admin changed permissions. Review the latest matrix.");
    for (const l of LOCKED)
      if (!(grants[l.role] ?? []).includes(l.key))
        throw conflict("admin_lockout", `${l.reason} Keep it switched on.`, { role: l.role, key: l.key });
    const changes: string[] = [];
    for (const role of MATRIX_ROLES) {
      const base = roleGrants[role].filter((k) => matrixKeys.includes(k));
      const want = (grants[role] ?? []).filter((k) => matrixKeys.includes(k));
      const added = want.filter((k) => !base.includes(k));
      const removed = base.filter((k) => !want.includes(k));
      const before = current.grants[role] ?? [];
      for (const k of want.filter((x) => !before.includes(x))) changes.push(`${roleLabels[role]} +${k}`);
      for (const k of before.filter((x) => !want.includes(x))) changes.push(`${roleLabels[role]} −${k}`);
      if (added.length || removed.length) overrides().roleGrants.set(`${campId}:${role}`, { added, removed });
      else overrides().roleGrants.delete(`${campId}:${role}`);
    }
    adminDb().matrixVersion.set(campId, current.version + 1);
    if (changes.length) {
      recordAudit(campId, actor(w), {
        category: "roles",
        action: "Changed role permissions",
        target: { type: "permissions", id: campId, label: "Permission matrix", href: "/admin/permissions" },
        after: { changes: changes.join(", ") },
      });
      for (const p of store().people.filter((x) => x.memberships.some((m) => m.campId === campId)))
        emit(campId, { topic: `user:${p.id}`, type: "access.changed", occurredAt: nowIso(), data: {} });
    }
    return matrix(campId);
  },

  async staffListings(s, campId, q) {
    await delay();
    adminWho(s, campId, "moderation.manage");
    const needle = q.q?.trim().toLowerCase();
    const items = adminDb()
      .listings.filter(
        (l) =>
          l.campId === campId && l.status === q.status && (!needle || `${l.name} ${l.services.join(" ")}`.toLowerCase().includes(needle)),
      )
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
      .map(toListing);
    return paginate(items, q.page);
  },

  async staffListing(s, campId, id) {
    await delay();
    adminWho(s, campId, "moderation.manage");
    const l = adminDb().listings.find((x) => x.id === id && x.campId === campId);
    if (!l) throw notFound();
    return toListing(l);
  },

  async decideStaffListing(s, campId, id, decision, input, version) {
    await delay();
    const w = adminWho(s, campId, "moderation.manage");
    writable(campId);
    const l = adminDb().listings.find((x) => x.id === id && x.campId === campId);
    if (!l) throw notFound();
    if (l.version !== version) throw conflict("version_mismatch", "Another admin decided this listing first.", toListing(l));
    const from = { verify: ["pending"], reject: ["pending"], suspend: ["verified"], reinstate: ["suspended"] }[decision];
    if (!from.includes(l.status))
      throw conflict("invalid_transition", "This listing has moved on. Review its current status.", toListing(l));
    if ((decision === "reject" || decision === "suspend") && !input.reason?.trim())
      throw validation([{ field: "reason", code: "required", message: "Give a reason. The submitter sees it." }]);
    l.status = ({ verify: "verified", reject: "rejected", suspend: "suspended", reinstate: "verified" } as const)[decision];
    l.version += 1;
    const label = { verify: "Verified", reject: "Rejected", suspend: "Suspended", reinstate: "Reinstated" }[decision];
    l.history.push({ at: nowIso(), by: w.person.name, action: label, reason: input.reason ?? input.note });
    recordAudit(campId, actor(w), {
      category: "moderation",
      action: `${label} staff listing`,
      target: { type: "staff_listing", id: l.id, label: l.name },
      reason: input.reason ?? input.note,
    });
    return toListing(l);
  },
};
