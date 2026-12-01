// Setup domain contract: camp setup wizard (SET-01..05) and resident onboarding (ONB-01..04).
// Methods prefixed `setup` wrap endpoints the admin, facilities, school and finance modules also own; they are kept
// here until those domains land and can then be merged into them unchanged (same method, same path).
import type { Session } from "../../contract";
import type {
  AssignableRole,
  BillingCycle,
  CampProfile,
  CampProfileInput,
  CorrectionField,
  CreateCampInput,
  CreatedCamp,
  EnrollmentCode,
  FacilityType,
  FinanceSettings,
  HouseholdCorrection,
  InvitationPage,
  InvitationStatus,
  InviteResult,
  MyHousehold,
  OnboardingState,
  OnboardingStepKey,
  Plan,
  PlannedCommittee,
  PolicyCategory,
  PublishResult,
  SchoolProfile,
  SetupBranding,
  SetupFacility,
  SetupPolicy,
  SetupState,
  SetupStepKey,
  SlugAvailability,
  WelcomeChecklist,
} from "./types";

export type { BillingCycle };

export interface SetupApi {
  // GET /plans
  plans(session: Session): Promise<Plan[]>;
  // GET /camps/slug-availability?slug= (422 invalid_slug)
  slugAvailability(session: Session, slug: string): Promise<SlugAvailability>;
  // POST /camps (403 not_verified, camp_limit_reached; 409 slug_taken with suggestion; 422 plan_not_self_serve)
  createCamp(session: Session, input: CreateCampInput): Promise<CreatedCamp>;

  // GET /camps/{campId}/setup (403 for non-admins)
  setupState(session: Session, campId: string): Promise<SetupState>;
  // PATCH /camps/{campId}/setup (If-Match; 412)
  updateSetupStep(
    session: Session,
    campId: string,
    input: { step: SetupStepKey; status: "complete" | "skipped" },
    ifMatch: number,
  ): Promise<SetupState>;
  // PUT /camps/{campId}/setup/planned-committees (If-Match; 412; 422 duplicate_name; max 20)
  updatePlannedCommittees(session: Session, campId: string, items: PlannedCommittee[], ifMatch: number): Promise<SetupState>;
  // POST /camps/{campId}/setup/publish (Idempotency-Key; 409 setup_incomplete, already_published; 423 tenant_suspended)
  publishCamp(session: Session, campId: string, idempotencyKey: string): Promise<PublishResult>;

  // GET /camps/{campId} (the `profile` field)
  campProfile(session: Session, campId: string): Promise<CampProfile>;
  // PATCH /camps/{campId}/profile (If-Match; 412)
  updateCampProfile(session: Session, campId: string, input: CampProfileInput, ifMatch: number): Promise<CampProfile>;
  // GET /camps/{campId}/branding (shared with ADM-07)
  setupBranding(session: Session, campId: string): Promise<SetupBranding>;
  // PUT /camps/{campId}/branding (If-Match; 412; 422 type_not_allowed, upload_rejected)
  setupUpdateBranding(
    session: Session,
    campId: string,
    input: { logoUploadId?: string; removeLogo?: boolean; brandColor: string },
    ifMatch: number,
  ): Promise<SetupBranding>;

  // POST /camps/{campId}/facilities (Plus; 409 name_taken; 423 plan_locked) — starts inactive
  setupAddFacility(session: Session, campId: string, input: { name: string; type: FacilityType; capacity: number }): Promise<SetupFacility>;
  // POST /camps/{campId}/policies (status draft; 423 plan_locked for custom below Enterprise)
  setupAddPolicy(
    session: Session,
    campId: string,
    input: { title: string; category: PolicyCategory; body: string; effectiveDate: string },
  ): Promise<SetupPolicy>;
  // GET/PATCH /camps/{campId}/school (Plus; If-Match; 412; 423)
  setupSchool(session: Session, campId: string): Promise<SchoolProfile>;
  setupUpdateSchool(session: Session, campId: string, input: Omit<SchoolProfile, "version">, ifMatch: number): Promise<SchoolProfile>;
  // GET/PATCH /camps/{campId}/finance/settings (Plus; If-Match; 412; 423)
  setupFinanceSettings(session: Session, campId: string): Promise<FinanceSettings>;
  setupUpdateFinanceSettings(
    session: Session,
    campId: string,
    input: { prohibitSelfApproval: boolean; requireReceipts: boolean },
    ifMatch: number,
  ): Promise<FinanceSettings>;
  // POST /camps/{campId}/finance/fiscal-years (first year only; 409 fiscal_year_exists)
  setupCreateFiscalYear(session: Session, campId: string, input: { startDate: string; endDate: string }): Promise<FinanceSettings>;

  // GET /camps/{campId}/roles?assignable=true
  setupAssignableRoles(session: Session, campId: string): Promise<AssignableRole[]>;
  // GET /camps/{campId}/invitations?status&page
  setupInvitations(session: Session, campId: string, query: { status?: InvitationStatus; page?: number }): Promise<InvitationPage>;
  // POST /camps/{campId}/invitations (held while draft, except camp admins; 422 house_not_found)
  setupInvite(
    session: Session,
    campId: string,
    input: { invites: { email: string; role: string; houseNumber?: string }[]; message?: string },
  ): Promise<InviteResult>;
  // POST /camps/{campId}/invitations/{invitationId}/revoke (409 invitation_used)
  setupRevokeInvitation(session: Session, campId: string, invitationId: string): Promise<void>;
  // GET /camps/{campId}/enrollment-codes
  setupEnrollmentCodes(session: Session, campId: string): Promise<EnrollmentCode[]>;
  // POST /camps/{campId}/enrollment-codes (held while draft)
  setupCreateEnrollmentCode(
    session: Session,
    campId: string,
    input: { label: string; maxUses?: number; expiresAt: string; requireAdminVerification: boolean },
  ): Promise<EnrollmentCode>;
  // POST /camps/{campId}/enrollment-codes/{codeId}/revoke (409 conflict when already revoked)
  setupRevokeEnrollmentCode(session: Session, campId: string, codeId: string): Promise<void>;

  // GET/PATCH /camps/{campId}/me/onboarding (403 for members without a household; 422 step_required)
  onboardingState(session: Session, campId: string): Promise<OnboardingState>;
  updateOnboardingStep(
    session: Session,
    campId: string,
    input: { step: OnboardingStepKey; status: "complete" | "skipped" },
  ): Promise<OnboardingState>;
  // GET /camps/{campId}/me/household (404 no household; shared with ACC-05)
  onboardingHousehold(session: Session, campId: string): Promise<MyHousehold>;
  // POST /camps/{campId}/me/household/confirm (412 when version is stale)
  confirmHousehold(session: Session, campId: string, version: number): Promise<{ confirmedAt: string }>;
  // GET/POST /camps/{campId}/me/household/corrections (shared with ACC-05; 409 duplicate)
  onboardingCorrections(session: Session, campId: string): Promise<HouseholdCorrection[]>;
  onboardingRequestCorrection(
    session: Session,
    campId: string,
    input: { field: CorrectionField; memberId?: string; requestedValue?: string; note?: string },
  ): Promise<HouseholdCorrection>;
  // GET /camps/{campId}/me/welcome-checklist
  welcomeChecklist(session: Session, campId: string): Promise<WelcomeChecklist>;
  // POST /camps/{campId}/me/welcome-checklist/{itemKey}/complete (409 not_manual)
  completeWelcomeItem(session: Session, campId: string, itemKey: string): Promise<WelcomeChecklist>;
  // POST /camps/{campId}/me/welcome-checklist/dismiss
  dismissWelcomeChecklist(session: Session, campId: string): Promise<WelcomeChecklist>;
}
