import type { Session } from "../../contract";
import type { Headcount } from "../../types";
import type {
  AdminArticle,
  ArticleDraft,
  ArticleInput,
  AdminAuditView,
  AdminCommittee,
  AdminHousehold,
  AdminListQuery,
  AdminOverview,
  ConsolidatedReport,
  AdminResident,
  AdminUser,
  AdminUserQuery,
  AssignableRole,
  AuditQuery,
  AuditRecord,
  Branding,
  BrandingInput,
  BrandingResult,
  CampSettings,
  CampSettingsInput,
  ChildrenView,
  CodeInput,
  ContentStatus,
  Correction,
  CorrectionStatus,
  EnrollmentCode,
  ExportInput,
  ExportJob,
  HouseholdDetail,
  ImportJob,
  ImportMode,
  ImportRow,
  ImportRowKind,
  Invitation,
  InvitationStatus,
  InviteInput,
  InviteResult,
  ListingStatus,
  Page,
  PermissionMatrix,
  PolicyCategory,
  PolicyRevision,
  ResidentInput,
  SchoolItem,
  SchoolItemInput,
  SecuritySettings,
  SsoInput,
  SsoSettings,
  StaffListing,
} from "./types";
import type { RoleKey } from "../../types";

/** Camp admin endpoints (docs/api-contract.md § Admin). Every path is camp-scoped; another camp's id answers 404. */
export interface AdminApi {
  adminOverview(session: Session, campId: string): Promise<AdminOverview>;
  adminHeadcount(session: Session, campId: string): Promise<Headcount>;

  adminUsers(session: Session, campId: string, query: AdminUserQuery): Promise<Page<AdminUser>>;
  adminUser(session: Session, campId: string, userId: string): Promise<AdminUser>;
  assignableRoles(session: Session, campId: string): Promise<AssignableRole[]>;
  saveUserRoles(session: Session, campId: string, userId: string, roles: RoleKey[], version: number): Promise<AdminUser>;
  suspendUser(session: Session, campId: string, userId: string, reason: string): Promise<AdminUser>;
  restoreUser(session: Session, campId: string, userId: string): Promise<AdminUser>;

  invitations(session: Session, campId: string, query: { status?: InvitationStatus; q?: string; page?: number }): Promise<Page<Invitation>>;
  sendInvitations(session: Session, campId: string, input: InviteInput): Promise<InviteResult>;
  resendInvitation(session: Session, campId: string, invitationId: string): Promise<Invitation>;
  revokeInvitation(session: Session, campId: string, invitationId: string): Promise<Invitation>;
  enrollmentCodes(session: Session, campId: string): Promise<EnrollmentCode[]>;
  createEnrollmentCode(session: Session, campId: string, input: CodeInput): Promise<EnrollmentCode>;
  revokeEnrollmentCode(session: Session, campId: string, codeId: string): Promise<EnrollmentCode>;

  adminHouseholds(session: Session, campId: string, query: AdminListQuery): Promise<Page<AdminHousehold>>;
  adminHousehold(session: Session, campId: string, householdId: string): Promise<HouseholdDetail>;
  householdChildren(session: Session, campId: string, householdId: string): Promise<ChildrenView>;
  addHousehold(session: Session, campId: string, houseNumber: string): Promise<AdminHousehold>;
  setPrimaryContact(session: Session, campId: string, householdId: string, residentId: string, version: number): Promise<AdminHousehold>;
  verifyHousehold(session: Session, campId: string, householdId: string): Promise<AdminHousehold>;
  moveHousehold(session: Session, campId: string, householdId: string, houseNumber: string, effectiveOn: string): Promise<AdminHousehold>;
  deactivateHousehold(session: Session, campId: string, householdId: string, reason: string, effectiveOn: string): Promise<AdminHousehold>;
  reactivateHousehold(session: Session, campId: string, householdId: string): Promise<AdminHousehold>;
  adminResidents(session: Session, campId: string, query: AdminListQuery): Promise<Page<AdminResident>>;
  addResident(session: Session, campId: string, input: ResidentInput): Promise<{ resident: AdminResident; invited: boolean }>;
  updateResident(
    session: Session,
    campId: string,
    residentId: string,
    input: Omit<ResidentInput, "householdId" | "sendInvite">,
    version: number,
  ): Promise<AdminResident>;
  verifyResident(session: Session, campId: string, residentId: string): Promise<AdminResident>;
  moveResident(session: Session, campId: string, residentId: string, householdId: string, effectiveOn: string): Promise<AdminResident>;
  deactivateResident(session: Session, campId: string, residentId: string, reason: string, effectiveOn: string): Promise<AdminResident>;
  reactivateResident(session: Session, campId: string, residentId: string): Promise<AdminResident>;

  residentImports(session: Session, campId: string): Promise<ImportJob[]>;
  startResidentImport(
    session: Session,
    campId: string,
    input: { uploadId: string; fileName: string; mode: ImportMode },
  ): Promise<ImportJob>;
  residentImport(session: Session, campId: string, importId: string): Promise<ImportJob>;
  residentImportRows(
    session: Session,
    campId: string,
    importId: string,
    filter: ImportRowKind | "all",
    page: number,
  ): Promise<Page<ImportRow>>;
  commitResidentImport(
    session: Session,
    campId: string,
    importId: string,
    input: { skipErrors: boolean; sendInvites: boolean },
    version: number,
  ): Promise<ImportJob>;
  cancelResidentImport(session: Session, campId: string, importId: string): Promise<void>;

  corrections(session: Session, campId: string, query: { status: CorrectionStatus; page?: number }): Promise<Page<Correction>>;
  approveCorrection(session: Session, campId: string, correctionId: string, note: string | undefined, version: number): Promise<Correction>;
  rejectCorrection(session: Session, campId: string, correctionId: string, reason: string, version: number): Promise<Correction>;

  branding(session: Session, campId: string): Promise<Branding>;
  saveBranding(session: Session, campId: string, input: BrandingInput, version: number): Promise<BrandingResult>;

  adminArticles(
    session: Session,
    campId: string,
    query: { type?: string; status?: ContentStatus; q?: string; policies?: boolean; categoryId?: string; page?: number },
  ): Promise<Page<AdminArticle>>;
  publishArticle(
    session: Session,
    campId: string,
    articleId: string,
    input: { note?: string; revisedOn?: string },
    version: number,
  ): Promise<AdminArticle>;
  unpublishArticle(session: Session, campId: string, articleId: string, version: number): Promise<AdminArticle>;
  archiveArticle(session: Session, campId: string, articleId: string, version: number): Promise<AdminArticle>;
  articleRevisions(session: Session, campId: string, articleId: string): Promise<PolicyRevision[]>;
  // GET/POST/PATCH /camps/{campId}/admin/guide/articles[/{articleId}] (403 out_of_scope; 412; 422 slug_taken, type_locked)
  adminArticle(session: Session, campId: string, articleId: string): Promise<ArticleDraft>;
  createArticle(session: Session, campId: string, input: ArticleInput): Promise<AdminArticle>;
  updateArticle(session: Session, campId: string, articleId: string, input: ArticleInput, version: number): Promise<AdminArticle>;
  policyCategories(session: Session, campId: string): Promise<PolicyCategory[]>;
  addPolicyCategory(session: Session, campId: string, name: string): Promise<PolicyCategory>;
  renamePolicyCategory(session: Session, campId: string, categoryId: string, name: string): Promise<PolicyCategory>;
  schoolItems(session: Session, campId: string, query: { kind?: string; status?: ContentStatus; page?: number }): Promise<Page<SchoolItem>>;
  schoolAudiences(session: Session, campId: string): Promise<{ id: string; label: string }[]>;
  createSchoolItem(session: Session, campId: string, input: SchoolItemInput): Promise<SchoolItem>;
  updateSchoolItem(session: Session, campId: string, itemId: string, input: SchoolItemInput, version: number): Promise<SchoolItem>;
  publishSchoolItem(session: Session, campId: string, itemId: string, version: number): Promise<SchoolItem>;
  archiveSchoolItem(session: Session, campId: string, itemId: string, version: number): Promise<SchoolItem>;

  adminCommittees(
    session: Session,
    campId: string,
    query: { status?: string; visibility?: string; q?: string; page?: number },
  ): Promise<Page<AdminCommittee>>;
  archiveCommittee(session: Session, campId: string, committeeId: string, reason: string): Promise<AdminCommittee>;
  restoreCommittee(session: Session, campId: string, committeeId: string): Promise<AdminCommittee>;

  permissionMatrix(session: Session, campId: string): Promise<PermissionMatrix>;
  savePermissionMatrix(session: Session, campId: string, grants: Record<string, string[]>, version: number): Promise<PermissionMatrix>;

  staffListings(session: Session, campId: string, query: { status: ListingStatus; q?: string; page?: number }): Promise<Page<StaffListing>>;
  staffListing(session: Session, campId: string, listingId: string): Promise<StaffListing>;
  decideStaffListing(
    session: Session,
    campId: string,
    listingId: string,
    decision: "verify" | "reject" | "suspend" | "reinstate",
    input: { note?: string; reason?: string },
    version: number,
  ): Promise<StaffListing>;

  exports(session: Session, campId: string, query: { status?: string; kind?: string; page?: number }): Promise<Page<ExportJob>>;
  requestExport(session: Session, campId: string, input: ExportInput & { filters?: Record<string, string> }): Promise<ExportJob>;
  exportDownload(session: Session, campId: string, exportId: string): Promise<{ url: string; expiresAt: string }>;

  auditLog(session: Session, campId: string, query: AuditQuery): Promise<Page<AuditRecord>>;
  auditEntry(session: Session, campId: string, entryId: string): Promise<AuditRecord>;
  householdHistory(session: Session, campId: string, householdId: string): Promise<AdminAuditView[]>;

  securitySettings(session: Session, campId: string): Promise<SecuritySettings>;
  saveSecuritySettings(
    session: Session,
    campId: string,
    input: Omit<SecuritySettings, "version">,
    version: number,
  ): Promise<SecuritySettings>;
  signOutAll(session: Session, campId: string, reason: string): Promise<{ signedOut: number }>;
  ssoSettings(session: Session, campId: string): Promise<SsoSettings>;
  saveSsoSettings(session: Session, campId: string, input: SsoInput, version: number): Promise<SsoSettings>;
  testSso(session: Session, campId: string): Promise<SsoSettings>;

  campSettings(session: Session, campId: string): Promise<CampSettings>;
  saveCampSettings(session: Session, campId: string, input: CampSettingsInput, version: number): Promise<CampSettings>;

  /** ADM-24 (Enterprise): figures across every camp the caller administers. `camps` is a comma-separated filter. */
  consolidatedReport(session: Session, campId: string, query: { camps?: string }): Promise<ConsolidatedReport>;
  exportConsolidated(session: Session, campId: string, query: { camps?: string }): Promise<{ csv: string; fileName: string }>;
}
