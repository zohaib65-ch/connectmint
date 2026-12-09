import "server-only";
import { documentSeeds, folderSeeds, libraryDefault, type SeedGrant } from "@/demo-data/documents";
import { can } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import type { DocumentsApi } from "./contract";
import type {
  Access,
  AccessLevel,
  DocAuditEntry,
  DocumentDetail,
  DocumentSummary,
  DocVersion,
  Folder,
  FolderSummary,
  Grant,
  GrantInput,
  PrincipalOption,
} from "./types";

// ---------------------------------------------------------------------------------------------------------------
// Store

type StoredVersion = { id: string; number: number; byId: string; at: string; size: number; contentType: string; note: string; restoredFrom?: number; file: string };
type StoredFolder = { id: string; campId: string; parentId: string | null; name: string; description?: string; grants?: SeedGrant[]; status: "active" | "archived"; updatedAt: string; version: number; activity: DocAuditEntry[] };
type StoredDoc = {
  id: string;
  campId: string;
  folderId: string;
  name: string;
  description?: string;
  versions: StoredVersion[];
  grants?: SeedGrant[];
  status: "processing" | "active" | "archived";
  version: number;
  activity: DocAuditEntry[];
  raceNextVersion?: boolean;
  sha?: string;
  readyAt?: number;
};

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const personName = (id: string) => store().people.find((p) => p.id === id)?.name ?? "Someone";

const db = defineDomainStore("documents", () => {
  const folders: StoredFolder[] = folderSeeds.map((f) => ({
    id: f.id,
    campId: f.campId,
    parentId: f.parentId,
    name: f.name,
    description: f.description,
    grants: f.grants ? structuredClone(f.grants) : undefined,
    status: f.archived ? "archived" : "active",
    updatedAt: ago(f.ageDays),
    version: 1,
    activity: [],
  }));
  const docs: StoredDoc[] = documentSeeds.map((d) => {
    const versions: StoredVersion[] = d.versions.map((v, i) => ({ id: `${d.id}_v${i + 1}`, number: i + 1, byId: v.by, at: ago(v.ageDays), size: v.size, contentType: v.contentType ?? d.contentType, note: v.note, restoredFrom: v.restoredFrom, file: v.file ?? d.file }));
    const activity: DocAuditEntry[] = versions.map((v) => ({ id: `${v.id}_a`, at: v.at, actor: { name: personName(v.byId) }, action: v.number === 1 ? "Uploaded the document" : `Uploaded version ${v.number}`, detail: v.note }));
    if (d.id === "doc_security") activity.push({ id: "sec_share", at: ago(5), actor: { name: "Aiko Tanaka" }, action: "Shared with Noor Haddad", detail: "Can view" });
    return { id: d.id, campId: d.campId, folderId: d.folderId, name: d.name, description: d.description, versions, grants: d.grants ? structuredClone(d.grants) : undefined, status: d.status ?? "active", version: d.versions.length, activity: activity.reverse(), raceNextVersion: d.raceNextVersion, readyAt: d.status === "processing" ? Date.now() + 10 * 60_000 : undefined };
  });
  return { folders, docs, idem: new Map<string, unknown>(), seq: 1 };
});
const newId = (p: string) => `${p}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
function once<T>(key: string | undefined, run: () => T): T {
  if (!key) return run();
  const hit = db().idem.get(key);
  if (hit) return hit as T;
  const out = run();
  db().idem.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Access

const RANK: Record<AccessLevel, number> = { view: 1, edit: 2, manage: 3 };
const top = (a: AccessLevel | null, b: AccessLevel | null) => (!a ? b : !b ? a : RANK[a] >= RANK[b] ? a : b);

function viewer(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const m = person.memberships.find((x) => x.campId === campId)!;
  const committees = store().committees.filter((c) => c.campId === campId && c.memberIds.includes(person.id)).map((c) => c.id);
  return { person, camp, roles: m.roles as string[], committees, manageAll: can(access, "documents.manage") };
}
type Viewer = ReturnType<typeof viewer>;

const matches = (v: Pick<Viewer, "roles" | "committees"> & { personId: string }, g: SeedGrant) =>
  g.type === "everyone" || (g.type === "role" && v.roles.includes(g.id!)) || (g.type === "committee" && v.committees.includes(g.id!)) || (g.type === "person" && v.personId === g.id);

const folderById = (campId: string, id: string | null) => (id ? db().folders.find((f) => f.id === id && f.campId === campId) : undefined);

/** A folder's effective grants and where they come from. */
function folderGrants(f: StoredFolder): { grants: SeedGrant[]; from?: StoredFolder } {
  if (f.grants) return { grants: f.grants };
  const parent = folderById(f.campId, f.parentId);
  if (!parent) return { grants: libraryDefault };
  const up = folderGrants(parent);
  return { grants: up.grants, from: up.from ?? parent };
}
const docGrants = (d: StoredDoc) => {
  const folder = folderById(d.campId, d.folderId)!;
  return d.grants ? { grants: d.grants, from: undefined } : { grants: folderGrants(folder).grants, from: folder };
};

function levelIn(v: Viewer, grants: SeedGrant[]): AccessLevel | null {
  if (v.manageAll) return "manage";
  return grants.reduce<AccessLevel | null>((acc, g) => (matches({ ...v, personId: v.person.id }, g) ? top(acc, g.level) : acc), null);
}
const folderLevel = (v: Viewer, f: StoredFolder) => levelIn(v, folderGrants(f).grants);
const docLevel = (v: Viewer, d: StoredDoc) => levelIn(v, docGrants(d).grants);

function folderArchived(f: StoredFolder | undefined): boolean {
  if (!f) return false;
  return f.status === "archived" || folderArchived(folderById(f.campId, f.parentId));
}

function principalLabel(campId: string, g: { type: string; id?: string }): string {
  if (g.type === "everyone") return "Everyone in the camp";
  if (g.type === "role") return ({ resident: "All residents", camp_admin: "Camp admins", coordinator: "Coordinators", staff: "Household staff" } as Record<string, string>)[g.id!] ?? g.id!;
  if (g.type === "committee") return store().committees.find((c) => c.id === g.id && c.campId === campId)?.name ?? "Committee";
  return personName(g.id!);
}
const LEVEL_TEXT: Record<AccessLevel, string> = { view: "can view", edit: "can edit", manage: "can manage" };

function members(campId: string) {
  return store()
    .people.filter((p) => p.memberships.some((m) => m.campId === campId && m.status !== "pending_verification"))
    .map((p) => ({ personId: p.id, roles: p.memberships.find((m) => m.campId === campId)!.roles as string[], committees: store().committees.filter((c) => c.campId === campId && c.memberIds.includes(p.id)).map((c) => c.id) }));
}
const peopleWith = (campId: string, grants: SeedGrant[]) => new Set(members(campId).filter((m) => grants.some((g) => matches(m, g))).map((m) => m.personId));

function summaryText(campId: string, grants: SeedGrant[]) {
  const parts = grants.map((g) => `${principalLabel(campId, g)} ${LEVEL_TEXT[g.level]}`);
  return parts.length > 2 ? `${parts.slice(0, 2).join(", ")} and ${parts.length - 2} more` : parts.join(", ");
}

function toAccess(campId: string, own: SeedGrant[] | undefined, inherited: { grants: SeedGrant[]; from?: StoredFolder }, version: number): Access {
  const grants = own ?? inherited.grants;
  return {
    mode: own ? "custom" : "inherit",
    inheritedFrom: !own && inherited.from ? { type: "folder", id: inherited.from.id, name: inherited.from.name } : undefined,
    grants: grants.map((g): Grant => ({ principal: { type: g.type, id: g.id, label: principalLabel(campId, g) }, level: g.level, source: own ? "direct" : "inherited" })),
    effectivePeopleCount: peopleWith(campId, grants).size,
    version,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Shapes

const pathOf = (f: StoredFolder | undefined): { id: string; name: string }[] => (f ? [...pathOf(folderById(f.campId, f.parentId)), { id: f.id, name: f.name }] : []);
const current = (d: StoredDoc) => d.versions.at(-1)!;
/** Processing finishes on its own a while after upload. */
const tick = (d: StoredDoc) => {
  if (d.status === "processing" && d.readyAt && Date.now() > d.readyAt) d.status = "active";
};

function docSummary(d: StoredDoc): DocumentSummary {
  tick(d);
  const c = current(d);
  const folder = folderById(d.campId, d.folderId)!;
  return { id: d.id, name: d.name, contentType: c.contentType, size: c.size, currentVersion: c.number, updatedAt: c.at, updatedBy: { id: c.byId, name: personName(c.byId) }, status: d.status, folder: { id: folder.id, name: folder.name } };
}

function visibleDocs(v: Viewer, f: StoredFolder) {
  return db().docs.filter((d) => d.folderId === f.id && d.campId === f.campId && docLevel(v, d) && (d.status !== "archived" || docLevel(v, d) === "manage"));
}

function folderSummary(v: Viewer, f: StoredFolder, level: AccessLevel): FolderSummary {
  return {
    id: f.id,
    name: f.name,
    description: f.description,
    documentCount: visibleDocs(v, f).filter((d) => d.status !== "archived").length,
    updatedAt: f.updatedAt,
    accessSummary: level === "manage" ? summaryText(f.campId, folderGrants(f).grants) : undefined,
    myLevel: level,
    status: f.status,
  };
}

function folderDetail(v: Viewer, f: StoredFolder): Folder {
  const level = folderLevel(v, f)!;
  const archived = folderArchived(f);
  return {
    ...folderSummary(v, f, level),
    parentId: f.parentId,
    path: pathOf(f),
    accessSummary: summaryText(f.campId, folderGrants(f).grants),
    permissions: { canUpload: !archived && RANK[level] >= 2, canCreateFolder: !archived && level === "manage", canManageAccess: level === "manage", canArchive: level === "manage" },
    version: f.version,
  };
}

function docDetail(v: Viewer, d: StoredDoc): DocumentDetail {
  const level = docLevel(v, d)!;
  const folder = folderById(d.campId, d.folderId)!;
  const c = current(d);
  const archived = d.status === "archived";
  const kind = c.contentType.startsWith("image/") ? "image" : c.contentType === "application/pdf" ? "pdf" : "none";
  return {
    ...docSummary(d),
    description: d.description,
    path: pathOf(folder),
    currentVersionInfo: { id: c.id, number: c.number, uploadedBy: { id: c.byId, name: personName(c.byId) }, uploadedAt: c.at, size: c.size, note: c.note },
    previewKind: d.status === "processing" ? "none" : kind,
    previewImageUrl: kind === "image" ? c.file : undefined,
    previewUrl: kind === "pdf" ? c.file : undefined,
    accessSummary: summaryText(d.campId, docGrants(d).grants),
    myLevel: level,
    folderArchived: folderArchived(folder),
    permissions: { canEdit: !archived && RANK[level] >= 2, canShare: !archived && level === "manage", canManageAccess: level === "manage", canArchive: level === "manage" },
    version: d.version,
  };
}

const versionOut = (d: StoredDoc, s: StoredVersion): DocVersion => ({ id: s.id, number: s.number, uploadedBy: { id: s.byId, name: personName(s.byId) }, uploadedAt: s.at, size: s.size, contentType: s.contentType, note: s.note, restoredFrom: s.restoredFrom, current: s === current(d) });

// ---------------------------------------------------------------------------------------------------------------
// Lookups that answer 404 for anything the caller can't open

function openFolder(v: Viewer, campId: string, id: string, need: AccessLevel = "view") {
  const f = folderById(campId, id);
  const level = f ? folderLevel(v, f) : null;
  if (!f || !level || (folderArchived(f) && level !== "manage")) throw notFound();
  if (RANK[level] < RANK[need]) throw forbidden("You need more access to this folder. Ask whoever manages it.");
  return f;
}
function openDoc(v: Viewer, campId: string, id: string, need: AccessLevel = "view") {
  const d = db().docs.find((x) => x.id === id && x.campId === campId);
  const level = d ? docLevel(v, d) : null;
  if (!d || !level || (d.status === "archived" && level !== "manage")) throw notFound();
  if (RANK[level] < RANK[need]) throw forbidden("You need more access to this document. Ask whoever shared it.");
  return d;
}
const checkVersion = (have: number, sent: number) => {
  if (have !== sent) throw problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this. We loaded the latest version.");
};
const log = (list: DocAuditEntry[], v: Viewer, action: string, detail?: string) => list.unshift({ id: newId("act"), at: new Date().toISOString(), actor: { name: v.person.name }, action, detail });

function validName(name: string, max: number, field: string, msg: string) {
  const n = name.trim();
  if (!n || n.length > max || (field === "name" && max === 80 && n.includes("/"))) throw validation([{ field, code: "invalid", message: msg }]);
  return n;
}
const nameTaken = (message: string) => problem(409, "name_taken", "Name taken", message, { errors: [{ field: "name", code: "name_taken", message }] });

/** Grants: each principal must be one the caller may grant, at or below their own level; keep one manager. */
function checkGrants(v: Viewer, campId: string, input: GrantInput[], own: AccessLevel) {
  const seen = new Set<string>();
  const out: SeedGrant[] = [];
  for (const g of input) {
    const k = `${g.principal.type}:${g.principal.id ?? ""}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (g.principal.type === "role" && g.principal.id === "staff")
      throw problem(403, "out_of_scope", "Out of scope", `You can't give access to ${principalLabel(campId, g.principal)}. Ask your camp admin.`);
    if (RANK[g.level] > RANK[own]) throw problem(403, "level_above_own", "Level too high", "You can't give more access than you have.");
    out.push({ type: g.principal.type, id: g.principal.id, level: g.level });
  }
  if (!out.some((g) => g.level === "manage")) throw conflict("last_manager", "Keep at least one person who can manage this folder.");
  return out;
}

const removedCount = (campId: string, before: SeedGrant[], after: SeedGrant[]) => {
  const a = peopleWith(campId, after);
  return [...peopleWith(campId, before)].filter((p) => !a.has(p)).length;
};

// ---------------------------------------------------------------------------------------------------------------
// API

export const documentsMock: DocumentsApi = {
  async documentRoot(session, campId) {
    await delay();
    const v = viewer(session, campId);
    const folders = db()
      .folders.filter((f) => f.campId === campId && f.parentId === null)
      .flatMap((f) => {
        const level = folderLevel(v, f);
        return level && (f.status === "active" || level === "manage") ? [folderSummary(v, f, level)] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    const canOpenFolder = (d: StoredDoc) => {
      const f = folderById(campId, d.folderId)!;
      return Boolean(folderLevel(v, f)) && !folderArchived(f);
    };
    const docs = db().docs.filter((d) => d.campId === campId && d.status !== "archived" && docLevel(v, d));
    return {
      folders,
      recent: docs.filter(canOpenFolder).map(docSummary).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
      shared: docs.filter((d) => !canOpenFolder(d)).map(docSummary),
      permissions: { canCreateFolder: v.manageAll },
    };
  },

  async searchDocuments(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const needle = q.q?.trim().toLowerCase();
    if (needle !== undefined && needle.length > 0 && needle.length < 2) throw validation([{ field: "q", code: "query_too_short", message: "Type at least 2 characters." }]);
    const status = q.status ?? "active";
    const all = db()
      .docs.filter((d) => d.campId === campId)
      .filter((d) => {
        const level = docLevel(v, d);
        if (!level) return false;
        if (status === "archived") return d.status === "archived" && level === "manage";
        return d.status !== "archived" && !folderArchived(folderById(campId, d.folderId));
      })
      .filter((d) => !needle || `${d.name} ${d.description ?? ""}`.toLowerCase().includes(needle))
      .filter((d) => !q.type || typeGroup(current(d).contentType) === q.type)
      .filter((d) => !q.folderId || d.folderId === q.folderId)
      .map(docSummary)
      .filter((d) => (!q.updatedFrom || d.updatedAt.slice(0, 10) >= q.updatedFrom) && (!q.updatedTo || d.updatedAt.slice(0, 10) <= q.updatedTo))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length };
  },

  async createDocFolder(session, campId, input, key) {
    await delay();
    const v = viewer(session, campId);
    return once(key, () => {
      const parent = input.parentId ? openFolder(v, campId, input.parentId, "manage") : undefined;
      if (!parent && !v.manageAll) throw forbidden("Only camp admins can add top-level folders.");
      if (parent && folderArchived(parent)) throw conflict("folder_archived", "This folder is archived. Restore it first.");
      const name = validName(input.name, 80, "name", "Enter a folder name up to 80 characters, without slashes.");
      if (db().folders.some((f) => f.campId === campId && f.parentId === (input.parentId ?? null) && f.name.toLowerCase() === name.toLowerCase())) throw nameTaken("A folder with this name already exists here.");
      const grants = input.access.mode === "custom" ? checkGrants(v, campId, [...input.access.grants, { principal: { type: "person", id: v.person.id }, level: "manage" }], "manage") : undefined;
      const f: StoredFolder = { id: newId("fld"), campId, parentId: input.parentId, name, description: input.description?.trim() || undefined, grants, status: "active", updatedAt: new Date().toISOString(), version: 1, activity: [] };
      db().folders.push(f);
      log(f.activity, v, "Created the folder");
      return folderDetail(v, f);
    });
  },

  async docFolder(session, campId, folderId) {
    await delay();
    const v = viewer(session, campId);
    return folderDetail(v, openFolder(v, campId, folderId));
  },

  async docFolderChildren(session, campId, folderId, q) {
    await delay();
    const v = viewer(session, campId);
    const f = openFolder(v, campId, folderId);
    const level = folderLevel(v, f)!;
    const needle = q.q?.trim().toLowerCase();
    const status = q.status ?? "active";
    const folders = db()
      .folders.filter((x) => x.parentId === f.id && x.campId === campId)
      .flatMap((x) => {
        const l = folderLevel(v, x);
        return l && (x.status === "active" || l === "manage") && (!needle || x.name.toLowerCase().includes(needle)) ? [folderSummary(v, x, l)] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    const sorters = {
      name: (a: DocumentSummary, b: DocumentSummary) => a.name.localeCompare(b.name),
      updated: (a: DocumentSummary, b: DocumentSummary) => b.updatedAt.localeCompare(a.updatedAt),
      size: (a: DocumentSummary, b: DocumentSummary) => b.size - a.size,
    };
    const items = visibleDocs(v, f)
      .filter((d) => (status === "archived" ? d.status === "archived" && level === "manage" : d.status !== "archived" || folderArchived(f)))
      .filter((d) => !needle || d.name.toLowerCase().includes(needle))
      .filter((d) => !q.type || typeGroup(current(d).contentType) === q.type)
      .map(docSummary)
      .sort(sorters[q.sort ?? "name"]);
    return { folders: q.page === 1 ? folders : [], items: items.slice((q.page - 1) * q.limit, q.page * q.limit), total: items.length };
  },

  async updateDocFolder(session, campId, folderId, input, version) {
    await delay();
    const v = viewer(session, campId);
    const f = openFolder(v, campId, folderId, "manage");
    checkVersion(f.version, version);
    if (input.name !== undefined) {
      const name = validName(input.name, 80, "name", "Enter a folder name up to 80 characters, without slashes.");
      if (db().folders.some((x) => x !== f && x.campId === campId && x.parentId === f.parentId && x.name.toLowerCase() === name.toLowerCase())) throw nameTaken("A folder with this name already exists here.");
      if (name !== f.name) log(f.activity, v, `Renamed the folder to ${name}`);
      f.name = name;
    }
    if (input.description !== undefined) f.description = input.description.trim() || undefined;
    f.version += 1;
    f.updatedAt = new Date().toISOString();
    return folderDetail(v, f);
  },

  async docFolderAccess(session, campId, folderId) {
    await delay();
    const v = viewer(session, campId);
    const f = openFolder(v, campId, folderId, "manage");
    const parent = folderById(campId, f.parentId);
    return toAccess(campId, f.grants, parent ? { grants: folderGrants(parent).grants, from: parent } : { grants: libraryDefault }, f.version);
  },

  async setDocFolderAccess(session, campId, folderId, input, version) {
    await delay();
    const v = viewer(session, campId);
    const f = openFolder(v, campId, folderId, "manage");
    checkVersion(f.version, version);
    const parent = folderById(campId, f.parentId);
    const inherited = parent ? { grants: folderGrants(parent).grants, from: parent } : { grants: libraryDefault };
    const before = folderGrants(f).grants;
    const grants = input.mode === "custom" ? checkGrants(v, campId, input.grants, "manage") : undefined;
    const removed = removedCount(campId, before, grants ?? inherited.grants);
    f.grants = grants;
    f.version += 1;
    log(f.activity, v, input.mode === "custom" ? "Changed who can access the folder" : "Set the folder to follow its parent's access");
    return { ...toAccess(campId, f.grants, inherited, f.version), removedPeopleCount: removed };
  },

  async archiveDocFolder(session, campId, folderId, version) {
    await delay();
    const v = viewer(session, campId);
    const f = openFolder(v, campId, folderId, "manage");
    checkVersion(f.version, version);
    if (f.status === "archived") throw conflict("already_archived", "This folder is already archived.");
    f.status = "archived";
    f.version += 1;
    log(f.activity, v, "Archived the folder");
    return folderDetail(v, f);
  },

  async restoreDocFolder(session, campId, folderId, version) {
    await delay();
    const v = viewer(session, campId);
    const f = openFolder(v, campId, folderId, "manage");
    checkVersion(f.version, version);
    if (folderArchived(folderById(campId, f.parentId))) throw conflict("parent_archived", "Restore the parent folder first.");
    f.status = "active";
    f.version += 1;
    log(f.activity, v, "Restored the folder");
    return folderDetail(v, f);
  },

  async docPrincipals(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const own = q.forId === "root" ? (v.manageAll ? "manage" : null) : q.forType === "folder" ? folderLevel(v, openFolder(v, campId, q.forId)) : docLevel(v, openDoc(v, campId, q.forId));
    if (own !== "manage") throw forbidden("You need Manage access to share this.");
    const needle = q.q?.trim().toLowerCase();
    const committees = store().committees.filter((c) => c.campId === campId && (v.manageAll || v.committees.includes(c.id)));
    const people = members(campId).filter((m) => m.roles.includes("resident") || m.roles.includes("camp_admin") || m.roles.includes("coordinator"));
    const items: PrincipalOption[] = [
      { type: "role", id: "resident", label: "All residents", memberCount: people.filter((p) => p.roles.includes("resident")).length, maxLevel: "view" },
      { type: "role", id: "camp_admin", label: "Camp admins", memberCount: people.filter((p) => p.roles.includes("camp_admin")).length, maxLevel: "manage" },
      { type: "role", id: "coordinator", label: "Coordinators", memberCount: people.filter((p) => p.roles.includes("coordinator")).length, maxLevel: "manage" },
      // Out of scope: offered so the 403 out_of_scope path can be seen.
      { type: "role", id: "staff", label: "Household staff", maxLevel: "view" },
      ...committees.map((c): PrincipalOption => ({ type: "committee", id: c.id, label: c.name, memberCount: c.memberIds.length, maxLevel: "manage" })),
      ...people.map((p): PrincipalOption => ({ type: "person", id: p.personId, label: personName(p.personId), maxLevel: "manage" })),
    ];
    return { items: items.filter((p) => !needle || p.label.toLowerCase().includes(needle)) };
  },

  async createDocument(session, campId, input, key) {
    await delay();
    const v = viewer(session, campId);
    return once(key, () => {
      const f = openFolder(v, campId, input.folderId, "edit");
      if (folderArchived(f)) throw conflict("folder_archived", "This folder is archived. Restore it to upload.");
      const upload = store().uploads.get(input.uploadId);
      if (!upload || upload.campId !== campId || upload.status !== "ready") throw validation([{ field: "file", code: "upload_not_ready", message: "The file didn't finish uploading. Try again." }]);
      if (/eicar|virus/i.test(upload.fileName)) throw validation([{ field: "file", code: "infected", message: `We couldn't accept ${upload.fileName}: it failed the security scan.` }]);
      const name = validName(input.name, 120, "name", "Enter a name up to 120 characters.");
      const same = db().docs.find((d) => d.campId === campId && d.folderId === f.id && d.name.toLowerCase() === name.toLowerCase() && d.status !== "archived");
      if (same) throw problem(409, "name_taken", "Name taken", `A document called ${name} is already in this folder.`, { current: { documentId: same.id, canEdit: RANK[docLevel(v, same) ?? "view"] >= 2 } as never, errors: [{ field: "name", code: "name_taken", message: `A document called ${name} is already in this folder.` }] });
      const dup = upload.sha256 ? db().docs.find((d) => d.campId === campId && d.sha === upload.sha256 && docLevel(v, d)) : undefined;
      if (dup && !input.allowDuplicate) {
        const where = folderById(campId, dup.folderId)!;
        throw problem(409, "duplicate_file", "Same file", `This file matches ${dup.name} in ${where.name}. Upload anyway or cancel this file.`, { current: { documentId: dup.id, name: dup.name, folder: where.name } as never });
      }
      const d: StoredDoc = {
        id: newId("doc"),
        campId,
        folderId: f.id,
        name,
        description: input.description?.trim() || undefined,
        versions: [{ id: newId("ver"), number: 1, byId: v.person.id, at: new Date().toISOString(), size: upload.size, contentType: upload.contentType, note: "First upload", file: mockUploadUrl(input.uploadId) }],
        status: "processing",
        readyAt: Date.now() + 8_000,
        version: 1,
        activity: [],
        sha: upload.sha256,
      };
      log(d.activity, v, "Uploaded the document");
      db().docs.push(d);
      f.updatedAt = new Date().toISOString();
      return docDetail(v, d);
    });
  },

  async document(session, campId, documentId) {
    await delay();
    const v = viewer(session, campId);
    return docDetail(v, openDoc(v, campId, documentId));
  },

  async updateDocument(session, campId, documentId, input, version) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId, "edit");
    if (d.status === "archived") throw conflict("document_archived", "This document is archived and read-only.");
    checkVersion(d.version, version);
    if (input.name !== undefined) {
      const name = validName(input.name, 120, "name", "Enter a name up to 120 characters.");
      if (db().docs.some((x) => x !== d && x.campId === campId && x.folderId === d.folderId && x.name.toLowerCase() === name.toLowerCase())) throw nameTaken("A document with this name is already in this folder.");
      if (name !== d.name) log(d.activity, v, `Renamed the document to ${name}`);
      d.name = name;
    }
    if (input.description !== undefined) {
      if (input.description.length > 500) throw validation([{ field: "description", code: "too_long", message: "Keep the description under 500 characters." }]);
      d.description = input.description.trim() || undefined;
    }
    d.version += 1;
    return docDetail(v, d);
  },

  async documentVersions(session, campId, documentId) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId);
    const items = [...d.versions].reverse().map((s) => versionOut(d, s));
    return { items, total: items.length };
  },

  async uploadDocumentVersion(session, campId, documentId, input, version, key) {
    await delay();
    const v = viewer(session, campId);
    return once(key, () => {
      const d = openDoc(v, campId, documentId, "edit");
      if (d.status === "archived") throw conflict("document_archived", "This document is archived and read-only.");
      // Concurrent upload: someone else's version lands first, once.
      if (d.raceNextVersion) {
        d.raceNextVersion = false;
        const c = current(d);
        d.versions.push({ ...c, id: newId("ver"), number: c.number + 1, byId: "u_daniel", at: new Date().toISOString(), note: "Fixed a typo on page 3" });
        d.version += 1;
        log(d.activity, { person: { name: "Daniel Okafor" } } as Viewer, `Uploaded version ${c.number + 1}`, "Fixed a typo on page 3");
      }
      checkVersion(d.version, version);
      const note = input.note.trim();
      if (note.length < 3 || note.length > 280) throw validation([{ field: "note", code: "invalid", message: "Say what changed in this version, in 3 to 280 characters." }]);
      const upload = store().uploads.get(input.uploadId);
      if (!upload || upload.campId !== campId || upload.status !== "ready") throw validation([{ field: "file", code: "upload_not_ready", message: "The file didn't finish uploading. Try again." }]);
      if (/eicar|virus/i.test(upload.fileName)) throw validation([{ field: "file", code: "infected", message: `We couldn't accept ${upload.fileName}: it failed the security scan.` }]);
      const s: StoredVersion = { id: newId("ver"), number: current(d).number + 1, byId: v.person.id, at: new Date().toISOString(), size: upload.size, contentType: upload.contentType, note, file: mockUploadUrl(input.uploadId) };
      d.versions.push(s);
      d.version += 1;
      d.sha = upload.sha256;
      log(d.activity, v, `Uploaded version ${s.number}`, note);
      return { version: versionOut(d, s), document: docDetail(v, d) };
    });
  },

  async restoreDocumentVersion(session, campId, documentId, versionId, input, version, key) {
    await delay();
    const v = viewer(session, campId);
    return once(key, () => {
      const d = openDoc(v, campId, documentId, "edit");
      if (d.status === "archived") throw conflict("document_archived", "This document is archived and read-only.");
      checkVersion(d.version, version);
      const from = d.versions.find((x) => x.id === versionId);
      if (!from) throw notFound();
      const s: StoredVersion = { ...from, id: newId("ver"), number: current(d).number + 1, byId: v.person.id, at: new Date().toISOString(), note: input.note?.trim() || `Restored version ${from.number}`, restoredFrom: from.number };
      d.versions.push(s);
      d.version += 1;
      log(d.activity, v, `Restored version ${from.number} as version ${s.number}`);
      return versionOut(d, s);
    });
  },

  async documentDownload(session, campId, documentId, versionId) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId);
    const s = versionId ? d.versions.find((x) => x.id === versionId) : current(d);
    if (!s) throw notFound();
    return { url: s.file, fileName: d.name, contentType: s.contentType, expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() };
  },

  async documentAccess(session, campId, documentId) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId);
    const folder = folderById(campId, d.folderId)!;
    return toAccess(campId, d.grants, { grants: folderGrants(folder).grants, from: folder }, d.version);
  },

  async setDocumentAccess(session, campId, documentId, input, version) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId, "manage");
    checkVersion(d.version, version);
    const folder = folderById(campId, d.folderId)!;
    const inherited = { grants: folderGrants(folder).grants, from: folder };
    const before = docGrants(d).grants;
    const grants = input.mode === "custom" ? checkGrants(v, campId, input.grants, "manage") : undefined;
    const removed = removedCount(campId, before, grants ?? inherited.grants);
    d.grants = grants;
    d.version += 1;
    log(d.activity, v, input.mode === "custom" ? "Changed who can access the document" : "Set the document to follow its folder's access");
    return { ...toAccess(campId, d.grants, inherited, d.version), removedPeopleCount: removed };
  },

  async shareDocument(session, campId, documentId, input, key) {
    await delay();
    const v = viewer(session, campId);
    return once(key, () => {
      const d = openDoc(v, campId, documentId, "manage");
      if (d.status === "archived") throw conflict("document_archived", "This document is archived and read-only.");
      if (!input.grants.length) throw validation([{ field: "principals", code: "required", message: "Pick at least one person, role or committee." }]);
      const base = docGrants(d).grants.map((g): GrantInput => ({ principal: { type: g.type, id: g.id }, level: g.level }));
      const merged = new Map<string, GrantInput>(base.map((g) => [`${g.principal.type}:${g.principal.id ?? ""}`, g]));
      for (const g of input.grants) merged.set(`${g.principal.type}:${g.principal.id ?? ""}`, g);
      d.grants = checkGrants(v, campId, [...merged.values()], "manage");
      d.version += 1;
      const names = input.grants.map((g) => principalLabel(campId, g.principal)).join(", ");
      log(d.activity, v, `Shared with ${names}`, `${input.grants[0]!.level === "view" ? "Can view" : input.grants[0]!.level === "edit" ? "Can edit" : "Can manage"}${input.notify ? ", notified" : ""}`);
      const folder = folderById(campId, d.folderId)!;
      return toAccess(campId, d.grants, { grants: folderGrants(folder).grants, from: folder }, d.version);
    });
  },

  async archiveDocument(session, campId, documentId, version) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId, "manage");
    checkVersion(d.version, version);
    if (d.status === "archived") throw conflict("already_archived", "This document is already archived.");
    d.status = "archived";
    d.version += 1;
    log(d.activity, v, "Archived the document");
    return docDetail(v, d);
  },

  async restoreDocument(session, campId, documentId, version) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId, "manage");
    checkVersion(d.version, version);
    const folder = folderById(campId, d.folderId)!;
    if (folderArchived(folder)) throw conflict("folder_archived", `Restore the folder ${folder.name} first.`);
    d.status = "active";
    d.version += 1;
    log(d.activity, v, "Restored the document");
    return docDetail(v, d);
  },

  async documentActivity(session, campId, documentId) {
    await delay();
    const v = viewer(session, campId);
    const d = openDoc(v, campId, documentId);
    return { items: d.activity, total: d.activity.length };
  },
};

/** Coarse file groups for the Type filter. */
export function typeGroup(contentType: string): "pdf" | "image" | "office" | "text" | "other" {
  if (contentType === "application/pdf") return "pdf";
  if (contentType.startsWith("image/")) return "image";
  if (contentType.includes("officedocument") || contentType.includes("msword") || contentType.includes("ms-excel") || contentType.includes("ms-powerpoint")) return "office";
  if (contentType.startsWith("text/")) return "text";
  return "other";
}

