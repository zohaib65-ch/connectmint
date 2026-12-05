import "server-only";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { can } from "@/lib/permissions/access";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import { committeeMembershipOf } from "../committees/mock";
import { seedCommittees } from "@/demo-data/committees";
import type { MeetingsApi } from "./contract";
import * as seed from "@/demo-data/meetings";
import type {
  ActionItem,
  Addendum,
  AgendaItem,
  AttendanceEntry,
  CommitteeReport,
  DocFile,
  DocFolder,
  Meeting,
  MeetingDetail,
  MeetingInput,
  MeetingsViewer,
  Minutes,
  Opportunity,
  OpportunityInput,
  PersonRef,
} from "./types";

// ---------- state ----------

type MeetingRec = {
  id: string;
  committeeId: string;
  campId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  place?: string;
  onlineUrl?: string;
  cancelled?: { reason: string; at: string };
  agenda: { id: string; title: string; presenterId?: string; minutes?: number; notes?: string }[];
  agendaVersion: number;
  attendance: Record<string, "present" | "apologies" | "absent">;
  attendanceVersion: number;
  minutes: { status: "none" | "draft" | "approved"; body?: string; version: number; savedAt?: string; approvedById?: string; approvedAt?: string; addenda: { id: string; body: string; authorId: string; createdAt: string }[] };
  concurrentApprovalBy?: string;
  actionItems: { id: string; title: string; assigneeId: string; dueDate?: string; done: boolean; version: number }[];
  version: number;
};

type OppRec = {
  id: string;
  committeeId: string;
  campId: string;
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  place: string;
  needed: number;
  signUpIds: string[];
  cancelled?: string;
  attendance?: { personId: string; attended: boolean; hoursQuarter: number }[];
  fillOnNextSignUp?: string;
  version: number;
};

type DocRec = { id: string; folderId: string; name: string; contentType: string; size: number; versions: number; updatedAt: string; updatedById: string; url: string };
type FolderRec = { id: string; committeeId: string; name: string; parentId: string | null; updatedAt: string };

const tzOf = (campId: string) => store().camps.find((c) => c.id === campId)?.timeZone ?? "UTC";
const campOfCommittee = (committeeId: string) => seedCommittees.find((c) => c.id === committeeId)?.campId ?? "camp_alder";
const todayIn = (tz: string) => localDateInZone(new Date(), tz);
const dayAt = (campId: string, day: number, time = "12:00") => {
  const tz = tzOf(campId);
  return zonedToUtc(addDaysToLocalDate(todayIn(tz), day), time, tz);
};
const dayDate = (campId: string, day: number) => addDaysToLocalDate(todayIn(tzOf(campId)), day);
const textUrl = (text: string) => `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;

function build() {
  let n = 0;
  const meetings: MeetingRec[] = seed.meetings.map((m) => {
    const campId = campOfCommittee(m.committeeId);
    return {
      id: m.id,
      committeeId: m.committeeId,
      campId,
      title: m.title,
      startsAt: dayAt(campId, m.day, m.start),
      endsAt: dayAt(campId, m.day, m.end),
      place: m.place,
      onlineUrl: m.onlineUrl,
      cancelled: m.cancelled ? { reason: m.cancelled.reason, at: dayAt(campId, m.cancelled.day, "10:00") } : undefined,
      agenda: m.agenda.map((a) => ({ ...a })),
      agendaVersion: 1,
      attendance: { ...m.attendance },
      attendanceVersion: 1,
      minutes: m.minutes
        ? {
            status: m.minutes.status,
            body: m.minutes.body,
            version: 2,
            savedAt: dayAt(campId, m.day + 1, "20:41"),
            approvedById: m.minutes.approvedById,
            approvedAt: m.minutes.approvedDay !== undefined ? dayAt(campId, m.minutes.approvedDay, "09:00") : undefined,
            addenda: (m.minutes.addenda ?? []).map((a) => ({ id: a.id, body: a.body, authorId: a.authorId, createdAt: dayAt(campId, a.day, "09:00") })),
          }
        : { status: "none", version: 1, addenda: [] },
      concurrentApprovalBy: m.concurrentApprovalBy,
      actionItems: m.actionItems.map((a) => ({
        id: a.id,
        title: a.title,
        assigneeId: a.assigneeId,
        dueDate: a.dueDay !== undefined ? dayDate(campId, a.dueDay) : undefined,
        done: a.done,
        version: 1,
      })),
      version: 1,
    };
  });
  const opportunities: OppRec[] = seed.opportunities.map((o) => {
    const campId = campOfCommittee(o.committeeId);
    return {
      id: o.id,
      committeeId: o.committeeId,
      campId,
      title: o.title,
      description: o.description,
      date: dayDate(campId, o.day),
      startTime: o.start,
      endTime: o.end,
      place: o.place,
      needed: o.needed,
      signUpIds: [...o.signUpIds],
      cancelled: o.cancelled,
      attendance: o.attendance?.map((a) => ({ ...a })),
      fillOnNextSignUp: o.fillOnNextSignUp,
      version: 1,
    };
  });
  const folders: FolderRec[] = seed.folders.map((f) => ({ ...f, updatedAt: dayAt(campOfCommittee(f.committeeId), f.day, "10:00") }));
  const documents: DocRec[] = seed.documents.map((d) => {
    const folder = seed.folders.find((f) => f.id === d.folderId)!;
    return {
      ...d,
      updatedAt: dayAt(campOfCommittee(folder.committeeId), d.day, "11:00"),
      url: textUrl(`${d.name}\nVersion ${d.versions}\n\nDemo file from the ConnectMint mock data.`),
    };
  });
  return { meetings, opportunities, folders, documents, idempotency: new Map<string, unknown>(), nextId: () => `${Date.now().toString(36)}${(n++).toString(36)}` };
}

const db = defineDomainStore("meetings", build);

// ---------- cross-domain reads (committee dashboard, Home today strip) ----------

export type MeetingRef = { id: string; committeeId: string; title: string; startsAt: string; endsAt: string; place?: string; agendaCount: number };

const refOf = (m: MeetingRec): MeetingRef => ({
  id: m.id,
  committeeId: m.committeeId,
  title: m.title,
  startsAt: m.startsAt,
  endsAt: m.endsAt,
  place: m.place,
  agendaCount: m.agenda.length,
});

/** Meetings that haven't ended and aren't cancelled, soonest first. */
export function upcomingMeetings(campId: string, committeeIds?: readonly string[]): MeetingRef[] {
  const nowIso = new Date().toISOString();
  return db()
    .meetings.filter((m) => m.campId === campId && !m.cancelled && m.endsAt >= nowIso && (!committeeIds || committeeIds.includes(m.committeeId)))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map(refOf);
}

// ---------- people and roles ----------

function personRef(id: string): PersonRef {
  const p = store().people.find((x) => x.id === id);
  return { id, name: p?.name ?? "Former member", avatarUrl: null };
}

/** The caller's role in a committee, from the Committees module (committeeMembershipOf) plus camp-wide grants. */
function viewerFor(session: Session, campId: string, committeeId: string) {
  const { person, camp, access } = accessIn(session, campId);
  const ms = committeeMembershipOf(campId, committeeId, person.id);
  if (!ms || ms.committeeId !== committeeId) throw notFound();
  const isAdmin = access.roles.some((r) => r.role === "camp_admin");
  const officer = ms.role === "chair" || ms.role === "co_chair";
  const viewer: MeetingsViewer = {
    isMember: ms.isMember,
    role: officer ? "chair" : ms.isMember ? "member" : ms.canManage ? (isAdmin ? "admin" : "coordinator") : "none",
    canManage: ms.canManage,
    canDraftMinutes: ms.canDraftMinutes,
    canApproveMinutes: ms.canApproveMinutes,
    canManageDocuments: ms.canManage,
    // reports.view: committee officers, camp admins, and coordinators in scope holding reports.view camp-wide.
    canViewReports: officer || isAdmin || (ms.canManage && can(access, "reports.view")),
    committeeName: ms.name,
    committeeStatus: ms.status,
    personId: person.id,
  };
  const entry = { memberIds: ms.memberIds, status: ms.status, schedule: seed.schedules[committeeId] };
  return { person, camp, access, entry, viewer };
}

/** Members, chairs, and coordinators or admins in scope may open meetings, volunteers and documents. */
function inScope(session: Session, campId: string, committeeId: string) {
  const v = viewerFor(session, campId, committeeId);
  if (!v.viewer.isMember && !v.viewer.canManage) throw forbidden("This page is for committee members.");
  return v;
}

function needManage(v: ReturnType<typeof viewerFor>) {
  if (!v.viewer.canManage) throw forbidden();
}

function notPaused(v: ReturnType<typeof viewerFor>) {
  if (v.entry.status !== "active") throw conflict("committee_paused", "This committee is paused. Reactivate it to make changes.");
}

const stale = (current: unknown) =>
  problem(412, "version_mismatch", "Changed by someone else", "Someone else changed this. Review the latest version, then try again.", { current });

function idem<T>(key: string, run: () => T): T {
  const cache = db().idempotency;
  if (cache.has(key)) return cache.get(key) as T;
  const out = run();
  cache.set(key, out);
  return out;
}

// ---------- meetings ----------

const now = () => Date.now();
const isPast = (m: MeetingRec) => new Date(m.endsAt).getTime() < now();
const status = (m: MeetingRec): Meeting["status"] => (m.cancelled ? "cancelled" : isPast(m) ? "completed" : "scheduled");

function toMeeting(m: MeetingRec, memberCount: number): Meeting {
  const entries = Object.values(m.attendance);
  const recorded = entries.length > 0;
  return {
    id: m.id,
    title: m.title,
    startsAt: m.startsAt,
    endsAt: m.endsAt,
    place: m.place,
    onlineUrl: m.onlineUrl,
    status: status(m),
    cancelReason: m.cancelled?.reason,
    cancelledAt: m.cancelled?.at,
    agendaCount: m.agenda.length,
    attendance: recorded
      ? {
          present: entries.filter((s) => s === "present").length,
          apologies: entries.filter((s) => s === "apologies").length,
          absent: entries.filter((s) => s === "absent").length,
          members: memberCount,
        }
      : undefined,
    minutesStatus: m.minutes.status,
    openActionItems: m.actionItems.filter((a) => !a.done).length,
    version: m.version,
  };
}

function findMeeting(committeeId: string, meetingId: string) {
  const m = db().meetings.find((x) => x.id === meetingId && x.committeeId === committeeId);
  if (!m) throw notFound();
  return m;
}

function toMinutes(m: MeetingRec): Minutes {
  return {
    status: m.minutes.status,
    body: m.minutes.body,
    version: m.minutes.version,
    savedAt: m.minutes.savedAt,
    approvedBy: m.minutes.approvedById ? personRef(m.minutes.approvedById) : undefined,
    approvedAt: m.minutes.approvedAt,
    addenda: m.minutes.addenda.map((a) => ({ id: a.id, body: a.body, author: personRef(a.authorId), createdAt: a.createdAt })),
  };
}

const toActionItem = (meetingId: string, a: MeetingRec["actionItems"][number]): ActionItem => ({
  id: a.id,
  meetingId,
  title: a.title,
  assignee: personRef(a.assigneeId),
  dueDate: a.dueDate,
  done: a.done,
  version: a.version,
});

function nextScheduled(campId: string, schedule: seed.SeedSchedule): string {
  const tz = tzOf(campId);
  const today = todayIn(tz);
  for (let i = 0; i < 62; i++) {
    const date = addDaysToLocalDate(today, i);
    const day = Number(date.slice(8, 10));
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const match =
      schedule.dayOfMonth !== undefined ? day === schedule.dayOfMonth : weekday === schedule.weekday && (!schedule.firstWeekOnly || day <= 7);
    if (!match) continue;
    if (i === 0 && new Date(zonedToUtc(date, schedule.startTime, tz)).getTime() <= now()) continue;
    return date;
  }
  return addDaysToLocalDate(today, 7);
}

const HTTPS = /^https:\/\/[^\s/$.?#].[^\s]*$/i;

function validateMeeting(campId: string, input: Partial<MeetingInput>, full: boolean) {
  const errors: { field: string; code: string; message: string }[] = [];
  const tz = tzOf(campId);
  const t = input.title?.trim();
  if ((full || input.title !== undefined) && (!t || t.length < 3 || t.length > 120))
    errors.push({ field: "title", code: "invalid", message: "Enter a meeting title of 3 to 120 characters." });
  if (full || input.date !== undefined) {
    if (!input.date || input.date < todayIn(tz)) errors.push({ field: "date", code: "in_past", message: "Choose today or a later date." });
  }
  if ((full || input.startTime !== undefined) && input.date && input.startTime) {
    if (new Date(zonedToUtc(input.date, input.startTime, tz)).getTime() <= now() && input.date === todayIn(tz))
      errors.push({ field: "startTime", code: "in_past", message: "Choose a start time later than now." });
  }
  if (input.startTime && input.endTime && input.endTime <= input.startTime)
    errors.push({ field: "endTime", code: "end_before_start", message: "End the meeting after it starts." });
  if (full && !input.place?.trim() && !input.onlineUrl?.trim())
    errors.push({ field: "place", code: "place_required", message: "Add a place or an online link." });
  if (input.place && input.place.length > 120) errors.push({ field: "place", code: "too_long", message: "Add a place or an online link." });
  if (input.onlineUrl && !HTTPS.test(input.onlineUrl)) errors.push({ field: "onlineUrl", code: "invalid", message: "Enter a link that starts with https://." });
  if (input.agenda && (input.agenda.length > 20 || input.agenda.some((a) => a.title.trim().length < 2 || a.title.trim().length > 160)))
    errors.push({ field: "agenda", code: "invalid", message: "Write each item in 2 to 160 characters." });
  if (input.note && input.note.length > 500) errors.push({ field: "note", code: "too_long", message: "Keep the note under 500 characters." });
  if (errors.length) throw validation(errors);
}

function detail(v: ReturnType<typeof viewerFor>, m: MeetingRec): MeetingDetail {
  const tz = tzOf(m.campId);
  const members = v.entry.memberIds;
  const base = toMeeting(m, members.length);
  return {
    ...base,
    attendanceSummary: base.attendance,
    agenda: m.agenda.map<AgendaItem>((a) => ({ id: a.id, title: a.title, presenter: a.presenterId ? personRef(a.presenterId) : undefined, minutes: a.minutes, notes: a.notes })),
    agendaVersion: m.agendaVersion,
    attendance: members.map<AttendanceEntry>((id) => ({ membershipId: `${m.committeeId}:${id}`, person: personRef(id), status: m.attendance[id] ?? "unrecorded" })),
    attendanceVersion: m.attendanceVersion,
    attendanceOpen: todayIn(tz) >= localDateInZone(m.startsAt, tz),
    started: new Date(m.startsAt).getTime() <= now(),
    minutes: toMinutes(m),
    actionItems: m.actionItems.map((a) => toActionItem(m.id, a)),
    members: members.map(personRef),
    viewer: v.viewer,
  };
}

// ---------- volunteers ----------

const oppStart = (o: OppRec) => new Date(zonedToUtc(o.date, o.startTime, tzOf(o.campId))).getTime();
const oppEnd = (o: OppRec) => new Date(zonedToUtc(o.date, o.endTime, tzOf(o.campId))).getTime();
const oppStatus = (o: OppRec): Opportunity["status"] =>
  o.cancelled ? "cancelled" : oppEnd(o) < now() ? "past" : o.signUpIds.length >= o.needed ? "full" : "open";

function toOpp(o: OppRec, personId: string): Opportunity {
  return {
    id: o.id,
    title: o.title,
    description: o.description,
    date: o.date,
    startTime: o.startTime,
    endTime: o.endTime,
    place: o.place,
    needed: o.needed,
    filled: o.signUpIds.length,
    signUps: o.signUpIds.map(personRef),
    mySignUp: o.signUpIds.includes(personId),
    status: oppStatus(o),
    cancelReason: o.cancelled,
    hoursRecorded: !!o.attendance,
    attendance: o.attendance,
    version: o.version,
  };
}

function findOpp(committeeId: string, id: string) {
  const o = db().opportunities.find((x) => x.id === id && x.committeeId === committeeId);
  if (!o) throw notFound();
  return o;
}

function validateOpp(campId: string, input: Partial<OpportunityInput>, full: boolean) {
  const errors: { field: string; code: string; message: string }[] = [];
  const has = (k: keyof OpportunityInput) => full || input[k] !== undefined;
  const t = input.title?.trim() ?? "";
  if (has("title") && (t.length < 3 || t.length > 120)) errors.push({ field: "title", code: "invalid", message: "Enter a title of 3 to 120 characters." });
  if (input.description && input.description.length > 1000) errors.push({ field: "description", code: "too_long", message: "Use 1,000 characters or fewer." });
  if (has("date") && (!input.date || input.date < todayIn(tzOf(campId)))) errors.push({ field: "date", code: "in_past", message: "Choose today or a later date." });
  if (has("startTime") && !input.startTime) errors.push({ field: "startTime", code: "required", message: "Choose a start time." });
  if (input.startTime && input.endTime && input.endTime <= input.startTime) errors.push({ field: "endTime", code: "end_before_start", message: "End after the start time." });
  if (has("place") && (!input.place?.trim() || input.place.length > 120)) errors.push({ field: "place", code: "required", message: "Add where volunteers should go." });
  if (has("needed") && (!Number.isInteger(input.needed) || input.needed! < 1 || input.needed! > 200))
    errors.push({ field: "needed", code: "invalid", message: "Enter a number from 1 to 200." });
  if (errors.length) throw validation(errors);
}

const fiscalYearsFrom = (campId: string) => {
  const y = Number(todayIn(tzOf(campId)).slice(0, 4));
  return [0, 1, 2, 3, 4].map((i) => String(y - i));
};

// ---------- documents ----------

const minutesFolderId = (committeeId: string) => `${committeeId}__minutes`;

function folderTree(committeeId: string) {
  return db().folders.filter((f) => f.committeeId === committeeId);
}

function approvedMinutesFiles(committeeId: string): DocFile[] {
  return db()
    .meetings.filter((m) => m.committeeId === committeeId && m.minutes.status === "approved")
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    .map((m) => ({
      id: `min_${m.id}`,
      folderId: minutesFolderId(committeeId),
      name: `${m.title}, ${localDateInZone(m.startsAt, tzOf(m.campId))}`,
      contentType: "text/plain",
      size: (m.minutes.body ?? "").length,
      currentVersion: 1 + m.minutes.addenda.length,
      updatedAt: m.minutes.addenda.at(-1)?.createdAt ?? m.minutes.approvedAt ?? m.endsAt,
      updatedBy: personRef(m.minutes.approvedById ?? ""),
      url: "",
      meetingId: m.id,
    }));
}

const toFile = (d: DocRec): DocFile => ({
  id: d.id,
  folderId: d.folderId,
  name: d.name,
  contentType: d.contentType,
  size: d.size,
  currentVersion: d.versions,
  updatedAt: d.updatedAt,
  updatedBy: { id: d.updatedById, name: personRef(d.updatedById).name },
  url: d.url,
});

function countIn(folderId: string): number {
  const s = db();
  return s.documents.filter((d) => d.folderId === folderId).length + s.folders.filter((f) => f.parentId === folderId).length;
}

const toFolder = (f: FolderRec): DocFolder => ({ id: f.id, name: f.name, parentId: f.parentId, documentCount: countIn(f.id), updatedAt: f.updatedAt });

function docsAccess(session: Session, campId: string, committeeId: string) {
  const v = viewerFor(session, campId, committeeId);
  if (!v.viewer.isMember && !v.viewer.canManage) throw forbidden("Committee documents are for members.");
  return v;
}

function writableFolder(committeeId: string, folderId: string) {
  const f = folderTree(committeeId).find((x) => x.id === folderId);
  if (!f) throw problem(403, "out_of_scope", "Not allowed", "You don't have access to this folder.");
  return f;
}

// ---------- the adapter ----------

export const meetingsMock: MeetingsApi = {
  async committeeMeetings(session, campId, committeeId, q) {
    await delay();
    const v = inScope(session, campId, committeeId);
    const all = db().meetings.filter((m) => m.committeeId === committeeId);
    const list =
      q.range === "upcoming"
        ? all.filter((m) => !isPast(m)).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        : all.filter((m) => isPast(m) && !m.cancelled).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    const offset = Number(q.cursor) || 0;
    const limit = q.limit ?? 10;
    const page = list.slice(offset, offset + limit);
    const sch = v.entry.schedule;
    return {
      items: page.map((m) => toMeeting(m, v.entry.memberIds.length)),
      nextCursor: offset + limit < list.length ? String(offset + limit) : null,
      total: list.length,
      schedule: sch
        ? { summary: sch.summary, nextDate: nextScheduled(campId, sch), startTime: sch.startTime, endTime: sch.endTime, place: sch.place, title: sch.title }
        : null,
      viewer: v.viewer,
    };
  },

  async scheduleCommitteeMeeting(session, campId, committeeId, input) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    notPaused(v);
    validateMeeting(campId, input, true);
    const tz = tzOf(campId);
    const s = db();
    const rec: MeetingRec = {
      id: `mtg_${s.nextId()}`,
      committeeId,
      campId,
      title: input.title.trim(),
      startsAt: zonedToUtc(input.date, input.startTime, tz),
      endsAt: zonedToUtc(input.date, input.endTime, tz),
      place: input.place?.trim() || undefined,
      onlineUrl: input.onlineUrl?.trim() || undefined,
      agenda: (input.agenda ?? []).map((a, i) => ({ id: `ag_${s.nextId()}${i}`, title: a.title.trim() })),
      agendaVersion: 1,
      attendance: {},
      attendanceVersion: 1,
      minutes: { status: "none", version: 1, addenda: [] },
      actionItems: [],
      version: 1,
    };
    s.meetings.push(rec);
    return toMeeting(rec, v.entry.memberIds.length);
  },

  async rescheduleCommitteeMeeting(session, campId, committeeId, meetingId, input, version) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const m = findMeeting(committeeId, meetingId);
    if (m.cancelled) throw conflict("meeting_cancelled", "This meeting was cancelled.");
    if (isPast(m)) throw conflict("meeting_completed", "This meeting has already happened.");
    if (m.version !== version) throw stale(toMeeting(m, v.entry.memberIds.length));
    const tz = tzOf(campId);
    const date = input.date ?? localDateInZone(m.startsAt, tz);
    validateMeeting(campId, { ...input, date }, false);
    if (input.title !== undefined) m.title = input.title.trim();
    if (input.place !== undefined) m.place = input.place.trim() || undefined;
    if (input.onlineUrl !== undefined) m.onlineUrl = input.onlineUrl.trim() || undefined;
    if (!m.place && !m.onlineUrl) throw validation([{ field: "place", code: "place_required", message: "Add a place or an online link." }]);
    const startTime = input.startTime ?? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(m.startsAt));
    const endTime = input.endTime ?? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(m.endsAt));
    m.startsAt = zonedToUtc(date, startTime, tz);
    m.endsAt = zonedToUtc(date, endTime, tz);
    m.version++;
    return toMeeting(m, v.entry.memberIds.length);
  },

  async cancelCommitteeMeeting(session, campId, committeeId, meetingId, reason) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const m = findMeeting(committeeId, meetingId);
    if (m.cancelled) throw conflict("meeting_cancelled", "This meeting was already cancelled.");
    if (isPast(m)) throw conflict("meeting_completed", "This meeting has already happened.");
    const r = reason.trim();
    if (r.length < 3 || r.length > 300) throw validation([{ field: "reason", code: "invalid", message: "Give a reason of 3 to 300 characters." }]);
    m.cancelled = { reason: r, at: new Date().toISOString() };
    m.version++;
    return toMeeting(m, v.entry.memberIds.length);
  },

  async committeeMeeting(session, campId, committeeId, meetingId) {
    await delay();
    const v = inScope(session, campId, committeeId);
    return detail(v, findMeeting(committeeId, meetingId));
  },

  async saveMeetingAgenda(session, campId, committeeId, meetingId, items, version) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const m = findMeeting(committeeId, meetingId);
    if (m.cancelled) throw conflict("meeting_cancelled", "This meeting was cancelled.");
    if (isPast(m)) throw conflict("meeting_completed", "This meeting has already happened, so its agenda is fixed.");
    if (m.agendaVersion !== version) throw stale(detail(v, m).agenda);
    const errors: { field: string; code: string; message: string }[] = [];
    if (items.length > 20) errors.push({ field: "items", code: "too_many", message: "Add up to 20 agenda items." });
    items.forEach((it, i) => {
      const t = it.title.trim();
      if (t.length < 2 || t.length > 160) errors.push({ field: `items.${i}.title`, code: "invalid", message: "Write each item in 2 to 160 characters." });
      if (it.notes && it.notes.length > 500) errors.push({ field: `items.${i}.notes`, code: "too_long", message: "Use 500 characters or fewer." });
      if (it.presenterId && !v.entry.memberIds.includes(it.presenterId)) errors.push({ field: `items.${i}.presenterId`, code: "invalid", message: "Choose a committee member." });
    });
    if (errors.length) throw validation(errors);
    const s = db();
    m.agenda = items.map((it, i) => ({ id: it.id ?? `ag_${s.nextId()}${i}`, title: it.title.trim(), presenterId: it.presenterId || undefined, minutes: it.minutes, notes: it.notes?.trim() || undefined }));
    m.agendaVersion++;
    const d = detail(v, m);
    return { agenda: d.agenda, agendaVersion: d.agendaVersion };
  },

  async saveMeetingAttendance(session, campId, committeeId, meetingId, entries, version) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const m = findMeeting(committeeId, meetingId);
    if (m.cancelled) throw conflict("meeting_cancelled", "This meeting was cancelled.");
    const d0 = detail(v, m);
    if (!d0.attendanceOpen) throw conflict("attendance_not_open", "Attendance opens on the meeting day.");
    if (m.attendanceVersion !== version) throw stale(d0.attendance);
    for (const e of entries) {
      const personId = e.membershipId.split(":")[1] ?? "";
      if (v.entry.memberIds.includes(personId)) m.attendance[personId] = e.status;
    }
    m.attendanceVersion++;
    const d = detail(v, m);
    return { attendance: d.attendance, attendanceVersion: d.attendanceVersion };
  },

  async saveMeetingMinutes(session, campId, committeeId, meetingId, body, version) {
    await delay();
    const v = inScope(session, campId, committeeId);
    if (!v.viewer.canDraftMinutes) throw forbidden("Only the secretary, the chair or co-chair, or a coordinator can write minutes.");
    const m = findMeeting(committeeId, meetingId);
    if (m.concurrentApprovalBy && m.concurrentApprovalBy !== v.person.id && m.minutes.status === "draft") {
      // Demo of approval during editing: the chair approves the saved draft a moment before this save lands.
      m.minutes = { ...m.minutes, status: "approved", approvedById: m.concurrentApprovalBy, approvedAt: new Date().toISOString(), version: m.minutes.version + 1 };
      m.concurrentApprovalBy = undefined;
    }
    if (m.minutes.status === "approved") throw conflict("minutes_approved", "These minutes were approved while you were editing. Add an addendum instead.", toMinutes(m));
    if (m.minutes.version !== version) throw stale(toMinutes(m));
    if (body.length > 20000) throw validation([{ field: "body", code: "too_long", message: "Minutes can be up to 20,000 characters." }]);
    m.minutes = { ...m.minutes, status: "draft", body, version: m.minutes.version + 1, savedAt: new Date().toISOString() };
    return toMinutes(m);
  },

  async approveMeetingMinutes(session, campId, committeeId, meetingId, version, key) {
    await delay();
    const v = inScope(session, campId, committeeId);
    if (!v.viewer.canApproveMinutes) throw forbidden("Only the chair or co-chair can approve minutes.");
    return idem(`approve:${meetingId}:${key}`, () => {
      const m = findMeeting(committeeId, meetingId);
      if (m.minutes.status === "approved") throw conflict("already_decided", "These minutes were already approved.", toMinutes(m));
      if (new Date(m.startsAt).getTime() > now()) throw conflict("meeting_not_started", "You can approve minutes after the meeting.");
      if (!m.minutes.body?.trim()) throw conflict("minutes_empty", "Write the minutes before approving them.");
      if (m.minutes.version !== version) throw stale(toMinutes(m));
      m.minutes = { ...m.minutes, status: "approved", approvedById: v.person.id, approvedAt: new Date().toISOString(), version: m.minutes.version + 1 };
      m.concurrentApprovalBy = undefined;
      return toMinutes(m);
    });
  },

  async addMinutesAddendum(session, campId, committeeId, meetingId, body) {
    await delay();
    const v = inScope(session, campId, committeeId);
    if (!v.viewer.canApproveMinutes) throw forbidden();
    const m = findMeeting(committeeId, meetingId);
    if (m.minutes.status !== "approved") throw conflict("minutes_not_approved", "Addenda can be added once the minutes are approved.");
    const b = body.trim();
    if (b.length < 5 || b.length > 2000) throw validation([{ field: "body", code: "invalid", message: "Write the correction in 5 to 2,000 characters." }]);
    const a = { id: `add_${db().nextId()}`, body: b, authorId: v.person.id, createdAt: new Date().toISOString() };
    m.minutes.addenda.push(a);
    m.minutes.version++;
    const out: Addendum = { id: a.id, body: a.body, author: personRef(a.authorId), createdAt: a.createdAt };
    return out;
  },

  async addMeetingActionItem(session, campId, committeeId, meetingId, input) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const m = findMeeting(committeeId, meetingId);
    const errors: { field: string; code: string; message: string }[] = [];
    const t = input.title.trim();
    if (t.length < 2 || t.length > 160) errors.push({ field: "title", code: "invalid", message: "Enter an action item of 2 to 160 characters." });
    if (!v.entry.memberIds.includes(input.assigneeId)) errors.push({ field: "assigneeId", code: "invalid", message: "Choose who will do this." });
    if (input.dueDate && input.dueDate < localDateInZone(m.startsAt, tzOf(campId)))
      errors.push({ field: "dueDate", code: "due_before_meeting", message: "Choose a date on or after the meeting." });
    if (errors.length) throw validation(errors);
    const rec = { id: `ai_${db().nextId()}`, title: t, assigneeId: input.assigneeId, dueDate: input.dueDate || undefined, done: false, version: 1 };
    m.actionItems.push(rec);
    return toActionItem(m.id, rec);
  },

  async committeeActionItems(session, campId, committeeId, st) {
    await delay();
    inScope(session, campId, committeeId);
    const items = db()
      .meetings.filter((m) => m.committeeId === committeeId)
      .flatMap((m) => m.actionItems.filter((a) => a.done === (st === "done")).map((a) => ({ ...toActionItem(m.id, a), meeting: { id: m.id, title: m.title, startsAt: m.startsAt } })))
      .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
    return { items, nextCursor: null };
  },

  async completeActionItem(session, campId, committeeId, itemId, done, key) {
    await delay();
    const v = inScope(session, campId, committeeId);
    return idem(`ai:${itemId}:${key}`, () => {
      for (const m of db().meetings.filter((x) => x.committeeId === committeeId)) {
        const a = m.actionItems.find((x) => x.id === itemId);
        if (!a) continue;
        if (a.assigneeId !== v.person.id && !v.viewer.canManage) throw forbidden("Only the assignee or an organiser can tick this item.");
        a.done = done;
        a.version++;
        return toActionItem(m.id, a);
      }
      throw notFound();
    });
  },

  async volunteerOpportunities(session, campId, committeeId, range) {
    await delay();
    const v = inScope(session, campId, committeeId);
    const list = db()
      .opportunities.filter((o) => o.committeeId === committeeId)
      .filter((o) => (range === "past" ? oppStatus(o) === "past" : oppStatus(o) !== "past"))
      .sort((a, b) => (range === "past" ? oppStart(b) - oppStart(a) : oppStart(a) - oppStart(b)));
    return { items: list.map((o) => toOpp(o, v.person.id)), nextCursor: null, viewer: v.viewer };
  },

  async createVolunteerOpportunity(session, campId, committeeId, input) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    notPaused(v);
    validateOpp(campId, input, true);
    const rec: OppRec = {
      id: `opp_${db().nextId()}`,
      committeeId,
      campId,
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      place: input.place.trim(),
      needed: input.needed,
      signUpIds: [],
      version: 1,
    };
    db().opportunities.push(rec);
    return toOpp(rec, v.person.id);
  },

  async updateVolunteerOpportunity(session, campId, committeeId, id, input, version) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const o = findOpp(committeeId, id);
    if (o.version !== version) throw stale(toOpp(o, v.person.id));
    validateOpp(campId, { ...input, startTime: input.startTime ?? o.startTime, endTime: input.endTime ?? o.endTime }, false);
    if (input.needed !== undefined && input.needed < o.signUpIds.length)
      throw conflict("needed_below_signups", `${o.signUpIds.length} people have signed up already. Enter ${o.signUpIds.length} or more.`);
    Object.assign(o, {
      ...input,
      title: input.title?.trim() ?? o.title,
      description: input.description !== undefined ? input.description.trim() || undefined : o.description,
      place: input.place?.trim() ?? o.place,
    });
    o.version++;
    return toOpp(o, v.person.id);
  },

  async cancelVolunteerOpportunity(session, campId, committeeId, id, reason) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const o = findOpp(committeeId, id);
    if (oppStatus(o) === "past") throw conflict("already_past", "This opportunity has already happened.");
    const r = reason.trim();
    if (r.length < 3 || r.length > 300) throw validation([{ field: "reason", code: "invalid", message: "Give a reason of 3 to 300 characters." }]);
    o.cancelled = r;
    o.version++;
    return toOpp(o, v.person.id);
  },

  async signUpVolunteer(session, campId, committeeId, id, personId, key) {
    await delay();
    const v = inScope(session, campId, committeeId);
    const target = personId ?? v.person.id;
    if (personId && personId !== v.person.id) needManage(v);
    else if (!v.viewer.isMember) throw forbidden("Sign-ups are for committee members.");
    if (!personId && !v.access.flags.isVerifiedAdult) throw problem(403, "not_verified", "Not verified", "Volunteering needs a verified adult account. Ask your camp admin.");
    return idem(`signup:${id}:${target}:${key}`, () => {
      const o = findOpp(committeeId, id);
      const st = oppStatus(o);
      if (st === "cancelled" || st === "past") throw conflict("opportunity_closed", "This opportunity is closed.");
      if (o.signUpIds.includes(target)) throw conflict("already_signed_up", "Already signed up for this opportunity.");
      if (o.fillOnNextSignUp && !o.signUpIds.includes(o.fillOnNextSignUp)) {
        o.signUpIds.push(o.fillOnNextSignUp);
        o.fillOnNextSignUp = undefined;
        o.version++;
      }
      if (o.signUpIds.length >= o.needed) throw conflict("capacity_reached", "This opportunity filled up a moment ago. Choose another one.");
      const clash = db().opportunities.find(
        (x) => x.id !== o.id && x.campId === campId && !x.cancelled && x.signUpIds.includes(target) && x.date === o.date && x.startTime < o.endTime && o.startTime < x.endTime,
      );
      if (clash)
        throw conflict("time_conflict", personId ? `${personRef(target).name} is already volunteering at that time for '${clash.title}'.` : `You're already volunteering at that time for '${clash.title}'.`);
      o.signUpIds.push(target);
      o.version++;
      return toOpp(o, v.person.id);
    });
  },

  async withdrawVolunteer(session, campId, committeeId, id) {
    await delay();
    const v = inScope(session, campId, committeeId);
    const o = findOpp(committeeId, id);
    if (oppStart(o) <= now()) throw conflict("already_started", "This opportunity has already started.");
    o.signUpIds = o.signUpIds.filter((x) => x !== v.person.id);
    o.version++;
  },

  async recordVolunteerHours(session, campId, committeeId, id, entries, version) {
    await delay();
    const v = inScope(session, campId, committeeId);
    needManage(v);
    const o = findOpp(committeeId, id);
    if (oppStatus(o) !== "past") throw conflict("not_past", "Hours can be recorded after the opportunity.");
    if (o.version !== version) throw stale(toOpp(o, v.person.id));
    const errors = entries.flatMap((e, i) =>
      e.attended && (!Number.isInteger(e.hoursQuarter) || e.hoursQuarter < 1 || e.hoursQuarter > 96)
        ? [{ field: `entries.${i}.hours`, code: "invalid", message: "Enter hours in quarter-hour steps, from 0.25 to 24." }]
        : [],
    );
    if (errors.length) throw validation(errors);
    o.attendance = entries.filter((e) => o.signUpIds.includes(e.personId)).map((e) => ({ ...e, hoursQuarter: e.attended ? e.hoursQuarter : 0 }));
    o.version++;
    return toOpp(o, v.person.id);
  },

  async committeeVolunteers(session, campId, committeeId, q) {
    await delay();
    inScope(session, campId, committeeId);
    const years = fiscalYearsFrom(campId);
    const fy = q.fiscalYear && years.includes(q.fiscalYear) ? q.fiscalYear : years[0]!;
    const rows = new Map<string, { opportunities: number; hq: number; last: string }>();
    for (const o of db().opportunities.filter((x) => x.committeeId === committeeId && x.attendance && x.date.startsWith(fy))) {
      for (const a of o.attendance!.filter((x) => x.attended)) {
        const r = rows.get(a.personId) ?? { opportunities: 0, hq: 0, last: o.date };
        r.opportunities++;
        r.hq += a.hoursQuarter;
        if (o.date > r.last) r.last = o.date;
        rows.set(a.personId, r);
      }
    }
    const term = q.q?.trim().toLowerCase();
    const items = [...rows.entries()]
      .map(([pid, r]) => ({ person: personRef(pid), opportunities: r.opportunities, verifiedHoursQuarter: r.hq, lastVolunteeredOn: r.last }))
      .filter((r) => !term || r.person.name.toLowerCase().includes(term))
      .sort((a, b) => b.verifiedHoursQuarter - a.verifiedHoursQuarter);
    return { items, nextCursor: null, total: items.length, fiscalYears: years };
  },

  async committeeMemberCandidates(session, campId, q) {
    await delay();
    accessIn(session, campId);
    const term = q?.trim().toLowerCase();
    return store()
      .people.filter((p) => p.memberships.some((m) => m.campId === campId && m.roles.includes("resident") && !m.unverified && m.status !== "pending_verification"))
      .filter((p) => !term || p.name.toLowerCase().includes(term))
      .map((p) => personRef(p.id));
  },

  async committeeEventVolunteerRoles(session, campId, committeeId) {
    await delay();
    inScope(session, campId, committeeId);
    return seed.eventRoles
      .filter((e) => e.committeeId === committeeId && e.day >= 0)
      .slice(0, 10)
      .map((e) => ({ event: { id: e.eventId, title: e.title, startsAt: dayAt(campId, e.day, e.start) }, roles: e.roles.map((r) => ({ ...r })) }));
  },

  async committeeReport(session, campId, committeeId, fiscalYear) {
    await delay();
    const v = viewerFor(session, campId, committeeId);
    if (!v.viewer.canViewReports) throw forbidden("Reports are for the chair, co-chair and camp admins.");
    const years = fiscalYearsFrom(campId);
    const fy = fiscalYear && years.includes(fiscalYear) ? fiscalYear : years[0]!;
    const features: readonly string[] = featuresForPlan(v.camp.plan);
    const facts = seed.reportFacts[committeeId]?.[fy];
    const held = db().meetings.filter((m) => m.committeeId === committeeId && isPast(m) && !m.cancelled && localDateInZone(m.startsAt, tzOf(campId)).startsWith(fy));
    const withAtt = held.filter((m) => Object.keys(m.attendance).length > 0);
    const present = withAtt.reduce((n, m) => n + Object.values(m.attendance).filter((s) => s === "present").length, 0);
    const avg = withAtt.length ? Math.round((present / (withAtt.length * v.entry.memberIds.length)) * 100) : 0;
    const opps = db().opportunities.filter((o) => o.committeeId === committeeId && o.attendance && o.date.startsWith(fy));
    const volunteerIds = new Set(opps.flatMap((o) => o.attendance!.filter((a) => a.attended).map((a) => a.personId)));
    const hq = opps.reduce((n, o) => n + o.attendance!.reduce((m, a) => m + (a.attended ? a.hoursQuarter : 0), 0), 0);
    const currency = v.camp.currency;
    const money = (amountMinor: number) => ({ amountMinor, currency });
    const report: CommitteeReport = {
      fiscalYear: fy,
      fiscalYears: years,
      members: { now: facts || fy === years[0] ? v.entry.memberIds.length : 0, ...(facts?.members ?? { joined: 0, left: 0, removed: 0 }) },
      meetings: { held: held.length, averageAttendancePercent: avg },
      projects: {
        completed: facts?.projects.reduce((n, p) => n + p.completed, 0) ?? 0,
        open: facts?.projects.reduce((n, p) => n + p.open, 0) ?? 0,
        overdue: facts?.projects.reduce((n, p) => n + p.overdue, 0) ?? 0,
        byPriority: facts?.projects ?? [],
      },
      events: {
        held: facts?.events.filter((e) => e.status === "completed").length ?? 0,
        items: (facts?.events ?? []).map((e) => ({ id: e.id, title: e.title, date: dayDate(campId, e.day), attendees: e.attendees, status: e.status })),
      },
      volunteers: { people: volunteerIds.size, verifiedHoursQuarter: hq },
      viewer: v.viewer,
    };
    if (features.includes("finance") && facts?.budget) {
      const b = facts.budget;
      report.budget = { allocated: money(b.allocated), committed: money(b.committed), actual: money(b.actual), available: money(b.allocated - b.committed - b.actual) };
    }
    if (features.includes("reports.advanced")) {
      const months = Array.from({ length: 12 }, (_, i) => `${fy}-${String(i + 1).padStart(2, "0")}`);
      report.trends = months.map((month) => {
        const ms = withAtt.filter((m) => localDateInZone(m.startsAt, tzOf(campId)).startsWith(month));
        const p = ms.reduce((n, m) => n + Object.values(m.attendance).filter((s) => s === "present").length, 0);
        return {
          month,
          attendancePercent: ms.length ? Math.round((p / (ms.length * v.entry.memberIds.length)) * 100) : 0,
          volunteerHoursQuarter: opps.filter((o) => o.date.startsWith(month)).reduce((n, o) => n + o.attendance!.reduce((m, a) => m + a.hoursQuarter, 0), 0),
        };
      });
    }
    return report;
  },

  async exportCommitteeReport(session, campId, committeeId, fiscalYear) {
    const report = await meetingsMock.committeeReport(session, campId, committeeId, fiscalYear);
    const camp = store().camps.find((c) => c.id === campId)!;
    if (!featuresForPlan(camp.plan).includes("reports.advanced")) throw problem(423, "plan_locked", "Plan locked", "Exports are part of the Premium plan.");
    const rows = [
      ["Measure", "Value"],
      ["Fiscal year", report.fiscalYear],
      ["Members now", report.members.now],
      ["Meetings held", report.meetings.held],
      ["Average attendance (%)", report.meetings.averageAttendancePercent],
      ["Projects completed", report.projects.completed],
      ["Events held", report.events.held],
      ["Verified volunteer hours", report.volunteers.verifiedHoursQuarter / 4],
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    return { downloadUrl: `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`, expiresAt: new Date(now() + 5 * 60_000).toISOString() };
  },

  async committeeDocuments(session, campId, committeeId, folderId) {
    await delay();
    const v = docsAccess(session, campId, committeeId);
    let tree = folderTree(committeeId);
    let root = tree.find((f) => f.parentId === null);
    if (!root) {
      // Every committee gets an empty root folder the first time its library is opened.
      root = { id: `fld_${committeeId}`, committeeId, name: `${v.viewer.committeeName} documents`, parentId: null, updatedAt: new Date().toISOString() };
      db().folders.push(root);
      tree = folderTree(committeeId);
    }
    const minId = minutesFolderId(committeeId);
    const minutesFiles = approvedMinutesFiles(committeeId);
    const minutesFolder: DocFolder = {
      id: minId,
      name: "Approved minutes",
      parentId: root.id,
      documentCount: minutesFiles.length,
      updatedAt: minutesFiles[0]?.updatedAt ?? root.updatedAt,
      readOnly: true,
    };
    const base = { rootFolderId: root.id, minutesFolderId: minId, canManage: v.viewer.canManageDocuments, viewer: v.viewer };
    if (folderId === minId) {
      return { ...base, folder: minutesFolder, path: [{ id: root.id, name: root.name }, { id: minId, name: minutesFolder.name }], folders: [], files: minutesFiles };
    }
    const target = folderId ? tree.find((f) => f.id === folderId) : root;
    if (!target) throw problem(403, "out_of_scope", "Not allowed", "You don't have access to this folder.");
    const path: { id: string; name: string }[] = [];
    for (let f: FolderRec | undefined = target; f; f = tree.find((x) => x.id === f!.parentId)) path.unshift({ id: f.id, name: f.name });
    const subfolders = tree.filter((f) => f.parentId === target.id).map(toFolder).sort((a, b) => a.name.localeCompare(b.name));
    return {
      ...base,
      folder: toFolder(target),
      path,
      folders: target.id === root.id ? [...subfolders, minutesFolder] : subfolders,
      files: db().documents.filter((d) => d.folderId === target.id).map(toFile).sort((a, b) => a.name.localeCompare(b.name)),
    };
  },

  async uploadCommitteeDocument(session, campId, committeeId, input) {
    await delay();
    const v = docsAccess(session, campId, committeeId);
    if (!v.viewer.canManageDocuments) throw forbidden();
    const folder = writableFolder(committeeId, input.folderId);
    const upload = store().uploads.get(input.uploadId);
    if (!upload || upload.campId !== campId || upload.status !== "ready")
      throw validation([{ field: "files", code: "upload_not_ready", message: "This file hasn't finished uploading. Try again." }]);
    const name = input.name.trim().slice(0, 200) || upload.fileName;
    const s = db();
    const existing = s.documents.find((d) => d.folderId === folder.id && d.name.toLowerCase() === name.toLowerCase());
    const at = new Date().toISOString();
    folder.updatedAt = at;
    if (existing) {
      // Same name in the same folder: stored as a new version of that document.
      Object.assign(existing, { versions: existing.versions + 1, size: input.size, contentType: input.contentType, updatedAt: at, updatedById: v.person.id, url: mockUploadUrl(input.uploadId) });
      return toFile(existing);
    }
    const rec: DocRec = { id: `doc_${s.nextId()}`, folderId: folder.id, name, contentType: input.contentType, size: input.size, versions: 1, updatedAt: at, updatedById: v.person.id, url: mockUploadUrl(input.uploadId) };
    s.documents.push(rec);
    return toFile(rec);
  },

  async createCommitteeFolder(session, campId, committeeId, input) {
    await delay();
    const v = docsAccess(session, campId, committeeId);
    if (!v.viewer.canManageDocuments) throw forbidden();
    const parent = writableFolder(committeeId, input.parentId);
    const name = input.name.trim();
    if (name.length < 2 || name.length > 80) throw validation([{ field: "name", code: "invalid", message: "Enter a folder name of 2 to 80 characters." }]);
    const s = db();
    if (s.folders.some((f) => f.parentId === parent.id && f.name.toLowerCase() === name.toLowerCase()) || name.toLowerCase() === "approved minutes")
      throw validation([{ field: "name", code: "name_taken", message: "A folder with this name already exists here." }]);
    const rec: FolderRec = { id: `fld_${s.nextId()}`, committeeId, name, parentId: parent.id, updatedAt: new Date().toISOString() };
    s.folders.push(rec);
    return toFolder(rec);
  },

  async deleteCommitteeDocument(session, campId, committeeId, documentId) {
    await delay();
    const v = docsAccess(session, campId, committeeId);
    if (!v.viewer.canManageDocuments) throw forbidden();
    const s = db();
    const doc = s.documents.find((d) => d.id === documentId);
    if (!doc || !folderTree(committeeId).some((f) => f.id === doc.folderId)) throw notFound();
    s.documents = s.documents.filter((d) => d.id !== documentId);
  },
};
