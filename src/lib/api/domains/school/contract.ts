import type { Session } from "../../contract";
import type { NoticeFilter, SchoolActivity, SchoolCalendarItem, SchoolDocument, SchoolNotice, SchoolNoticeSummary, SchoolOverview, SignedFile } from "./types";

export interface SchoolApi {
  // GET /camps/{campId}/school
  school(session: Session, campId: string): Promise<SchoolOverview>;
  // GET /camps/{campId}/school/notices
  schoolNotices(session: Session, campId: string, q: { filter: NoticeFilter; page: number; limit: number }): Promise<{ items: SchoolNoticeSummary[]; total: number; unreadCount: number }>;
  // GET /camps/{campId}/school/notices/{noticeId}
  schoolNotice(session: Session, campId: string, noticeId: string): Promise<SchoolNotice>;
  // POST /camps/{campId}/school/notices/{noticeId}/read
  markSchoolNoticeRead(session: Session, campId: string, noticeId: string, key: string): Promise<{ unreadCount: number }>;
  // GET /camps/{campId}/school/calendar
  schoolCalendar(session: Session, campId: string, from: string, to: string): Promise<{ items: SchoolCalendarItem[] }>;
  // GET /camps/{campId}/school/activities
  schoolActivities(session: Session, campId: string, q: { q?: string; grade?: string; weekday?: number; page: number; limit: number }): Promise<{ items: SchoolActivity[]; total: number }>;
  // GET /camps/{campId}/school/documents
  schoolDocuments(session: Session, campId: string, q: { page: number; limit: number }): Promise<{ items: SchoolDocument[]; total: number }>;
  // GET /camps/{campId}/school/documents/{documentId}/download
  schoolDocumentDownload(session: Session, campId: string, documentId: string): Promise<SignedFile>;
}
