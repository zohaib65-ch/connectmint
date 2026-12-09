// Camp admin domain (ADM-01…08, ADM-10…12, ADM-16, ADM-18…21). Mirrors docs/api-contract.md § Admin.
// Versioned records carry `version`; writes send it as If-Match and a mismatch answers 412.

import type { CampStatus, Headcount, Money, RoleKey } from "../../types";
import type { FeatureKey, PlanKey } from "@/lib/entitlements/plans";

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

// ---- ADM-01 ----
export type AttentionKey =
  "corrections" | "pending_households" | "staff_listings" | "moderation" | "expiring_delegations" | "failed_imports";
export type AdminOverview = {
  campStatus: CampStatus;
  graceEndsAt?: string;
  setupIncomplete: { key: string; label: string; href: string }[];
  attention: { key: AttentionKey; count: number }[];
  headcount: Headcount;
};

// ---- ADM-02 ----
export type UserStatus = "active" | "suspended" | "pending_verification";
export type ScopedRole = { label: string; kind: "committee" | "delegation"; href: string };
export type AdminUser = {
  id: string;
  name: string;
  email: string;
  house?: string;
  roles: RoleKey[];
  scoped: ScopedRole[];
  status: UserStatus;
  lastActiveAt?: string;
  isSelf: boolean;
  version: number;
};
export type AdminUserQuery = {
  q?: string;
  role?: string;
  status?: UserStatus;
  house?: string;
  sort?: string;
  page?: number;
  eligibleFor?: "delegation";
};
export type AssignableRole = { role: RoleKey; label: string; description: string };

// ---- ADM-03 ----
export type InvitationStatus = "pending" | "accepted" | "expired" | "revoked";
export type Invitation = {
  id: string;
  email: string;
  role: RoleKey;
  house?: string;
  invitedBy: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
};
export type InviteInput = { emails: string[]; role: RoleKey; house?: string; message?: string };
export type InviteResult = { sent: number; skipped: { email: string; reason: string }[] };
export type CodeStatus = "active" | "exhausted" | "expired" | "revoked";
export type EnrollmentCode = {
  id: string;
  label: string;
  code: string;
  uses: number;
  maxUses?: number;
  house?: string;
  expiresAt: string;
  status: CodeStatus;
  adminVerifies: boolean;
  joinUrl: string;
  qrImageUrl: string;
};
export type CodeInput = { label: string; house?: string; maxUses?: number; expiresOn: string; adminVerifies: boolean };

// ---- ADM-04 ----
export type HouseholdStatus = "active" | "pending_verification" | "inactive";
export type AdminHousehold = {
  id: string;
  houseNumber: string;
  primaryContact?: { id: string; name: string };
  adults: number;
  status: HouseholdStatus;
  since: string;
  version: number;
};
export type AdminResident = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  householdId?: string;
  house?: string;
  verified: boolean;
  status: HouseholdStatus;
  primary: boolean;
  isAdmin: boolean;
  version: number;
};
export type AdminAuditView = { id: string; actor: string; action: string; at: string; reason?: string };
export type HouseholdDetail = AdminHousehold & { verifiedOn?: string; residents: AdminResident[]; history: AdminAuditView[] };
/** GET …/households/{id}/children: filtered by role and the guardian's visibility settings (rule 11). */
export type ChildrenView = { items: { id: string; firstName: string; grade: string }[]; hiddenByGuardian: boolean };
export type HouseholdInput = { houseNumber: string };
export type ResidentInput = {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  householdId: string;
  primary: boolean;
  sendInvite: boolean;
};
export type AdminListQuery = { q?: string; status?: string; house?: string; sort?: string; page?: number };

// ---- ADM-05 ----
export type ImportStatus = "validating" | "ready" | "failed" | "committing" | "committed" | "cancelled" | "expired";
export type ImportMode = "add_only" | "add_update";
export type ImportCounts = {
  rows: number;
  ready: number;
  warnings: number;
  errors: number;
  duplicates: number;
  newHouseholds: number;
  newResidents: number;
  updates: number;
};
export type ImportJob = {
  id: string;
  fileName: string;
  mode: ImportMode;
  status: ImportStatus;
  createdAt: string;
  expiresAt: string;
  progress: number;
  counts: ImportCounts;
  result?: { households: number; residents: number; updated: number; skipped: number };
  version: number;
};
export type ImportRowKind = "ok" | "warning" | "error" | "duplicate";
export type ImportRow = {
  row: number;
  house: string;
  name: string;
  email: string;
  action: "create" | "update" | "skip";
  kind: ImportRowKind;
  issues: { column: string; message: string }[];
};

// ---- ADM-06 ----
export type CorrectionStatus = "open" | "approved" | "rejected";
export type Correction = {
  id: string;
  householdId: string;
  house: string;
  requestedBy: { id: string; name: string };
  fieldLabel: string;
  current?: string;
  requested?: string;
  note?: string;
  concernsChild: boolean;
  status: CorrectionStatus;
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
  reason?: string;
  version: number;
};

// ---- ADM-07 ----
export type Branding = {
  brandColor: string | null;
  effectiveColor: string;
  logoUrl?: string;
  initials: string;
  campName: string;
  version: number;
};
export type BrandingInput = { brandColor: string | null; logoUploadId?: string | null; removeLogo?: boolean };
export type BrandingResult = Branding & { adjustedBrandColor?: string; contrastRatio: number };

// ---- ADM-08, ADM-11 ----
export type ArticleType = "about" | "contacts" | "faqs" | "rules" | "local_resources" | "policy";
export type ContentStatus = "draft" | "published" | "archived";
export type AdminArticle = {
  id: string;
  slug: string;
  title: string;
  type: ArticleType;
  categoryId?: string;
  audience: string;
  status: ContentStatus;
  updatedAt: string;
  updatedBy: string;
  revision: number;
  revisedOn?: string;
  hasUnpublishedChanges: boolean;
  version: number;
};
/** ADM-08 article editor (ADM-22 and ADM-23 fold into it). The body is plain text: blank lines split paragraphs, "## " starts a heading, "- " a list item. */
export type ArticleInput = {
  type: ArticleType;
  title: string;
  summary: string;
  body: string;
  audience: "everyone" | "staff";
  categoryId?: string;
};
export type ArticleDraft = ArticleInput & { id: string; slug: string; version: number };
export type PolicyRevision = { revision: number; revisedOn: string; note: string; publishedBy: string };
export type PolicyCategory = { id: string; name: string; custom: boolean };
export type SchoolKind = "calendar" | "notice" | "activity" | "document";
export type SchoolItem = {
  id: string;
  kind: SchoolKind;
  title: string;
  details?: string;
  start?: string;
  end?: string;
  holiday?: boolean;
  audience: string[];
  status: ContentStatus;
  attachmentName?: string;
  updatedAt: string;
  version: number;
};
export type SchoolItemInput = {
  kind: SchoolKind;
  title: string;
  details?: string;
  start?: string;
  end?: string;
  holiday?: boolean;
  audience: string[];
  attachmentName?: string;
};

// ---- ADM-10 ----
export type AdminCommittee = {
  id: string;
  name: string;
  parent?: string;
  visibility: "public" | "private";
  chair?: string;
  members: number;
  budget?: Money;
  status: "active" | "inactive" | "archived";
  version: number;
};

// ---- ADM-12 ----
export type MatrixPermission = { key: string; label: string; sensitive: boolean };
export type PermissionMatrix = {
  roles: { key: RoleKey; label: string; people: number }[];
  groups: { area: string; permissions: MatrixPermission[] }[];
  grants: Record<string, string[]>;
  locked: { role: string; key: string; reason: string }[];
  version: number;
};

// ---- ADM-16 ----
export type ListingStatus = "pending" | "verified" | "rejected" | "suspended";
export type StaffListing = {
  id: string;
  name: string;
  services: string[];
  languages: string[];
  availability: string;
  experience: string;
  submittedBy?: string;
  documents: { id: string; name: string; kind: "image" | "pdf"; url: string }[];
  submittedAt: string;
  status: ListingStatus;
  history: { at: string; by: string; action: string; reason?: string }[];
  version: number;
};

// ---- ADM-18 ----
export type ExportKind = "full" | "residents" | "directory" | "committees" | "events" | "finance" | "bus" | "audit_log";
export type ExportStatus = "queued" | "running" | "ready" | "failed" | "expired";
export type ExportJob = {
  id: string;
  kind: ExportKind;
  format: "csv" | "json";
  from?: string;
  to?: string;
  requestedBy: string;
  requestedAt: string;
  status: ExportStatus;
  sizeBytes?: number;
  availableUntil?: string;
};
export type ExportInput = { kind: ExportKind; format: "csv" | "json"; from?: string; to?: string };

// ---- ADM-19 ----
export type AuditCategory =
  | "people"
  | "roles"
  | "delegations"
  | "content"
  | "map"
  | "finance"
  | "bus"
  | "facilities"
  | "moderation"
  | "security"
  | "settings"
  | "billing";
export type AuditRecord = {
  id: string;
  at: string;
  actor: { name: string; roleLabel: string };
  category: AuditCategory;
  action: string;
  target: { type: string; id: string; label: string; href?: string };
  reason?: string;
  before?: Record<string, string>;
  after?: Record<string, string>;
  reversalOf?: string;
  requestId: string;
};
export type AuditQuery = {
  from?: string;
  to?: string;
  category?: string;
  actor?: string;
  targetType?: string;
  targetId?: string;
  page?: number;
};

// ---- ADM-20 ----
export type SecuritySettings = {
  idleTimeout: string;
  maxSession: string;
  inviteExpiryDays: string;
  codeExpiryDays: string;
  version: number;
};
export type SsoSettings = {
  status: "not_set_up" | "testing" | "active";
  protocol?: "saml" | "oidc";
  metadataUrl?: string;
  clientId?: string;
  secretSaved: boolean;
  domains: string[];
  enforce: boolean;
  lastTest?: { ok: boolean; at: string; message: string };
  version: number;
};
export type SsoInput = {
  protocol: "saml" | "oidc";
  metadataUrl: string;
  clientId?: string;
  clientSecret?: string;
  domains: string[];
  enforce: boolean;
};

// ---- ADM-21 ----
export type CampSettings = {
  name: string;
  description: string;
  contactEmail: string;
  address: string;
  timeZone: string;
  currency: string;
  currencyLocked: boolean;
  locale: string;
  fiscalYearStartMonth: number;
  plan: PlanKey;
  features: { key: FeatureKey; label: string; inPlan: boolean; enabled: boolean; plan: PlanKey }[];
  version: number;
};
export type CampSettingsInput = Omit<CampSettings, "currencyLocked" | "plan" | "features" | "version"> & { disabledFeatures: FeatureKey[] };

// ---------------------------------------------------------------- ADM-24 consolidated report (Enterprise)

export type ConsolidatedCampRow = {
  campId: string;
  name: string;
  slug: string;
  currency: string;
  residents: number;
  households: number;
  adults: number;
  children: number;
  eventsUpcoming: number;
  eventsLast90: number;
  budgetAllocatedMinor: number;
  budgetCommittedMinor: number;
  budgetActualMinor: number;
  /** Allocated − committed − actual. */
  budgetAvailableMinor: number;
  maintenanceOpen: number;
  maintenanceCompleted90: number;
  busSeats: number;
  busRiders: number;
  /** Whole percent, riders / seats. */
  busOccupancyPct: number;
};

export type ConsolidatedReport = {
  generatedAt: string;
  /** Every camp this operator can report on (for the filter). */
  available: { campId: string; name: string }[];
  /** The camps in this report (after the filter). */
  camps: ConsolidatedCampRow[];
  /** One currency when every selected camp shares it; otherwise money totals are not added up. */
  totalsCurrency: string | null;
  /** Month keys (YYYY-MM), oldest first, with per-camp series in `camps` order. */
  months: string[];
  eventsByMonth: number[][];
  maintenanceByMonth: number[][];
};
