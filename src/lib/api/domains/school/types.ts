// School domain shapes (docs/api-contract.md § School). Only approved, published content; no child data.

export type SchoolContact = { label: string; name?: string; email?: string; phone?: string };
export type SchoolOverview = {
  school: { name: string; about?: string; contacts: SchoolContact[] } | null;
  currentTerm?: { name: string; startDate: string; endDate: string };
  nextHoliday?: { name: string; startDate: string; endDate: string };
};

export type SchoolNoticeSummary = {
  id: string;
  title: string;
  excerpt: string;
  urgent: boolean;
  official: boolean;
  audienceLabel: string;
  publishedAt: string;
  updatedAt?: string;
  read: boolean;
  attachmentCount: number;
};
export type SchoolAttachment = { id: string; name: string; contentType: string; size: number; url: string; urlExpiresAt: string };
export type SchoolNotice = SchoolNoticeSummary & { body: string; author: { name: string; roleLabel: string }; attachments: SchoolAttachment[] };
export type NoticeFilter = "all" | "unread" | "urgent";

export type SchoolCalendarKind = "term" | "holiday" | "school_event";
export type SchoolCalendarItem = {
  id: string;
  kind: SchoolCalendarKind;
  title: string;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startsAt?: string;
  endsAt?: string;
  location?: string;
  description?: string;
};

export type SchoolActivity = {
  id: string;
  name: string;
  description: string;
  provider: string;
  grades: string[];
  weekdays: number[];
  startTime: string;
  endTime: string;
  location?: string;
  contact?: { name: string; email?: string; phone?: string };
  termName?: string;
};

export type SchoolDocument = { id: string; name: string; contentType: string; size: number; updatedAt: string };
export type SignedFile = { url: string; fileName: string; expiresAt: string };
