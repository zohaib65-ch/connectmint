import "server-only";
import { del, get, patch, post, put, request } from "../../http/core";
import type { MeetingsApi } from "./contract";
import type { CommitteeDocuments, CommitteeReport, DocFile, DocFolder, EventVolunteerRoles, MeetingsViewer, PersonRef } from "./types";

const etag = (v: number) => `"${v}"`;
const c = (campId: string, committeeId: string) => `/camps/${campId}/committees/${encodeURIComponent(committeeId)}`;
const enc = encodeURIComponent;

function qs(params: Record<string, string | number | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

type Session = Parameters<typeof get>[0];
const postIfMatch = <T>(s: Session, path: string, body: unknown, version: number) =>
  request<T>(s, "POST", path, body, etag(version)).then((r) => r.data);

type FolderRef = { folderId: string; minutesFolderId: string; canManage: boolean; viewer: MeetingsViewer };
type ApiFolder = { id: string; name: string; parentId: string | null; documentCount: number; updatedAt: string; path: { id: string; name: string }[] };
type ApiChildren = {
  folders: DocFolder[];
  items: { id: string; name: string; contentType: string; size: number; currentVersion: number; updatedAt: string; updatedBy: { id: string; name: string }; folder: { id: string } }[];
};

export const meetingsHttp: MeetingsApi = {
  committeeMeetings: (s, campId, id, q) => get(s, `${c(campId, id)}/meetings${qs(q)}`),
  scheduleCommitteeMeeting: (s, campId, id, input) => post(s, `${c(campId, id)}/meetings`, input),
  rescheduleCommitteeMeeting: (s, campId, id, m, input, v) => patch(s, `${c(campId, id)}/meetings/${enc(m)}`, input, etag(v)),
  cancelCommitteeMeeting: (s, campId, id, m, reason) => post(s, `${c(campId, id)}/meetings/${enc(m)}/cancel`, { reason }),
  committeeMeeting: (s, campId, id, m) => get(s, `${c(campId, id)}/meetings/${enc(m)}`),
  saveMeetingAgenda: (s, campId, id, m, items, v) => put(s, `${c(campId, id)}/meetings/${enc(m)}/agenda`, { items }, etag(v)),
  saveMeetingAttendance: (s, campId, id, m, entries, v) => put(s, `${c(campId, id)}/meetings/${enc(m)}/attendance`, { entries }, etag(v)),
  saveMeetingMinutes: (s, campId, id, m, body, v) => put(s, `${c(campId, id)}/meetings/${enc(m)}/minutes`, { body }, etag(v)),
  // The shared request helper sends its own Idempotency-Key; the key from the client is used by the mock only.
  approveMeetingMinutes: (s, campId, id, m, v) => postIfMatch(s, `${c(campId, id)}/meetings/${enc(m)}/minutes/approve`, {}, v),
  addMinutesAddendum: (s, campId, id, m, body) => post(s, `${c(campId, id)}/meetings/${enc(m)}/minutes/addenda`, { body }),
  addMeetingActionItem: (s, campId, id, m, input) => post(s, `${c(campId, id)}/meetings/${enc(m)}/action-items`, input),
  committeeActionItems: (s, campId, id, status) => get(s, `${c(campId, id)}/action-items${qs({ status })}`),
  completeActionItem: (s, campId, id, itemId, done) =>
    put(s, `${c(campId, id)}/action-items/${enc(itemId)}/completion`, { done, clientTimestamp: new Date().toISOString() }),

  volunteerOpportunities: (s, campId, id, range) => get(s, `${c(campId, id)}/volunteer-opportunities${qs({ range })}`),
  createVolunteerOpportunity: (s, campId, id, input) => post(s, `${c(campId, id)}/volunteer-opportunities`, input),
  updateVolunteerOpportunity: (s, campId, id, o, input, v) => patch(s, `${c(campId, id)}/volunteer-opportunities/${enc(o)}`, input, etag(v)),
  cancelVolunteerOpportunity: (s, campId, id, o, reason) => post(s, `${c(campId, id)}/volunteer-opportunities/${enc(o)}/cancel`, { reason }),
  signUpVolunteer: (s, campId, id, o, personId) =>
    post(s, `${c(campId, id)}/volunteer-opportunities/${enc(o)}/sign-ups`, personId ? { personId } : {}),
  withdrawVolunteer: (s, campId, id, o) => del(s, `${c(campId, id)}/volunteer-opportunities/${enc(o)}/sign-ups/mine`),
  recordVolunteerHours: (s, campId, id, o, entries, v) =>
    put(s, `${c(campId, id)}/volunteer-opportunities/${enc(o)}/attendance`, { entries }, etag(v)),
  committeeVolunteers: (s, campId, id, q) => get(s, `${c(campId, id)}/volunteers${qs(q)}`),
  committeeMemberCandidates: async (s, campId, q) =>
    (await get<{ items: PersonRef[] }>(s, `/camps/${campId}/committees/member-candidates${qs({ q })}`)).items,
  committeeEventVolunteerRoles: async (s, campId, id) => {
    const list = await get<{ items: { id: string }[] }>(s, `/camps/${campId}/events${qs({ committeeId: id, scope: "upcoming", limit: 10 })}`);
    const events = await Promise.all(
      list.items.map((e) =>
        get<{ id: string; title: string; startsAt: string; volunteerRoles: { id: string; name: string; places: number; filled: number }[] }>(
          s,
          `/camps/${campId}/events/${enc(e.id)}`,
        ),
      ),
    );
    return events.map<EventVolunteerRoles>((e) => ({
      event: { id: e.id, title: e.title, startsAt: e.startsAt },
      roles: e.volunteerRoles.map((r) => ({ id: r.id, name: r.name, places: r.places, filled: r.filled })),
    }));
  },

  committeeReport: (s, campId, id, fiscalYear) => get<CommitteeReport>(s, `${c(campId, id)}/reports${qs({ fiscalYear })}`),
  exportCommitteeReport: (s, campId, id, fiscalYear) => post(s, `${c(campId, id)}/reports/exports`, { fiscalYear, format: "csv" }),

  committeeDocuments: async (s, campId, id, folderId) => {
    const ref = await get<FolderRef>(s, `${c(campId, id)}/documents-folder`);
    const target = folderId ?? ref.folderId;
    const [folder, children] = await Promise.all([
      get<ApiFolder>(s, `/camps/${campId}/documents/folders/${enc(target)}`),
      get<ApiChildren>(s, `/camps/${campId}/documents/folders/${enc(target)}/children${qs({ sort: "name", limit: 100 })}`),
    ]);
    const result: CommitteeDocuments = {
      rootFolderId: ref.folderId,
      minutesFolderId: ref.minutesFolderId,
      folder: { id: folder.id, name: folder.name, parentId: folder.parentId, documentCount: folder.documentCount, updatedAt: folder.updatedAt },
      path: folder.path,
      folders: children.folders,
      files: children.items.map<DocFile>((d) => ({ ...d, folderId: d.folder.id, url: `/camps/${campId}/documents/${d.id}/download` })),
      canManage: ref.canManage,
      viewer: ref.viewer,
    };
    return result;
  },
  uploadCommitteeDocument: (s, campId, _id, input) =>
    post(s, `/camps/${campId}/documents`, { folderId: input.folderId, uploadId: input.uploadId, name: input.name }),
  createCommitteeFolder: (s, campId, _id, input) =>
    post(s, `/camps/${campId}/documents/folders`, { parentId: input.parentId, name: input.name, access: { mode: "inherit" } }),
  deleteCommitteeDocument: async (s, campId, _id, documentId) => {
    await post(s, `/camps/${campId}/documents/${enc(documentId)}/archive`);
  },
};
