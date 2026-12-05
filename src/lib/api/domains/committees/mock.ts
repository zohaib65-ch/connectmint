// Committees mock: in-process stand-in for docs/api-contract.md § Committees. Server-only.
import "server-only";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import type { Money } from "@/lib/format/money";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay, memberCamp } from "../../mock/core";
import { mockUploadUrl } from "../../mock/uploads";
import { publishedEvents } from "../events/mock";
import { upcomingMeetings } from "../meetings/mock";
import { store } from "../../mock/store";
import type { SeedCamp, SeedPerson } from "@/demo-data/people";
import type { CommitteesApi } from "./contract";
import {
  seedAudit,
  seedCommittees,
  seedInvitations,
  seedMembers,
  seedProjects,
  seedRequests,
  seedTasks,
  type SeedCommittee,
} from "@/demo-data/committees";
import type {
  ActivityItem,
  AuditEntry,
  Committee,
  CommitteeRole,
  CommitteeSummary,
  CommitteeType,
  CommitteeViewer,
  Member,
  MembershipRequest,
  MyMembership,
  PersonRef,
  Project,
  ProjectDetail,
  ProjectStatus,
  Task,
  ViewerCommitteeRole,
} from "./types";
import { committeeTypes } from "./types";

// ---------- store ----------

type CommitteeRec = Omit<SeedCommittee, "createdDayOffset"> & { createdAt: string; version: number };
type MemberRec = { id: string; committeeId: string; personId: string; role: CommitteeRole; joinedAt: string; version: number };
type InvitationRec = { id: string; committeeId: string; personId: string; invitedBy: string; createdAt: string };
type RequestRec = {
  id: string;
  committeeId: string;
  personId: string;
  message?: string;
  createdAt: string;
  status: "pending" | "approved" | "declined";
  decidedBy?: string;
  decidedAt?: string;
  reason?: string;
  /** Demo: another manager decides this one first (409 already_decided). */
  raceOnce?: boolean;
};
type AuditRec = { id: string; committeeId: string; actorId: string; action: string; before?: string; after?: string; reason?: string; occurredAt: string };
type ActivityRec = Omit<ActivityItem, "actor"> & { committeeId: string; actorId: string };
type ProjectRec = {
  id: string;
  committeeId: string;
  title: string;
  description?: string;
  status: Exclude<ProjectStatus, "blocked">;
  archivedFrom?: Exclude<ProjectStatus, "blocked" | "archived">;
  priority: Project["priority"];
  ownerIds: string[];
  deadline?: string;
  dependsOnIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
};
type TaskRec = {
  id: string;
  projectId: string;
  title: string;
  assigneeId?: string;
  dueDate?: string;
  done: boolean;
  doneAt?: string;
  doneBy?: string;
  createdBy: string;
  version: number;
};
type ProjectAuditRec = { id: string; projectId: string; actorId: string; action: string; before?: string; after?: string; occurredAt: string };

const CAMP_BUDGET_POOL: Record<string, number> = { camp_alder: 5000000, camp_birch: 300000 };
const statusWord: Record<string, string> = { not_started: "Not started", in_progress: "In progress", completed: "Completed", archived: "Archived" };

function build() {
  const now = Date.now();
  const iso = (dayOffset: number) => new Date(now + dayOffset * 86_400_000).toISOString();
  const tz = (campId: string) => store().camps.find((c) => c.id === campId)?.timeZone ?? "UTC";
  const localDay = (campId: string, offset: number) => addDaysToLocalDate(localDateInZone(new Date(now), tz(campId)), offset);
  const committeeCamp = new Map(seedCommittees.map((c) => [c.id, c.campId]));

  const committees: CommitteeRec[] = seedCommittees.map(({ createdDayOffset, ...c }) => ({ ...structuredClone(c), createdAt: iso(createdDayOffset), version: 1 }));
  const members: MemberRec[] = seedMembers.map((x) => ({ id: x.id, committeeId: x.committeeId, personId: x.personId, role: x.role, joinedAt: iso(x.joinedDayOffset), version: 1 }));
  const invitations: InvitationRec[] = seedInvitations.map((x) => ({ id: x.id, committeeId: x.committeeId, personId: x.personId, invitedBy: x.invitedBy, createdAt: iso(x.dayOffset) }));
  const requests: RequestRec[] = seedRequests.map((x) => ({
    id: x.id,
    committeeId: x.committeeId,
    personId: x.personId,
    message: x.message,
    createdAt: iso(x.dayOffset),
    status: "pending",
    raceOnce: x.id === "req_env_karim",
  }));
  let a = 0;
  const audit: AuditRec[] = seedAudit.map((x) => ({
    id: `aud_${++a}`,
    committeeId: x.committeeId,
    actorId: x.actorId,
    action: x.action,
    before: x.before,
    after: x.after,
    reason: x.reason,
    occurredAt: iso(x.dayOffset),
  }));
  const projects: ProjectRec[] = seedProjects.map((p) => ({
    id: p.id,
    committeeId: p.committeeId,
    title: p.title,
    description: p.description,
    status: p.status === "blocked" ? "in_progress" : p.status,
    archivedFrom: p.archivedFrom === "blocked" || p.archivedFrom === "archived" ? undefined : p.archivedFrom,
    priority: p.priority,
    ownerIds: p.ownerIds,
    deadline: p.deadlineOffset === undefined ? undefined : localDay(committeeCamp.get(p.committeeId) ?? "", p.deadlineOffset),
    dependsOnIds: p.dependsOnIds,
    createdBy: p.createdBy,
    createdAt: iso(p.createdDayOffset),
    updatedAt: iso(Math.min(-1, p.createdDayOffset + 5)),
    version: 1,
  }));
  const tasks: TaskRec[] = seedTasks.map((x) => {
    const project = projects.find((p) => p.id === x.projectId);
    return {
      id: x.id,
      projectId: x.projectId,
      title: x.title,
      assigneeId: x.assigneeId,
      dueDate: x.dueOffset === undefined ? undefined : localDay(project ? (committeeCamp.get(project.committeeId) ?? "") : "", x.dueOffset),
      done: x.done,
      doneAt: x.done ? iso(-3) : undefined,
      doneBy: x.done ? (x.assigneeId ?? x.createdBy) : undefined,
      createdBy: x.createdBy,
      version: 1,
    };
  });
  let act = 0;
  const activity: ActivityRec[] = [];
  for (const mbr of members) {
    if (mbr.committeeId === "cmt_facilities") continue;
    activity.push({
      id: `act_${++act}`,
      committeeId: mbr.committeeId,
      actorId: mbr.personId,
      type: "member_joined",
      summary: "joined the committee",
      link: { kind: "member", id: mbr.id },
      occurredAt: mbr.joinedAt,
    });
  }
  for (const p of projects) {
    activity.push({
      id: `act_${++act}`,
      committeeId: p.committeeId,
      actorId: p.createdBy,
      type: "project_created",
      summary: `started the project "${p.title}"`,
      link: { kind: "project", id: p.id },
      occurredAt: p.createdAt,
    });
    if (p.status === "completed")
      activity.push({
        id: `act_${++act}`,
        committeeId: p.committeeId,
        actorId: p.ownerIds[0] ?? p.createdBy,
        type: "project_completed",
        summary: `completed "${p.title}"`,
        link: { kind: "project", id: p.id },
        occurredAt: p.updatedAt,
      });
  }
  const projectAudit: ProjectAuditRec[] = projects.map((p, i) => ({ id: `pa_${i}`, projectId: p.id, actorId: p.createdBy, action: "created", occurredAt: p.createdAt }));
  return { committees, members, invitations, requests, audit, activity, projects, tasks, projectAudit, seq: 1000 };
}

const db = defineDomainStore("committees", build);
const nextId = (prefix: string) => `${prefix}_${++db().seq}`;
const nowIso = () => new Date().toISOString();

// ---------- people and access ----------

function personById(id: string): SeedPerson | undefined {
  return store().people.find((p) => p.id === id);
}

function ref(personId: string, campId?: string): PersonRef {
  const p = personById(personId);
  if (!p) return { id: personId, name: "Former resident", avatarUrl: null };
  const m = campId ? p.memberships.find((x) => x.campId === campId) : p.memberships[0];
  const house = p.directoryVisible ? store().households.find((h) => h.id === m?.householdId)?.houseNumber : undefined;
  return { id: p.id, name: p.name, avatarUrl: null, ...(house ? { houseNumber: house } : {}) };
}

function campRoles(personId: string, campId: string) {
  const m = personById(personId)?.memberships.find((x) => x.campId === campId && x.status !== "pending_verification");
  return { roles: m?.roles ?? [], area: m?.coordinatorArea, inCamp: !!m };
}

const isVerifiedAdult = (personId: string, campId: string) => {
  const m = personById(personId)?.memberships.find((x) => x.campId === campId && x.status !== "pending_verification");
  return !!m && m.roles.includes("resident") && !m.unverified;
};

function inScopeTypes(area: string | undefined): CommitteeType[] {
  if (area === "children") return ["childrens", "youth"];
  if (area === "social") return ["social"];
  return [];
}

function campOf(campId: string): SeedCamp {
  const camp = store().camps.find((c) => c.id === campId);
  if (!camp) throw notFound();
  return camp;
}

function viewerFor(personId: string, c: CommitteeRec): CommitteeViewer {
  const { roles, area } = campRoles(personId, c.campId);
  const mem = db().members.find((x) => x.committeeId === c.id && x.personId === personId);
  const role: ViewerCommitteeRole = mem?.role ?? "none";
  const isAdmin = roles.includes("camp_admin");
  const inScope = inScopeTypes(area).includes(c.type);
  const officerManager = role === "chair" || role === "co_chair";
  const manager = officerManager || isAdmin || inScope;
  const finance = featuresForPlan(campOf(c.campId).plan).includes("finance");
  const budgetRole = officerManager || role === "treasurer" || isAdmin || roles.includes("finance_officer");
  return {
    role,
    isMember: !!mem,
    canManage: manager,
    canManageMembers: manager,
    canAssignChair: isAdmin || inScope,
    canEdit: manager,
    canUnarchive: isAdmin,
    canViewBudget: budgetRole && finance,
    canAllocateBudget: finance && (isAdmin || roles.includes("finance_officer")),
    canRequestFunds: finance && (officerManager || role === "treasurer"),
    canCreateEvent: !!mem || manager,
    // Decision D-064: the secretary drafts minutes; only the chair or co-chair approves them.
    canDraftMinutes: manager || role === "secretary",
    canApproveMinutes: officerManager,
  };
}

/** For the finance mock: a camp's committees with their officers (chair, co-chair, treasurer). */
export function committeesForFinance(campId: string): { id: string; name: string; officers: { personId: string; role: CommitteeRole }[] }[] {
  return db()
    .committees.filter((c) => c.campId === campId)
    .map((c) => ({
      id: c.id,
      name: c.name,
      officers: db()
        .members.filter((m) => m.committeeId === c.id && (m.role === "chair" || m.role === "co_chair" || m.role === "treasurer"))
        .map((m) => ({ personId: m.personId, role: m.role })),
    }));
}

/**
 * For other domain mocks (meetings): the person's role in a committee and what they may manage there.
 * Returns null when the committee doesn't exist in that camp.
 */
export function committeeMembershipOf(campId: string, committeeId: string, personId: string) {
  const c = db().committees.find((x) => x.id === committeeId && x.campId === campId);
  if (!c) return null;
  const v = viewerFor(personId, c);
  return {
    committeeId: c.id,
    name: c.name,
    status: c.status,
    visibility: c.visibility,
    role: v.role,
    isMember: v.isMember,
    canManage: v.canManage,
    canDraftMinutes: v.canDraftMinutes,
    canApproveMinutes: v.canApproveMinutes,
    /** Members, plus managers in scope (ADM, COO) who can open the workspace. */
    canView: v.isMember || v.canManage,
    memberIds: db()
      .members.filter((m) => m.committeeId === c.id)
      .map((m) => m.personId),
  };
}

function ctx(session: Session, campId: string) {
  const { person, camp } = memberCamp(session, campId);
  return { me: person.id, camp };
}

function findCommittee(campId: string, committeeId: string): CommitteeRec {
  const c = db().committees.find((x) => x.id === committeeId && x.campId === campId);
  if (!c) throw notFound();
  return c;
}

const versionMismatch = (current?: unknown) =>
  problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this while you were editing.", { current });

function canSeeWorkspace(v: CommitteeViewer) {
  return v.isMember || v.canManage;
}

function requireWorkspace(me: string, c: CommitteeRec) {
  const v = viewerFor(me, c);
  if (!canSeeWorkspace(v)) throw forbidden("Only committee members can open this part of the workspace.");
  return v;
}

function myMembership(me: string, c: CommitteeRec): MyMembership {
  const mem = db().members.find((x) => x.committeeId === c.id && x.personId === me);
  if (mem) return { status: "member", role: mem.role };
  const inv = db().invitations.find((x) => x.committeeId === c.id && x.personId === me);
  if (inv) return { status: "invited", invitationId: inv.id };
  if (db().requests.some((x) => x.committeeId === c.id && x.personId === me && x.status === "pending")) return { status: "pending" };
  return { status: "none" };
}

const membersOf = (committeeId: string) => db().members.filter((m) => m.committeeId === committeeId);
const holder = (committeeId: string, role: CommitteeRole) => membersOf(committeeId).find((m) => m.role === role);

function iconOut(icon: CommitteeRec["icon"]): CommitteeSummary["icon"] {
  return icon;
}

function summary(me: string, c: CommitteeRec): CommitteeSummary {
  const mine = myMembership(me, c);
  const v = viewerFor(me, c);
  const chair = holder(c.id, "chair");
  const parent = c.parentId ? db().committees.find((x) => x.id === c.parentId) : undefined;
  const showCount = c.visibility === "public" || mine.status === "member" || v.canManage;
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    description: c.description,
    icon: iconOut(c.icon),
    visibility: c.visibility,
    status: c.status,
    chair: chair ? ref(chair.personId, c.campId) : { id: "none", name: "No chair", avatarUrl: null },
    ...(showCount ? { memberCount: membersOf(c.id).length } : {}),
    ...(parent ? { parent: { id: parent.id, name: parent.name } } : {}),
    myMembership: mine,
  };
}

function money(campId: string, amountMinor: number): Money {
  return { amountMinor, currency: campOf(campId).currency };
}

function fiscalYear() {
  return String(new Date().getUTCFullYear());
}

function full(me: string, c: CommitteeRec): Committee {
  const v = viewerFor(me, c);
  const base = summary(me, c);
  const inside = canSeeWorkspace(v);
  const showPlans = inside || c.visibility === "public";
  const co = holder(c.id, "co_chair");
  const sec = holder(c.id, "secretary");
  const tre = holder(c.id, "treasurer");
  const finance = featuresForPlan(campOf(c.campId).plan).includes("finance");
  const b = c.budget ?? { allocated: 0, committed: 0, actual: 0 };
  return {
    ...base,
    ...(co ? { coChair: ref(co.personId, c.campId) } : {}),
    ...(inside && sec ? { secretary: ref(sec.personId, c.campId) } : {}),
    ...(inside && tre ? { treasurer: ref(tre.personId, c.campId) } : {}),
    goals: showPlans ? c.goals : [],
    ...(showPlans && c.meetingSchedule ? { meetingSchedule: c.meetingSchedule } : {}),
    subcommittees: db()
      .committees.filter((x) => x.parentId === c.id)
      .map((x) => ({ id: x.id, name: x.name })),
    ...(v.canViewBudget
      ? {
          budget: {
            fiscalYear: fiscalYear(),
            allocated: money(c.campId, b.allocated),
            committed: money(c.campId, b.committed),
            actual: money(c.campId, b.actual),
            available: money(c.campId, b.allocated - b.committed - b.actual),
          },
        }
      : {}),
    ...(!finance && (v.role === "chair" || v.role === "co_chair" || v.role === "treasurer" || v.canAllocateBudget || v.canUnarchive)
      ? { budgetPlanLocked: true }
      : {}),
    ...(inside && c.conversationId ? { conversationId: c.conversationId } : {}),
    ...(inside && c.documentsFolderId ? { documentsFolderId: c.documentsFolderId } : {}),
    viewer: v,
    version: c.version,
  };
}

function memberOut(m: MemberRec, campId: string): Member {
  return { membershipId: m.id, person: ref(m.personId, campId), role: m.role, joinedAt: m.joinedAt, version: m.version };
}

const roleLabel: Record<string, string> = { chair: "Chair", co_chair: "Co-chair", secretary: "Secretary", treasurer: "Treasurer", member: "Member" };

function logAudit(committeeId: string, actorId: string, action: string, extra: Partial<AuditRec> = {}) {
  db().audit.push({ id: nextId("aud"), committeeId, actorId, action, occurredAt: nowIso(), ...extra });
}

function logActivity(committeeId: string, actorId: string, type: ActivityItem["type"], summaryText: string, link: ActivityItem["link"]) {
  db().activity.push({ id: nextId("act"), committeeId, actorId, type, summary: summaryText, link, occurredAt: nowIso() });
}

function addMember(c: CommitteeRec, personId: string, role: CommitteeRole): MemberRec {
  const rec: MemberRec = { id: nextId("mem"), committeeId: c.id, personId, role, joinedAt: nowIso(), version: 1 };
  db().members.push(rec);
  db().invitations = db().invitations.filter((i) => !(i.committeeId === c.id && i.personId === personId));
  logActivity(c.id, personId, "member_joined", "joined the committee", { kind: "member", id: rec.id });
  return rec;
}

function todayIn(campId: string) {
  return localDateInZone(new Date(), campOf(campId).timeZone);
}

function linkedIds(c: CommitteeRec): string[] {
  const ids = new Set([c.id]);
  if (c.parentId) ids.add(c.parentId);
  for (const x of db().committees) if (x.parentId === c.id) ids.add(x.id);
  return [...ids];
}

// ---------- projects ----------

function projectStatus(p: ProjectRec): ProjectStatus {
  if (p.status === "not_started" || p.status === "in_progress") {
    const open = p.dependsOnIds.some((id) => {
      const d = db().projects.find((x) => x.id === id);
      return d && d.status !== "completed" && d.status !== "archived";
    });
    if (open) return "blocked";
  }
  return p.status;
}

const linkOf = (p: ProjectRec) => ({ id: p.id, title: p.title, status: projectStatus(p) });

function projectOut(me: string, c: CommitteeRec, p: ProjectRec): Project {
  const tasks = db().tasks.filter((t) => t.projectId === p.id);
  const v = viewerFor(me, c);
  return {
    id: p.id,
    title: p.title,
    ...(p.description ? { description: p.description } : {}),
    status: projectStatus(p),
    ...(projectStatus(p) === "blocked" && (p.status === "not_started" || p.status === "in_progress") ? { stage: p.status } : {}),
    priority: p.priority,
    owners: p.ownerIds.map((id) => ref(id, c.campId)),
    ...(p.deadline ? { deadline: p.deadline } : {}),
    taskCounts: { done: tasks.filter((t) => t.done).length, total: tasks.length },
    dependsOn: p.dependsOnIds.map((id) => db().projects.find((x) => x.id === id)).filter((x): x is ProjectRec => !!x).map(linkOf),
    neededBy: db().projects.filter((x) => x.dependsOnIds.includes(p.id)).map(linkOf),
    updatedAt: p.updatedAt,
    canEdit: v.canManage || p.ownerIds.includes(me),
    version: p.version,
  };
}

function findProject(c: CommitteeRec, projectId: string): ProjectRec {
  const p = db().projects.find((x) => x.id === projectId && x.committeeId === c.id);
  if (!p) throw notFound();
  return p;
}

function wouldCycle(projectId: string, dependsOnIds: string[]): boolean {
  const seen = new Set<string>();
  const stack = [...dependsOnIds];
  while (stack.length) {
    const id = stack.pop() as string;
    if (id === projectId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(db().projects.find((x) => x.id === id)?.dependsOnIds ?? []));
  }
  return false;
}

function logProject(p: ProjectRec, actorId: string, action: string, before?: string, after?: string) {
  db().projectAudit.push({ id: nextId("pa"), projectId: p.id, actorId, action, before, after, occurredAt: nowIso() });
  p.updatedAt = nowIso();
  p.version += 1;
}

function taskOut(me: string, c: CommitteeRec, p: ProjectRec, t: TaskRec): Task {
  const v = viewerFor(me, c);
  const power = v.canManage || p.ownerIds.includes(me);
  return {
    id: t.id,
    title: t.title,
    ...(t.assigneeId ? { assignee: ref(t.assigneeId, c.campId) } : {}),
    ...(t.dueDate ? { dueDate: t.dueDate } : {}),
    done: t.done,
    ...(t.doneAt ? { doneAt: t.doneAt } : {}),
    ...(t.doneBy ? { doneBy: ref(t.doneBy, c.campId) } : {}),
    createdBy: ref(t.createdBy, c.campId),
    canTick: power || t.assigneeId === me,
    canEdit: power || t.createdBy === me,
    version: t.version,
  };
}

function requireProjectEdit(me: string, c: CommitteeRec, p: ProjectRec) {
  const v = requireWorkspace(me, c);
  if (!(v.canManage || p.ownerIds.includes(me))) throw forbidden("Only project owners and committee managers can change this project.");
}

function validateProjectInput(input: { title?: string; description?: string; ownerIds?: string[]; dependsOnIds?: string[]; deadline?: string | null }, c: CommitteeRec, creating: boolean) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (creating || input.title !== undefined) {
    const t = (input.title ?? "").trim();
    if (t.length < 3 || t.length > 120) errors.push({ field: "title", code: "invalid", message: "Enter a project title of 3 to 120 characters." });
  }
  if ((input.description ?? "").length > 2000) errors.push({ field: "description", code: "too_long", message: "Use 2,000 characters or fewer." });
  if (creating || input.ownerIds !== undefined) {
    const owners = input.ownerIds ?? [];
    if (owners.length < 1) errors.push({ field: "ownerIds", code: "required", message: "Choose at least one owner." });
    else if (owners.length > 5) errors.push({ field: "ownerIds", code: "too_many", message: "Choose up to 5 owners." });
    else if (owners.some((id) => !membersOf(c.id).some((m) => m.personId === id)))
      errors.push({ field: "ownerIds", code: "owner_not_member", message: "Owners must be members of this committee." });
  }
  if ((input.dependsOnIds ?? []).length > 10) errors.push({ field: "dependsOnIds", code: "too_many", message: "Choose up to 10 projects." });
  if (input.deadline && input.deadline < todayIn(c.campId)) errors.push({ field: "deadline", code: "in_past", message: "Choose today or a later date." });
  if (errors.length) throw validation(errors);
}

function validateTask(input: { title?: string; dueDate?: string | null; assigneeId?: string | null }, c: CommitteeRec, p: ProjectRec, creating: boolean) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (creating || input.title !== undefined) {
    const t = (input.title ?? "").trim();
    if (t.length < 2 || t.length > 160) errors.push({ field: "title", code: "invalid", message: "Enter a task of 2 to 160 characters." });
  }
  if (input.assigneeId && !membersOf(c.id).some((m) => m.personId === input.assigneeId))
    errors.push({ field: "assigneeId", code: "not_member", message: "Choose a committee member." });
  if (input.dueDate && p.deadline && input.dueDate > p.deadline)
    errors.push({ field: "dueDate", code: "due_after_deadline", message: "Pick a date on or before the project deadline." });
  if (errors.length) throw validation(errors);
}

// ---------- committee input ----------

function validateCommittee(
  me: string,
  campId: string,
  input: {
    name?: string;
    type?: CommitteeType;
    description?: string;
    chairId?: string;
    coChairId?: string | null;
    secretaryId?: string | null;
    treasurerId?: string | null;
    parentCommitteeId?: string | null;
    goals?: string[];
    initialMemberIds?: string[];
  },
  selfId: string | null,
) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (name.length < 2) errors.push({ field: "name", code: "required", message: "Enter a committee name." });
    else if (name.length > 80) errors.push({ field: "name", code: "too_long", message: "Use 80 characters or fewer." });
  }
  if (input.type !== undefined && !committeeTypes.includes(input.type)) errors.push({ field: "type", code: "required", message: "Choose a committee type." });
  if (input.description !== undefined) {
    const d = input.description.trim();
    if (d.length < 10) errors.push({ field: "description", code: "too_short", message: "Describe what the committee does in at least 10 characters." });
    else if (d.length > 1000) errors.push({ field: "description", code: "too_long", message: "Use 1,000 characters or fewer." });
  }
  const officers = [input.chairId, input.coChairId, input.secretaryId, input.treasurerId].filter((x): x is string => !!x);
  if (new Set(officers).size !== officers.length)
    errors.push({ field: "coChairId", code: "officer_duplicate", message: "The officers must be different people." });
  for (const [field, id] of [
    ["chairId", input.chairId],
    ["coChairId", input.coChairId],
    ["secretaryId", input.secretaryId],
    ["treasurerId", input.treasurerId],
  ] as const) {
    if (id && !isVerifiedAdult(id, campId)) errors.push({ field, code: "not_verified", message: "Officers must be verified adult residents." });
  }
  if ((input.goals ?? []).length > 10) errors.push({ field: "goals", code: "too_many", message: "Add up to 10 goals." });
  if ((input.goals ?? []).some((g) => g.trim().length < 3 || g.trim().length > 160))
    errors.push({ field: "goals", code: "invalid", message: "Write each goal in 3 to 160 characters." });
  if ((input.initialMemberIds ?? []).length > 100)
    errors.push({ field: "initialMemberIds", code: "too_many", message: "Add up to 100 members now. You can invite more later." });
  if (input.parentCommitteeId) {
    const parent = db().committees.find((x) => x.id === input.parentCommitteeId && x.campId === campId);
    const typeOk = input.type === "childrens" || input.type === "youth";
    if (!parent || parent.parentId || !typeOk || (parent.type !== "childrens" && parent.type !== "youth") || parent.id === selfId)
      errors.push({ field: "parentCommitteeId", code: "parent_not_allowed", message: "Choose a committee that isn't already a subcommittee." });
    else if (selfId && db().committees.some((x) => x.parentId === selfId))
      errors.push({ field: "parentCommitteeId", code: "has_subcommittees", message: "This committee has its own subcommittees, so it can't become a subcommittee." });
  }
  if (input.name !== undefined) {
    const lower = input.name.trim().toLowerCase();
    if (db().committees.some((x) => x.campId === campId && x.id !== selfId && x.name.toLowerCase() === lower))
      throw conflict("name_taken", "Another committee already uses this name. Choose a different one.");
  }
  if (errors.length) throw validation(errors);
  void me;
}

function unallocated(campId: string, exceptId?: string) {
  const used = db()
    .committees.filter((x) => x.campId === campId && x.id !== exceptId)
    .reduce((n, x) => n + (x.budget?.allocated ?? 0), 0);
  return (CAMP_BUDGET_POOL[campId] ?? 0) - used;
}

function checkBudget(campId: string, me: string, amount: Money | null | undefined, exceptId?: string) {
  if (amount === undefined || amount === null) return;
  const finance = featuresForPlan(campOf(campId).plan).includes("finance");
  if (!finance) throw problem(423, "plan_locked", "Not in your plan", "Budgets need the Plus plan.");
  const { roles } = campRoles(me, campId);
  if (!roles.includes("finance_officer") && !roles.includes("camp_admin")) throw forbidden("Only finance officers and camp admins can set budgets.");
  if (!Number.isInteger(amount.amountMinor) || amount.amountMinor < 0) throw validation([{ field: "budget", code: "invalid", message: "Enter an amount of 0 or more." }]);
  if (amount.amountMinor > unallocated(campId, exceptId))
    throw validation([
      {
        field: "budget",
        code: "budget_exceeds_unallocated",
        message: "This is more than the camp has left to allocate this year. Lower the amount or adjust allocations in Finance.",
      },
    ]);
}

function iconIn(icon: { kind: "icon"; key: string } | { kind: "logo"; uploadId: string } | { kind: "logo"; url: string }): CommitteeRec["icon"] {
  if (icon.kind === "icon") return { kind: "icon", key: icon.key };
  return { kind: "logo", url: "uploadId" in icon ? mockUploadUrl(icon.uploadId) : icon.url };
}

function setOfficer(c: CommitteeRec, role: CommitteeRole, personId: string | null | undefined, actor: string) {
  if (personId === undefined) return;
  const current = holder(c.id, role);
  if (current?.personId === personId) return;
  if (current) {
    current.role = "member";
    current.version += 1;
    logAudit(c.id, actor, "role_changed", { before: roleLabel[role], after: "Member" });
  }
  if (!personId) return;
  const existing = membersOf(c.id).find((m) => m.personId === personId);
  if (existing) {
    logAudit(c.id, actor, "role_changed", { before: roleLabel[existing.role], after: roleLabel[role] });
    existing.role = role;
    existing.version += 1;
  } else {
    addMember(c, personId, role);
    logAudit(c.id, actor, "joined", { after: roleLabel[role] });
  }
}

// ---------- the API ----------

export const committeesMock: CommitteesApi = {
  async committees(session, campId, q) {
    await delay();
    const { me } = ctx(session, campId);
    const statuses = q.status?.length ? q.status : ["active", "paused"];
    const needle = q.q?.trim().toLowerCase();
    let list = db()
      .committees.filter((c) => c.campId === campId && statuses.includes(c.status))
      .filter((c) => !q.type?.length || q.type.includes(c.type))
      .filter((c) => !q.visibility || c.visibility === q.visibility)
      .filter((c) => !q.parentless || !c.parentId)
      .filter((c) => !needle || c.name.toLowerCase().includes(needle) || c.description.toLowerCase().includes(needle))
      .map((c) => summary(me, c));
    if (q.membership === "mine") list = list.filter((c) => c.myMembership.status === "member");
    list.sort((a, b) => Number(b.myMembership.status === "member") - Number(a.myMembership.status === "member") || a.name.localeCompare(b.name));
    const limit = q.limit ?? 25;
    const start = Number(q.cursor ?? 0) || 0;
    const { roles, area } = campRoles(me, campId);
    return {
      items: list.slice(start, start + limit),
      nextCursor: start + limit < list.length ? String(start + limit) : null,
      total: list.length,
      canCreate: roles.includes("camp_admin") || inScopeTypes(area).length > 0,
    };
  },

  async committeeFormOptions(session, campId, committeeId) {
    await delay();
    const { me, camp } = ctx(session, campId);
    const { roles, area } = campRoles(me, campId);
    const isAdmin = roles.includes("camp_admin");
    const finance = featuresForPlan(camp.plan).includes("finance");
    return {
      allowedTypes: isAdmin ? [...committeeTypes] : inScopeTypes(area),
      canAllocateBudget: finance && (isAdmin || roles.includes("finance_officer")),
      financeEnabled: finance,
      currency: camp.currency,
      unallocated: money(campId, unallocated(campId, committeeId)),
      parents: db()
        .committees.filter((c) => c.campId === campId && c.status === "active" && !c.parentId && (c.type === "childrens" || c.type === "youth") && c.id !== committeeId)
        .map((c) => ({ id: c.id, name: c.name })),
      candidates: store()
        .people.filter((p) => isVerifiedAdult(p.id, campId))
        .map((p) => ref(p.id, campId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  },

  async committeeCandidates(session, campId, q) {
    await delay();
    ctx(session, campId);
    const exclude = new Set<string>();
    if (q.committeeId) {
      for (const m of membersOf(q.committeeId)) exclude.add(m.personId);
      for (const i of db().invitations.filter((x) => x.committeeId === q.committeeId)) exclude.add(i.personId);
    }
    const needle = q.q?.trim().toLowerCase();
    return store()
      .people.filter((p) => isVerifiedAdult(p.id, campId) && !exclude.has(p.id))
      .filter((p) => !needle || p.name.toLowerCase().includes(needle))
      .slice(0, q.limit ?? 20)
      .map((p) => ref(p.id, campId));
  },

  async createCommittee(session, campId, input) {
    await delay();
    const { me } = ctx(session, campId);
    const { roles, area } = campRoles(me, campId);
    const isAdmin = roles.includes("camp_admin");
    if (!isAdmin && !inScopeTypes(area).length) throw forbidden("Only camp admins and coordinators with committee rights can create committees.");
    if (!isAdmin && !inScopeTypes(area).includes(input.type))
      throw problem(403, "out_of_scope", "Outside your area", "You can create committees in your delegation area only.");
    validateCommittee(me, campId, input, null);
    checkBudget(campId, me, input.budget);
    const rec: CommitteeRec = {
      id: nextId("cmt"),
      campId,
      name: input.name.trim(),
      type: input.type,
      description: input.description.trim(),
      icon: iconIn(input.icon),
      visibility: input.visibility,
      status: "active",
      ...(input.parentCommitteeId ? { parentId: input.parentCommitteeId } : {}),
      goals: (input.goals ?? []).map((g) => g.trim()),
      ...(input.meetingSchedule ? { meetingSchedule: input.meetingSchedule } : {}),
      ...(input.budget ? { budget: { allocated: input.budget.amountMinor, committed: 0, actual: 0 } } : {}),
      createdAt: nowIso(),
      version: 1,
    };
    rec.conversationId = `conv_${rec.id}`;
    rec.documentsFolderId = `fld_${rec.id}`;
    db().committees.push(rec);
    setOfficer(rec, "chair", input.chairId, me);
    setOfficer(rec, "co_chair", input.coChairId, me);
    setOfficer(rec, "secretary", input.secretaryId, me);
    setOfficer(rec, "treasurer", input.treasurerId, me);
    for (const pid of input.initialMemberIds ?? []) {
      if (membersOf(rec.id).some((m) => m.personId === pid) || !isVerifiedAdult(pid, campId)) continue;
      db().invitations.push({ id: nextId("inv"), committeeId: rec.id, personId: pid, invitedBy: me, createdAt: nowIso() });
      logAudit(rec.id, me, "invited", { after: ref(pid, campId).name });
    }
    return full(me, rec);
  },

  async committee(session, campId, committeeId) {
    await delay();
    const { me } = ctx(session, campId);
    return full(me, findCommittee(campId, committeeId));
  },

  async updateCommittee(session, campId, committeeId, input, version) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const v = viewerFor(me, c);
    if (!v.canEdit) throw forbidden("Only the chair, co-chair or a camp admin can edit this committee.");
    if (c.version !== version) throw versionMismatch(full(me, c));
    const { area } = campRoles(me, campId);
    if (input.type && input.type !== c.type && !v.canUnarchive && !inScopeTypes(area).includes(input.type) && inScopeTypes(area).length)
      throw problem(403, "out_of_scope", "Outside your area", "You can use types in your delegation area only.");
    const currentChair = holder(c.id, "chair")?.personId;
    if (input.chairId && input.chairId !== currentChair && !v.canAssignChair)
      throw problem(403, "chair_assign_forbidden", "Not allowed", "Ask your camp admin to change the chair.");
    if (input.status && input.status !== c.status) {
      if (c.status === "archived" && !v.canUnarchive)
        throw problem(403, "unarchive_admin_only", "Not allowed", "Only a camp admin can reactivate an archived committee.");
      const reason = input.statusReason?.trim() ?? "";
      if (reason.length < 5 || reason.length > 300)
        throw validation([{ field: "statusReason", code: "required", message: "Tell members why the status is changing." }]);
    }
    validateCommittee(me, campId, { ...input, type: input.type ?? c.type, parentCommitteeId: input.parentCommitteeId ?? undefined }, c.id);
    if (input.budget !== undefined && input.budget !== null && input.budget.amountMinor !== (c.budget?.allocated ?? 0))
      checkBudget(campId, me, input.budget, c.id);
    if (input.name !== undefined) c.name = input.name.trim();
    if (input.type !== undefined) c.type = input.type;
    if (input.description !== undefined) c.description = input.description.trim();
    if (input.icon !== undefined) c.icon = iconIn(input.icon);
    if (input.visibility !== undefined) c.visibility = input.visibility;
    if (input.parentCommitteeId !== undefined) {
      if (input.parentCommitteeId) c.parentId = input.parentCommitteeId;
      else delete c.parentId;
    }
    if (input.goals !== undefined) c.goals = input.goals.map((g) => g.trim());
    if (input.meetingSchedule !== undefined) {
      if (input.meetingSchedule) c.meetingSchedule = input.meetingSchedule;
      else delete c.meetingSchedule;
    }
    if (input.budget && v.canAllocateBudget) c.budget = { ...(c.budget ?? { committed: 0, actual: 0 }), allocated: input.budget.amountMinor };
    setOfficer(c, "chair", input.chairId, me);
    setOfficer(c, "co_chair", input.coChairId, me);
    setOfficer(c, "secretary", input.secretaryId, me);
    setOfficer(c, "treasurer", input.treasurerId, me);
    if (input.status && input.status !== c.status) {
      logAudit(c.id, me, "status_changed", { before: c.status, after: input.status, reason: input.statusReason?.trim() });
      c.status = input.status;
    }
    c.version += 1;
    logActivity(c.id, me, "committee_updated", "updated the committee details", { kind: "committee", id: c.id });
    return full(me, c);
  },

  async committeeDashboard(session, campId, committeeId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const today = todayIn(campId);
    const projects = db().projects.filter((p) => p.committeeId === c.id);
    const open = projects.filter((p) => p.status !== "completed" && p.status !== "archived");
    const overdue = db().tasks.filter((t) => open.some((p) => p.id === t.projectId) && !t.done && t.dueDate && t.dueDate < today);
    const linked = linkedIds(c);
    const events = publishedEvents(campId).filter((e) => linked.includes(e.committeeId) && e.endsAt >= new Date().toISOString());
    events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const meeting = upcomingMeetings(campId, [c.id])[0];
    return {
      counts: { members: membersOf(c.id).length, openProjects: open.length, overdueTasks: overdue.length, upcomingEvents: events.length },
      ...(meeting
        ? {
            nextMeeting: {
              id: meeting.id,
              title: meeting.title,
              startsAt: meeting.startsAt,
              endsAt: meeting.endsAt,
              place: meeting.place ?? c.meetingSchedule?.place,
              agendaCount: meeting.agendaCount,
            },
          }
        : {}),
      upcomingEvents: events.slice(0, 3).map((e) => ({
        id: e.id,
        title: e.title,
        startsAt: e.startsAt,
        place: e.venue,
        hostedBy: e.committeeName,
      })),
    };
  },

  async committeeActivity(session, campId, committeeId, cursor) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const all = db()
      .activity.filter((x) => x.committeeId === c.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const start = Number(cursor ?? 0) || 0;
    const items = all.slice(start, start + 10).map(({ actorId, committeeId: _c, ...rest }) => {
      void _c;
      return { ...rest, actor: ref(actorId, campId) };
    });
    return { items, nextCursor: start + 10 < all.length ? String(start + 10) : null };
  },

  async joinCommittee(session, campId, committeeId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!isVerifiedAdult(me, campId)) throw problem(403, "not_verified", "Not verified", "Verify your household to join committees.");
    if (c.visibility === "private") throw problem(403, "private_committee", "Private committee", "Ask to join this committee instead.");
    if (membersOf(c.id).some((m) => m.personId === me)) throw conflict("already_member", "You're already a member.");
    if (c.status !== "active") throw conflict("committee_paused", "This committee isn't taking new members right now.");
    const rec = addMember(c, me, "member");
    logAudit(c.id, me, "joined", { after: "Member" });
    return memberOut(rec, campId);
  },

  async leaveCommittee(session, campId, committeeId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const mem = membersOf(c.id).find((m) => m.personId === me);
    if (!mem) throw conflict("not_member", "You're not a member of this committee.");
    if (mem.role === "chair") throw conflict("last_chair", "You're the chair. Assign a new chair before you leave.");
    db().members = db().members.filter((m) => m.id !== mem.id);
    logAudit(c.id, me, "left", { before: roleLabel[mem.role] });
  },

  async requestCommitteeMembership(session, campId, committeeId, message) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!isVerifiedAdult(me, campId)) throw problem(403, "not_verified", "Not verified", "Verify your household to join committees.");
    if ((message ?? "").length > 500) throw validation([{ field: "message", code: "too_long", message: "Keep your message under 500 characters." }]);
    if (membersOf(c.id).some((m) => m.personId === me)) throw conflict("already_member", "You're already a member.");
    if (db().requests.some((r) => r.committeeId === c.id && r.personId === me && r.status === "pending"))
      throw conflict("request_pending", "You already asked to join. The committee will reply soon.");
    if (c.status !== "active") throw conflict("committee_paused", "This committee isn't taking new members right now.");
    const rec: RequestRec = { id: nextId("req"), committeeId: c.id, personId: me, message: message?.trim() || undefined, createdAt: nowIso(), status: "pending" };
    db().requests.push(rec);
    logAudit(c.id, me, "requested");
    return { requestId: rec.id, status: "pending", createdAt: rec.createdAt };
  },

  async cancelCommitteeRequest(session, campId, committeeId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const r = db().requests.find((x) => x.committeeId === c.id && x.personId === me && x.status === "pending");
    if (!r) throw conflict("already_decided", "The committee already decided your request.");
    db().requests = db().requests.filter((x) => x.id !== r.id);
  },

  async committeeMembershipRequests(session, campId, committeeId, status) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!viewerFor(me, c).canManageMembers) throw forbidden();
    const items = db()
      .requests.filter((r) => r.committeeId === c.id && (status === "pending" ? r.status === "pending" : r.status !== "pending"))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => requestOut(r, campId));
    return { items, nextCursor: null, total: items.length };
  },

  async decideCommitteeRequest(session, campId, committeeId, requestId, input) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!viewerFor(me, c).canManageMembers) throw forbidden();
    const r = db().requests.find((x) => x.id === requestId && x.committeeId === c.id);
    if (!r) throw notFound();
    if (r.raceOnce && r.status === "pending") {
      const other = holder(c.id, "chair")?.personId ?? me;
      r.raceOnce = false;
      r.status = "approved";
      r.decidedBy = other === me ? "u_aiko" : other;
      r.decidedAt = nowIso();
      addMember(c, r.personId, "member");
      logAudit(c.id, r.decidedBy, "approved", { after: "Member" });
      throw conflict("already_decided", "Another manager already decided this request.");
    }
    if (r.status !== "pending") throw conflict("already_decided", "Another manager already decided this request.");
    if ((input.reason ?? "").length > 300) throw validation([{ field: "reason", code: "too_long", message: "Use 300 characters or fewer." }]);
    if (input.decision === "approve" && c.status !== "active") throw conflict("committee_paused", "This committee is paused.");
    r.status = input.decision === "approve" ? "approved" : "declined";
    r.decidedBy = me;
    r.decidedAt = nowIso();
    r.reason = input.reason?.trim() || undefined;
    logAudit(c.id, me, input.decision === "approve" ? "approved" : "declined", { after: ref(r.personId, campId).name, reason: r.reason });
    const member = input.decision === "approve" ? memberOut(addMember(c, r.personId, "member"), campId) : undefined;
    return { request: requestOut(r, campId), ...(member ? { member } : {}) };
  },

  async inviteCommitteeMembers(session, campId, committeeId, input) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!viewerFor(me, c).canManageMembers) throw forbidden();
    if (c.status !== "active") throw conflict("committee_paused", "This committee is paused. Reactivate it to invite members.");
    if (input.personIds.length < 1 || input.personIds.length > 50)
      throw validation([{ field: "personIds", code: "count", message: input.personIds.length ? "Invite up to 50 people at a time." : "Choose at least one person." }]);
    if ((input.message ?? "").length > 500) throw validation([{ field: "message", code: "too_long", message: "Keep your message under 500 characters." }]);
    const invited: Member[] = [];
    const skipped: { personId: string; name: string; reason: "already_member" | "already_invited" | "not_eligible" }[] = [];
    for (const pid of input.personIds) {
      const name = ref(pid, campId).name;
      if (membersOf(c.id).some((m) => m.personId === pid)) skipped.push({ personId: pid, name, reason: "already_member" });
      else if (db().invitations.some((i) => i.committeeId === c.id && i.personId === pid)) skipped.push({ personId: pid, name, reason: "already_invited" });
      else if (!isVerifiedAdult(pid, campId)) skipped.push({ personId: pid, name, reason: "not_eligible" });
      else {
        const inv: InvitationRec = { id: nextId("inv"), committeeId: c.id, personId: pid, invitedBy: me, createdAt: nowIso() };
        db().invitations.push(inv);
        logAudit(c.id, me, "invited", { after: name });
        invited.push({ membershipId: inv.id, person: ref(pid, campId), role: "invited", invitationId: inv.id, version: 1 });
      }
    }
    return { invited, skipped };
  },

  async cancelCommitteeInvitation(session, campId, committeeId, invitationId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!viewerFor(me, c).canManageMembers) throw forbidden();
    const inv = db().invitations.find((i) => i.id === invitationId && i.committeeId === c.id);
    if (!inv) throw conflict("already_decided", "This invitation was already answered.");
    db().invitations = db().invitations.filter((i) => i.id !== inv.id);
    logAudit(c.id, me, "invitation_cancelled", { before: ref(inv.personId, campId).name });
  },

  async respondCommitteeInvitation(session, campId, committeeId, invitationId, accept) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const inv = db().invitations.find((i) => i.id === invitationId && i.committeeId === c.id);
    if (!inv) throw conflict("already_decided", "This invitation was already answered.");
    if (inv.personId !== me) throw forbidden();
    db().invitations = db().invitations.filter((i) => i.id !== inv.id);
    if (accept) {
      addMember(c, me, "member");
      logAudit(c.id, me, "joined", { after: "Member" });
    } else logAudit(c.id, me, "invitation_declined");
    return { myMembership: myMembership(me, c) };
  },

  async committeeMembers(session, campId, committeeId, q) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const v = requireWorkspace(me, c);
    const order: Record<string, number> = { chair: 0, co_chair: 1, secretary: 2, treasurer: 3, member: 4, invited: 5 };
    let items: Member[] = membersOf(c.id).map((m) => memberOut(m, campId));
    if (v.canManageMembers)
      items = items.concat(
        db()
          .invitations.filter((i) => i.committeeId === c.id)
          .map((i) => ({ membershipId: i.id, person: ref(i.personId, campId), role: "invited" as const, invitationId: i.id, version: 1 })),
      );
    const needle = q.q?.trim().toLowerCase();
    if (needle) items = items.filter((m) => m.person.name.toLowerCase().includes(needle));
    if (q.role && q.role !== "all") items = items.filter((m) => m.role === q.role);
    items.sort((a, b) => order[a.role]! - order[b.role]! || a.person.name.localeCompare(b.person.name));
    return { items, nextCursor: null, total: items.length };
  },

  async assignCommitteeRole(session, campId, committeeId, membershipId, input, version) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const v = viewerFor(me, c);
    if (!v.canManageMembers) throw forbidden();
    if (input.role === "chair" && !v.canAssignChair) throw problem(403, "chair_assign_forbidden", "Not allowed", "Ask your camp admin to change the chair.");
    const target = membersOf(c.id).find((m) => m.id === membershipId);
    if (!target) throw notFound();
    if (target.version !== version) throw versionMismatch(memberOut(target, campId));
    if (target.role === input.role) return { member: memberOut(target, campId) };
    if (target.role === "chair") throw conflict("last_chair", "Assign a new chair first. A committee always has one chair.");
    let displaced: Member | undefined;
    if (input.role !== "member") {
      const held = holder(c.id, input.role);
      if (held && held.id !== target.id) {
        if (!input.replaceExisting && input.role !== "chair")
          throw conflict("role_taken", "Someone else just assigned this role. Check the updated list and try again.", { holder: ref(held.personId, campId).name });
        held.role = "member";
        held.version += 1;
        logAudit(c.id, me, "role_changed", { before: roleLabel[input.role], after: "Member" });
        displaced = memberOut(held, campId);
      }
    }
    logAudit(c.id, me, "role_changed", { before: roleLabel[target.role], after: roleLabel[input.role] });
    target.role = input.role;
    target.version += 1;
    return { member: memberOut(target, campId), ...(displaced ? { displaced } : {}) };
  },

  async removeCommitteeMember(session, campId, committeeId, membershipId, reason) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!viewerFor(me, c).canManageMembers) throw forbidden();
    const r = reason.trim();
    if (r.length < 5 || r.length > 300) throw validation([{ field: "reason", code: "invalid", message: "Give a reason. It's kept in the membership history." }]);
    const target = membersOf(c.id).find((m) => m.id === membershipId);
    if (!target) throw notFound();
    if (target.personId === me) throw forbidden("Use Leave committee to remove yourself.");
    if (target.role === "chair") throw conflict("last_chair", "Assign a new chair before removing this one.");
    db().members = db().members.filter((m) => m.id !== target.id);
    logAudit(c.id, me, "removed", { before: `${ref(target.personId, campId).name}, ${roleLabel[target.role]}`, reason: r });
  },

  async committeeAudit(session, campId, committeeId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    if (!viewerFor(me, c).canManageMembers) throw forbidden();
    const items: AuditEntry[] = db()
      .audit.filter((x) => x.committeeId === c.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map((x) => ({
        id: x.id,
        actor: ref(x.actorId, campId),
        action: x.action,
        ...(x.before ? { before: x.before } : {}),
        ...(x.after ? { after: x.after } : {}),
        ...(x.reason ? { reason: x.reason } : {}),
        occurredAt: x.occurredAt,
      }));
    return { items, nextCursor: null };
  },

  async committeeProjects(session, campId, committeeId, q) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const today = todayIn(campId);
    const week = addDaysToLocalDate(today, 7);
    const needle = q.q?.trim().toLowerCase();
    const items = db()
      .projects.filter((p) => p.committeeId === c.id)
      .filter((p) => q.archived || p.status !== "archived")
      .filter((p) => !needle || p.title.toLowerCase().includes(needle))
      .filter((p) => !q.priority || p.priority === q.priority)
      .filter((p) => !q.ownerId || p.ownerIds.includes(q.ownerId))
      .filter((p) => {
        if (q.deadline === "none") return !p.deadline;
        if (q.deadline === "overdue") return !!p.deadline && p.deadline < today && p.status !== "completed" && p.status !== "archived";
        if (q.deadline === "week") return !!p.deadline && p.deadline >= today && p.deadline <= week;
        return true;
      })
      .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"))
      .map((p) => projectOut(me, c, p));
    return { items, nextCursor: null, total: items.length };
  },

  async createCommitteeProject(session, campId, committeeId, input) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const v = requireWorkspace(me, c);
    if (!v.isMember && !v.canManage) throw forbidden();
    if (c.status !== "active") throw conflict("committee_paused", "This committee is paused. Reactivate it to start projects.");
    validateProjectInput(input, c, true);
    const deps = (input.dependsOnIds ?? []).filter((id) => db().projects.some((p) => p.id === id && p.committeeId === c.id));
    const rec: ProjectRec = {
      id: nextId("prj"),
      committeeId: c.id,
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      status: "not_started",
      priority: input.priority,
      ownerIds: input.ownerIds,
      deadline: input.deadline || undefined,
      dependsOnIds: deps,
      createdBy: me,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      version: 1,
    };
    db().projects.push(rec);
    db().projectAudit.push({ id: nextId("pa"), projectId: rec.id, actorId: me, action: "created", occurredAt: nowIso() });
    logActivity(c.id, me, "project_created", `started the project "${rec.title}"`, { kind: "project", id: rec.id });
    return projectOut(me, c, rec);
  },

  async committeeProject(session, campId, committeeId, projectId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const p = findProject(c, projectId);
    const detail: ProjectDetail = {
      ...projectOut(me, c, p),
      tasks: db()
        .tasks.filter((t) => t.projectId === p.id)
        .map((t) => taskOut(me, c, p, t)),
      createdBy: ref(p.createdBy, campId),
      createdAt: p.createdAt,
    };
    return detail;
  },

  async updateCommitteeProject(session, campId, committeeId, projectId, input, version) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const p = findProject(c, projectId);
    requireProjectEdit(me, c, p);
    if (p.version !== version) throw versionMismatch(projectOut(me, c, p));
    validateProjectInput(input, c, false);
    if (input.dependsOnIds && wouldCycle(p.id, input.dependsOnIds))
      throw validation([{ field: "dependsOnIds", code: "dependency_cycle", message: "This would make projects depend on each other in a loop. Remove one dependency." }]);
    if (input.status) {
      if (p.status === "archived") throw conflict("project_archived", "Restore the project first.");
      const before = statusWord[p.status];
      p.status = input.status;
      logProject(p, me, input.status === "in_progress" && before === "Completed" ? "reopened" : "moved", before, statusWord[input.status]);
    }
    if (input.title !== undefined) p.title = input.title.trim();
    if (input.description !== undefined) p.description = input.description.trim() || undefined;
    if (input.priority !== undefined) p.priority = input.priority;
    if (input.ownerIds !== undefined) p.ownerIds = input.ownerIds;
    if (input.deadline !== undefined) p.deadline = input.deadline || undefined;
    if (input.dependsOnIds !== undefined) p.dependsOnIds = input.dependsOnIds;
    if (!input.status) logProject(p, me, "edited");
    return projectOut(me, c, p);
  },

  async transitionCommitteeProject(session, campId, committeeId, projectId, action, version) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    const p = findProject(c, projectId);
    requireProjectEdit(me, c, p);
    if (p.version !== version) throw versionMismatch(projectOut(me, c, p));
    if (action === "complete") {
      if (p.status === "completed") throw conflict("already_completed", "This project is already complete.");
      const openDeps = p.dependsOnIds
        .map((id) => db().projects.find((x) => x.id === id))
        .filter((d): d is ProjectRec => !!d && d.status !== "completed" && d.status !== "archived");
      if (openDeps.length) throw conflict("dependencies_incomplete", `Finish '${openDeps[0]!.title}' first. This project depends on it.`);
      const openTasks = db().tasks.filter((t) => t.projectId === p.id && !t.done).length;
      if (openTasks)
        throw conflict("tasks_open", `${openTasks} ${openTasks === 1 ? "task is" : "tasks are"} still open. Complete or delete them, then mark the project complete.`);
      const before = statusWord[p.status];
      p.status = "completed";
      logProject(p, me, "completed", before, "Completed");
      logActivity(c.id, me, "project_completed", `completed "${p.title}"`, { kind: "project", id: p.id });
    } else if (action === "archive") {
      if (p.status !== "completed" && p.status !== "not_started") throw conflict("project_in_progress", "Only completed or not started projects can be archived.");
      p.archivedFrom = p.status;
      p.status = "archived";
      logProject(p, me, "archived");
    } else {
      if (c.status === "archived") throw conflict("committee_archived", "This committee is archived, so its projects are read-only.");
      if (p.status !== "archived") throw conflict("not_archived", "This project isn't archived.");
      p.status = p.archivedFrom ?? "not_started";
      logProject(p, me, "restored");
    }
    return projectOut(me, c, p);
  },

  async committeeProjectActivity(session, campId, committeeId, projectId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const p = findProject(c, projectId);
    const items: AuditEntry[] = db()
      .projectAudit.filter((x) => x.projectId === p.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map((x) => ({
        id: x.id,
        actor: ref(x.actorId, campId),
        action: x.action,
        ...(x.before ? { before: x.before } : {}),
        ...(x.after ? { after: x.after } : {}),
        occurredAt: x.occurredAt,
      }));
    return { items, nextCursor: null };
  },

  async createCommitteeTask(session, campId, committeeId, projectId, input) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const p = findProject(c, projectId);
    if (p.status === "completed" || p.status === "archived") throw conflict("project_closed", "This project is closed. Reopen it to add tasks.");
    validateTask(input, c, p, true);
    const t: TaskRec = {
      id: nextId("tsk"),
      projectId: p.id,
      title: input.title.trim(),
      assigneeId: input.assigneeId || undefined,
      dueDate: input.dueDate || undefined,
      done: false,
      createdBy: me,
      version: 1,
    };
    db().tasks.push(t);
    logProject(p, me, "task_added", undefined, t.title);
    return taskOut(me, c, p, t);
  },

  async updateCommitteeTask(session, campId, committeeId, projectId, taskId, input, version) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const p = findProject(c, projectId);
    const t = db().tasks.find((x) => x.id === taskId && x.projectId === p.id);
    if (!t) throw conflict("task_deleted", "This task was deleted.");
    if (!taskOut(me, c, p, t).canEdit) throw forbidden("Only the task's creator, a project owner or a manager can edit this task.");
    if (t.version !== version) throw versionMismatch(taskOut(me, c, p, t));
    validateTask(input, c, p, false);
    if (input.title !== undefined) t.title = input.title.trim();
    if (input.assigneeId !== undefined) t.assigneeId = input.assigneeId || undefined;
    if (input.dueDate !== undefined) t.dueDate = input.dueDate || undefined;
    t.version += 1;
    return taskOut(me, c, p, t);
  },

  async deleteCommitteeTask(session, campId, committeeId, projectId, taskId) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const p = findProject(c, projectId);
    const t = db().tasks.find((x) => x.id === taskId && x.projectId === p.id);
    if (!t) return;
    if (!taskOut(me, c, p, t).canEdit) throw forbidden();
    if (p.status === "completed" || p.status === "archived") throw conflict("project_closed", "This project is closed.");
    db().tasks = db().tasks.filter((x) => x.id !== t.id);
    logProject(p, me, "task_deleted", t.title);
  },

  async setCommitteeTaskDone(session, campId, committeeId, projectId, taskId, input) {
    await delay();
    const { me } = ctx(session, campId);
    const c = findCommittee(campId, committeeId);
    requireWorkspace(me, c);
    const p = findProject(c, projectId);
    const t = db().tasks.find((x) => x.id === taskId && x.projectId === p.id);
    if (!t) throw conflict("task_deleted", "This task was deleted.");
    if (!taskOut(me, c, p, t).canTick) throw forbidden("Only the assignee or a project owner can tick this task.");
    if (p.status === "completed" || p.status === "archived") throw conflict("project_closed", "This project is closed.");
    if (t.done !== input.done) {
      t.done = input.done;
      t.doneAt = input.done ? nowIso() : undefined;
      t.doneBy = input.done ? me : undefined;
      t.version += 1;
      if (input.done) logProject(p, me, "task_completed", undefined, t.title);
      else p.updatedAt = nowIso();
    }
    return taskOut(me, c, p, t);
  },
};

function requestOut(r: RequestRec, campId: string): MembershipRequest {
  return {
    id: r.id,
    person: ref(r.personId, campId),
    ...(r.message ? { message: r.message } : {}),
    createdAt: r.createdAt,
    status: r.status,
    ...(r.decidedBy ? { decidedBy: ref(r.decidedBy, campId) } : {}),
    ...(r.decidedAt ? { decidedAt: r.decidedAt } : {}),
    ...(r.reason ? { reason: r.reason } : {}),
  };
}
