"use server";

import { api } from "@/lib/api";
import { runAction, zCamp, zId, zKey } from "../common/server";

export async function markNoticeReadAction(input: unknown) {
  return runAction(zCamp.extend({ noticeId: zId, key: zKey }), input, (d, s) => api.markSchoolNoticeRead(s, d.campId, d.noticeId, d.key));
}

export async function schoolDownloadAction(input: unknown) {
  return runAction(zCamp.extend({ documentId: zId }), input, (d, s) => api.schoolDocumentDownload(s, d.campId, d.documentId));
}

/** SCH-02: a fresh copy of the notice when an attachment link has expired. */
export async function refreshNoticeAction(input: unknown) {
  return runAction(zCamp.extend({ noticeId: zId }), input, (d, s) => api.schoolNotice(s, d.campId, d.noticeId));
}
