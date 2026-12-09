import "server-only";
import { get } from "../../http/core";
import { enc, qs, send } from "../../http/helpers";
import type { SchoolApi } from "./contract";

const s0 = (campId: string) => `/camps/${campId}/school`;

export const schoolHttp: SchoolApi = {
  school: (s, campId) => get(s, s0(campId)),
  schoolNotices: (s, campId, q) => get(s, `${s0(campId)}/notices${qs(q)}`),
  schoolNotice: (s, campId, id) => get(s, `${s0(campId)}/notices/${enc(id)}`),
  markSchoolNoticeRead: (s, campId, id, key) => send(s, "POST", `${s0(campId)}/notices/${enc(id)}/read`, undefined, { key }),
  schoolCalendar: (s, campId, from, to) => get(s, `${s0(campId)}/calendar${qs({ from, to })}`),
  schoolActivities: (s, campId, q) => get(s, `${s0(campId)}/activities${qs(q)}`),
  schoolDocuments: (s, campId, q) => get(s, `${s0(campId)}/documents${qs(q)}`),
  schoolDocumentDownload: (s, campId, id) => get(s, `${s0(campId)}/documents/${enc(id)}/download`),
};
