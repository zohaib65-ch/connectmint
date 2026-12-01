// Setup wizard (SET-01..05) and resident onboarding (ONB-01..04) types. They mirror docs/api-contract.md
// § Auth and onboarding plus the shared admin endpoints the wizard reuses (branding, invitations, codes).

import type { FeatureKey, PlanKey } from "@/lib/entitlements/plans";
import type { Money } from "@/lib/format/money";

export type BillingCycle = "monthly" | "annual";

export type Plan = {
  key: PlanKey;
  name: string;
  description: string;
  highlights: string[];
  features: FeatureKey[];
  prices: { cycle: BillingCycle; amount: Money }[];
  trialDays: number;
  selfServe: boolean;
  contactUrl?: string;
};

export type SlugAvailability = { slug: string; available: boolean; suggestion?: string };

export type CreateCampInput = {
  name: string;
  slug: string;
  timeZone: string;
  currency: string;
  locale: string;
  planKey: PlanKey;
  billingCycle: BillingCycle;
  firstAdminEmail?: string;
};

export type CreatedCamp = { campId: string; slug: string; status: "draft"; trialEndsAt: string };

export type SetupStepKey = "brand" | "structure" | "invite";
export type SetupStepStatus = "not_started" | "complete" | "skipped";

export type FacilityType = "pool" | "hall" | "court" | "gym" | "playground" | "meeting_room" | "other";
export type SetupFacility = { id: string; name: string; type: FacilityType; capacity: number; status: "inactive" | "active" };

export type CommitteeType = "social" | "children" | "youth" | "welcome" | "sports" | "cultural" | "facilities" | "other";
export type PlannedCommittee = { name: string; type: CommitteeType; visibility: "public" | "private" };

export type PolicyCategory = "community_rules" | "safety" | "facilities" | "privacy" | "pets_parking" | "other" | "custom";
export type SetupPolicy = { id: string; title: string; category: PolicyCategory; effectiveDate: string; status: "draft" };

export type SetupRequirement = { key: string; label: string; met: boolean; required: boolean; href: string; reason: string };

export type SetupState = {
  campId: string;
  campName: string;
  slug: string;
  plan: PlanKey;
  trialEndsAt: string;
  status: "draft" | "published";
  publishedAt?: string;
  steps: Record<SetupStepKey, SetupStepStatus>;
  requirements: SetupRequirement[];
  counts: { facilities: number; plannedCommittees: number; policies: number; invitationsHeld: number; enrollmentCodes: number };
  structure: {
    facilities: SetupFacility[];
    plannedCommittees: PlannedCommittee[];
    policies: SetupPolicy[];
    schoolConfigured: boolean;
    financeConfigured: boolean;
  };
  version: number;
};

export type CampProfile = {
  displayName: string;
  tagline: string;
  about?: string;
  welcomeMessage?: string;
  contactEmail: string;
  contactPhone?: string;
  address?: string;
  version: number;
};

export type CampProfileInput = Omit<CampProfile, "version">;

export type SetupBranding = { brandColor: string; adjustedBrandColor: string; logoUrl?: string; version: number };

export type SchoolEntry = { id?: string; name: string; gradeFrom: string; gradeTo: string; contactEmail?: string; website?: string };
export type SchoolProfile = { schools: SchoolEntry[]; term?: { startDate: string; endDate: string }; version: number };

export type FinanceSettings = {
  prohibitSelfApproval: boolean;
  requireReceipts: boolean;
  fiscalYear?: { startDate: string; endDate: string };
  version: number;
};

export type InvitationStatus = "held" | "sent" | "accepted" | "expired" | "revoked";
export type Invitation = {
  id: string;
  email: string;
  role: string;
  roleLabel: string;
  houseNumber?: string;
  status: InvitationStatus;
  createdAt: string;
};
export type InvitationPage = { items: Invitation[]; total: number; page: number; pageSize: number };
export type InviteResult = {
  created: Invitation[];
  skipped: { email: string; code: "already_member" | "already_invited" | "invalid_email" }[];
};

export type EnrollmentCodeStatus = "held" | "active" | "revoked" | "expired";
export type EnrollmentCode = {
  id: string;
  label: string;
  code: string;
  uses: number;
  maxUses?: number;
  expiresAt: string;
  status: EnrollmentCodeStatus;
  joinUrl: string;
  qrImageUrl: string;
  requireAdminVerification: boolean;
};

export type AssignableRole = { key: string; label: string; description: string; scopeType: "camp" | "household" };

export type PublishResult = { status: "published"; publishedAt: string; invitationsSent: number; codesActivated: number };

// Onboarding

export type OnboardingStepKey = "household" | "privacy" | "interests";
export type OnboardingStepStatus = "pending" | "complete" | "skipped";
export type OnboardingState = {
  steps: Record<OnboardingStepKey, OnboardingStepStatus>;
  required: OnboardingStepKey[];
  completedAt?: string;
};

export type MyHousehold = {
  id: string;
  houseNumber: string;
  membershipStatus: "active" | "pending_verification";
  members: { personId: string; name: string; avatarUrl?: string; isGuardian: boolean; isMe: boolean }[];
  hasChildren: boolean;
  confirmedAt?: string;
  version: number;
};

export type CorrectionField = "house_number" | "adult_name" | "phone" | "membership_status" | "add_member" | "remove_member" | "other";
export type HouseholdCorrection = {
  id: string;
  field: CorrectionField;
  memberId?: string;
  requestedValue?: string;
  note?: string;
  status: "open" | "approved" | "rejected" | "withdrawn";
  createdAt: string;
};

export type WelcomeChecklistItem = {
  key: string;
  label: string;
  description: string;
  href: string;
  done: boolean;
  doneAt?: string;
  manual: boolean;
};
export type WelcomeChecklist = { items: WelcomeChecklistItem[]; doneCount: number; total: number; dismissed: boolean };
