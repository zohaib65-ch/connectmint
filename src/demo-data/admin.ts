// Seed for the camp admin screens (batch 10: ADM-01…08, ADM-10…12, ADM-16, ADM-18…21).
// Day offsets are relative to "now" when the store is built. No child names, ages or dates of birth appear in any
// admin list, preview or audit diff (Admin rule 11): child corrections carry no values.

import type { RoleKey } from "@/lib/api/types";

export type SeedInvitation = {
  id: string;
  campId: string;
  email: string;
  role: RoleKey;
  house?: string;
  invitedById: string;
  status: "pending" | "accepted" | "expired" | "revoked";
  createdDay: number;
  expiresDay: number;
};

export const adminInvitations: SeedInvitation[] = [
  { id: "inv_1", campId: "camp_alder", email: "hassan.ali@alder.example", role: "resident", house: "318", invitedById: "u_aiko", status: "pending", createdDay: -2, expiresDay: 5 },
  { id: "inv_2", campId: "camp_alder", email: "lucy.park@alder.example", role: "resident", house: "322", invitedById: "u_aiko", status: "accepted", createdDay: -12, expiresDay: -5 },
  { id: "inv_3", campId: "camp_alder", email: "old.tenant@alder.example", role: "resident", house: "240", invitedById: "u_aiko", status: "expired", createdDay: -30, expiresDay: -23 },
  { id: "inv_4", campId: "camp_alder", email: "wrong.address@alder.example", role: "resident", house: "214", invitedById: "u_aiko", status: "revoked", createdDay: -9, expiresDay: -2 },
  // Created under the Social coordinator's delegation: the only one they see on ADM-03.
  { id: "inv_5", campId: "camp_alder", email: "jo.martin@alder.example", role: "committee_member", invitedById: "u_samir", status: "pending", createdDay: -1, expiresDay: 6 },
  { id: "inv_6", campId: "camp_alder", email: "crew.lead@alder.example", role: "maintenance_crew", invitedById: "u_aiko", status: "pending", createdDay: -4, expiresDay: 3 },
  { id: "inv_e1", campId: "camp_elm", email: "new.family@elm.example", role: "resident", house: "27", invitedById: "u_chidi", status: "pending", createdDay: -1, expiresDay: 6 },
];

export type SeedCode = {
  id: string;
  campId: string;
  label: string;
  code: string;
  uses: number;
  maxUses?: number;
  house?: string;
  expiresDay: number;
  revoked?: boolean;
  adminVerifies: boolean;
};

export const adminCodes: SeedCode[] = [
  { id: "code_1", campId: "camp_alder", label: "Spring move-ins", code: "ALDER-SPRING", uses: 12, maxUses: 50, expiresDay: 40, adminVerifies: true },
  { id: "code_2", campId: "camp_alder", label: "House 330 family", code: "ALDER-330", uses: 4, maxUses: 4, house: "330", expiresDay: 20, adminVerifies: true },
  { id: "code_3", campId: "camp_alder", label: "Winter open day", code: "ALDER-WINTER", uses: 7, expiresDay: -10, adminVerifies: false },
  { id: "code_e1", campId: "camp_elm", label: "New households", code: "ELM-WELCOME", uses: 3, maxUses: 30, expiresDay: 60, adminVerifies: true },
];

export type SeedCorrection = {
  id: string;
  campId: string;
  householdId: string;
  requestedById: string;
  fieldLabel: string;
  field: "name" | "phone" | "status" | "child";
  current?: string;
  requested?: string;
  note?: string;
  concernsChild: boolean;
  status: "open" | "approved" | "rejected";
  createdDay: number;
  decidedBy?: string;
  reason?: string;
};

export const adminCorrections: SeedCorrection[] = [
  {
    id: "cor_1",
    campId: "camp_alder",
    householdId: "hh_214",
    requestedById: "u_karim",
    field: "name",
    fieldLabel: "Adult name",
    current: "Karim Hadad",
    requested: "Karim Haddad",
    note: "My surname is spelled with two Ds.",
    concernsChild: false,
    status: "open",
    createdDay: -2,
  },
  {
    id: "cor_2",
    campId: "camp_alder",
    householdId: "hh_305",
    requestedById: "u_priya",
    field: "phone",
    fieldLabel: "Phone number",
    current: "+971 50 111 2233",
    requested: "+971 55 987 6543",
    note: "New number since March.",
    concernsChild: false,
    status: "open",
    createdDay: -1,
  },
  // A child field: the admin can't see the values (ADMIN-25), so the decision buttons stay disabled.
  {
    id: "cor_3",
    campId: "camp_alder",
    householdId: "hh_214",
    requestedById: "u_noor",
    field: "child",
    fieldLabel: "Child's school grade",
    note: "Moved up a grade after the summer.",
    concernsChild: true,
    status: "open",
    createdDay: -3,
  },
  // Decided by another admin while this one looked (409 already_decided on approve).
  {
    id: "cor_4",
    campId: "camp_alder",
    householdId: "hh_310",
    requestedById: "u_mei",
    field: "status",
    fieldLabel: "Membership status",
    current: "Pending verification",
    requested: "Active",
    concernsChild: false,
    status: "open",
    createdDay: -4,
  },
  {
    id: "cor_5",
    campId: "camp_alder",
    householdId: "hh_305",
    requestedById: "u_priya",
    field: "name",
    fieldLabel: "Adult name",
    current: "Priya Raman",
    requested: "Priya R.",
    concernsChild: false,
    status: "rejected",
    createdDay: -20,
    decidedBy: "Aiko Tanaka",
    reason: "Directory names use the full legal name. Use a display name in your profile instead.",
  },
];

/** cor_4 is decided "by another admin" the first time anyone tries to decide it. */
export const correctionDecidedElsewhere = "cor_4";

export type SeedListing = {
  id: string;
  campId: string;
  name: string;
  services: string[];
  languages: string[];
  availability: string;
  experience: string;
  submittedBy?: string;
  documents: { id: string; name: string; kind: "image" | "pdf"; url: string }[];
  submittedDay: number;
  status: "pending" | "verified" | "rejected" | "suspended";
};

export const staffListings: SeedListing[] = [
  {
    id: "lst_1",
    campId: "camp_alder",
    name: "Josephine Atieno",
    services: ["Housekeeping", "Childcare", "Cooking"],
    languages: ["English", "Swahili"],
    availability: "Weekdays, 7am to 4pm",
    experience: "8 years with families in Dubai and Nairobi.",
    submittedBy: "214",
    documents: [
      { id: "doc_1", name: "Passport photo page.jpg", kind: "image", url: "/mock/maps/alder.svg" },
      { id: "doc_2", name: "Reference letter.pdf", kind: "pdf", url: "/mock/admin/invoice-sample.pdf" },
    ],
    submittedDay: -2,
    status: "pending",
  },
  {
    id: "lst_2",
    campId: "camp_alder",
    name: "Ramon Cruz",
    services: ["Gardening", "Pool care"],
    languages: ["English", "Tagalog"],
    availability: "Saturdays and Sundays",
    experience: "Gardener at Stephanie since 2023.",
    documents: [{ id: "doc_3", name: "Work permit.pdf", kind: "pdf", url: "/mock/admin/invoice-sample.pdf" }],
    submittedDay: -1,
    status: "pending",
  },
  {
    id: "lst_3",
    campId: "camp_alder",
    name: "Grace Wanjiru",
    services: ["Tutoring", "Childcare"],
    languages: ["English", "French"],
    availability: "Weekday afternoons",
    experience: "Primary teacher, 5 years.",
    submittedBy: "305",
    documents: [{ id: "doc_4", name: "Teaching certificate.jpg", kind: "image", url: "/mock/maps/alder.svg" }],
    submittedDay: -40,
    status: "verified",
  },
  {
    id: "lst_4",
    campId: "camp_alder",
    name: "Self-listed driver",
    services: ["Driving"],
    languages: ["English"],
    availability: "Evenings",
    experience: "No references supplied.",
    documents: [],
    submittedDay: -15,
    status: "rejected",
  },
];

export type SeedExport = {
  id: string;
  campId: string;
  kind: "full" | "residents" | "directory" | "committees" | "events" | "finance" | "bus" | "audit_log";
  format: "csv" | "json";
  requestedBy: string;
  requestedMinutesAgo: number;
  status: "queued" | "running" | "ready" | "failed" | "expired";
  sizeBytes?: number;
};

export const adminExports: SeedExport[] = [
  // Completes about 20 seconds after the store is built (mock timer).
  { id: "exp_1", campId: "camp_alder", kind: "residents", format: "csv", requestedBy: "Aiko Tanaka", requestedMinutesAgo: 1, status: "queued" },
  { id: "exp_2", campId: "camp_alder", kind: "full", format: "json", requestedBy: "Aiko Tanaka", requestedMinutesAgo: 60 * 26, status: "ready", sizeBytes: 18_400_000 },
  { id: "exp_3", campId: "camp_alder", kind: "directory", format: "csv", requestedBy: "Aiko Tanaka", requestedMinutesAgo: 60 * 24 * 9, status: "expired", sizeBytes: 220_000 },
  { id: "exp_b1", campId: "camp_birch", kind: "full", format: "csv", requestedBy: "Eleanor Whitfield", requestedMinutesAgo: 60 * 3, status: "ready", sizeBytes: 9_800_000 },
];

export type SeedAudit = {
  id: string;
  campId: string;
  minutesAgo: number;
  actor: string;
  roleLabel: string;
  category: "people" | "roles" | "delegations" | "content" | "map" | "finance" | "bus" | "facilities" | "moderation" | "security" | "settings" | "billing";
  action: string;
  target: { type: string; id: string; label: string; path?: string };
  reason?: string;
  before?: Record<string, string>;
  after?: Record<string, string>;
  reversalOf?: string;
};

export const adminAuditSeed: SeedAudit[] = [
  {
    id: "aud_1",
    campId: "camp_alder",
    minutesAgo: 60 * 5,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "roles",
    action: "Changed roles",
    target: { type: "user", id: "u_daniel", label: "Daniel Okafor", path: "/admin/users?q=Daniel" },
    before: { Roles: "Resident, Committee chair" },
    after: { Roles: "Resident, Committee chair, Finance officer" },
  },
  {
    id: "aud_2",
    campId: "camp_alder",
    minutesAgo: 60 * 30,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "delegations",
    action: "Revoked delegation",
    target: { type: "delegation", id: "dlg_reem_children", label: "Children's coordinator (Reem Saadi)", path: "/admin/delegations/dlg_reem_children" },
    reason: "Moved out of the camp at the end of term.",
    before: { Status: "Active" },
    after: { Status: "Revoked" },
  },
  {
    id: "aud_3",
    campId: "camp_alder",
    minutesAgo: 60 * 48,
    actor: "Hiba Rahman",
    roleLabel: "Finance officer",
    category: "finance",
    action: "Recorded payment",
    target: { type: "finance_entry", id: "fe_221", label: "Payment for Spring fair supplies" },
    after: { Amount: "AED 640.00" },
  },
  {
    id: "aud_4",
    campId: "camp_alder",
    minutesAgo: 60 * 47,
    actor: "Hiba Rahman",
    roleLabel: "Finance officer",
    category: "finance",
    action: "Reversed payment",
    target: { type: "finance_entry", id: "fe_222", label: "Reversal of payment for Spring fair supplies" },
    reason: "Recorded against the wrong budget line.",
    after: { Amount: "AED -640.00" },
    reversalOf: "aud_3",
  },
  {
    id: "aud_5",
    campId: "camp_alder",
    minutesAgo: 60 * 24 * 6,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "map",
    action: "Published camp map",
    target: { type: "map_version", id: "mv_alder_2", label: "Camp map, February 2026", path: "/admin/map" },
    after: { Version: "February 2026" },
  },
  {
    id: "aud_6",
    campId: "camp_alder",
    minutesAgo: 60 * 24 * 8,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "people",
    action: "Verified household",
    target: { type: "household", id: "hh_305", label: "House 305", path: "/admin/residents" },
  },
  {
    id: "aud_7",
    campId: "camp_alder",
    minutesAgo: 60 * 24 * 12,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "content",
    action: "Published policy",
    target: { type: "article", id: "ga_code_of_conduct", label: "Code of conduct", path: "/admin/policies" },
    reason: "Revision 4: updated quiet hours and visitor parking.",
  },
  {
    id: "aud_8",
    campId: "camp_alder",
    minutesAgo: 60 * 24 * 20,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "security",
    action: "Changed security settings",
    target: { type: "settings", id: "security", label: "Security settings", path: "/admin/security" },
    before: { "Idle timeout": "1 hour" },
    after: { "Idle timeout": "4 hours" },
  },
  {
    id: "aud_9",
    campId: "camp_alder",
    minutesAgo: 60 * 24 * 26,
    actor: "Aiko Tanaka",
    roleLabel: "Camp admin",
    category: "people",
    action: "Changed household details",
    target: { type: "household", id: "hh_214", label: "House 214", path: "/admin/residents" },
    before: { "Primary contact": "Karim Haddad", "Children's details": "Redacted" },
    after: { "Primary contact": "Noor Haddad", "Children's details": "Redacted" },
  },
];

export type SeedSchoolItem = {
  id: string;
  campId: string;
  kind: "calendar" | "notice" | "activity" | "document";
  title: string;
  details?: string;
  startDay?: number;
  endDay?: number;
  holiday?: boolean;
  audience: string[];
  status: "draft" | "published" | "archived";
  attachmentName?: string;
};

export const adminSchoolAudiences: { id: string; label: string }[] = [
  { id: "all", label: "All school families" },
  { id: "school_greenfield", label: "Greenfield Primary" },
  { id: "school_harbour", label: "Harbour International" },
  { id: "grade_1_3", label: "Grades 1 to 3" },
  { id: "grade_4_6", label: "Grades 4 to 6" },
];

export const adminSchoolItems: SeedSchoolItem[] = [
  { id: "sch_1", campId: "camp_alder", kind: "calendar", title: "Mid-term break", startDay: 12, endDay: 16, holiday: true, audience: ["all"], status: "published" },
  { id: "sch_2", campId: "camp_alder", kind: "notice", title: "New pick-up point at Gate 2", details: "From Monday, afternoon pick-up moves to Gate 2.", audience: ["school_greenfield"], status: "published" },
  { id: "sch_3", campId: "camp_alder", kind: "activity", title: "After-school robotics club", details: "Wednesdays, 3:30pm, in the community hall.", startDay: 5, endDay: 60, audience: ["grade_4_6"], status: "draft" },
  { id: "sch_4", campId: "camp_alder", kind: "document", title: "Term 3 uniform guide", audience: ["all"], status: "published", attachmentName: "uniform-guide.pdf" },
  { id: "sch_5", campId: "camp_alder", kind: "notice", title: "Swimming gala volunteers", details: "We need six parent helpers.", audience: ["school_harbour"], status: "archived" },
];

export const standardPolicyCategories = [
  { id: "pc_community", name: "Community rules" },
  { id: "pc_privacy", name: "Privacy" },
  { id: "pc_safety", name: "Health and safety" },
];

/** Enterprise only; shown behind PlanGate elsewhere. */
export const customPolicyCategories: { id: string; campId: string; name: string }[] = [];

/** Policy categories for the seeded guide policies. */
export const policyCategoryOf: Record<string, string> = {
  ga_privacy_policy: "pc_privacy",
  ga_code_of_conduct: "pc_community",
  ga_pets: "pc_community",
};

/** Seeded revision history for policies (ADM-11). */
export const policyRevisions: Record<string, { revision: number; revisedDay: number; note: string; publishedBy: string }[]> = {
  ga_code_of_conduct: [
    { revision: 1, revisedDay: -700, note: "First version.", publishedBy: "Aiko Tanaka" },
    { revision: 2, revisedDay: -420, note: "Added visitor rules.", publishedBy: "Aiko Tanaka" },
    { revision: 3, revisedDay: -200, note: "Clarified pool supervision for children.", publishedBy: "Aiko Tanaka" },
    { revision: 4, revisedDay: -12, note: "Updated quiet hours and visitor parking.", publishedBy: "Aiko Tanaka" },
  ],
  ga_privacy_policy: [
    { revision: 1, revisedDay: -500, note: "First version.", publishedBy: "Aiko Tanaka" },
    { revision: 2, revisedDay: -300, note: "Directory visibility choices.", publishedBy: "Aiko Tanaka" },
    { revision: 3, revisedDay: -60, note: "HomeConnect household records.", publishedBy: "Aiko Tanaka" },
  ],
  ga_pets: [
    { revision: 1, revisedDay: -380, note: "First version.", publishedBy: "Aiko Tanaka" },
    { revision: 2, revisedDay: -90, note: "Dog walking areas.", publishedBy: "Aiko Tanaka" },
  ],
};

/** Last-active offsets (minutes) for the users list; anyone else shows no value. */
export const lastActiveMinutes: Record<string, number> = {
  u_noor: 12,
  u_karim: 180,
  u_daniel: 45,
  u_aiko: 2,
  u_samir: 60 * 26,
  u_priya: 60 * 24 * 3,
};

/** Profile details for ADM-21 (the camp record holds name, zone, currency and locale). */
export const campProfiles: Record<string, { description: string; contactEmail: string; address: string; fiscalYearStartMonth: number }> = {
  camp_alder: {
    description: "A family community of 86 households near the Stephanie gate.",
    contactEmail: "office@alder.example",
    address: "Stephanie Camp, Gate 1, Al Qudra Road",
    fiscalYearStartMonth: 1,
  },
  camp_birch: { description: "Birch Hollow residents' community.", contactEmail: "office@birch.example", address: "Birch Hollow, Lane 4", fiscalYearStartMonth: 4 },
  camp_cedar: { description: "", contactEmail: "office@cedar.example", address: "", fiscalYearStartMonth: 1 },
  camp_dune: { description: "Dune Ridge community.", contactEmail: "office@dune.example", address: "", fiscalYearStartMonth: 1 },
  camp_elm: { description: "Elm Crossing community.", contactEmail: "office@elm.example", address: "Elm Crossing, Block C", fiscalYearStartMonth: 9 },
};

/** Households whose guardians hide children's details from admins (children endpoint returns nothing). */
export const childrenHiddenHouseholds = ["hh_305", "hh_310"];
