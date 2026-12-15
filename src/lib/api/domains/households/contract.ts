// Standalone HomeConnect contract (docs/api-contract.md § Standalone HomeConnect). Every household-scoped method
// returns 404 to anyone who isn't a family member of that household (same answer whether it exists or not), 403 when
// the caller's family role lacks the permission, and 423 plan_locked when the plan lacks the feature.
// `key` is the Idempotency-Key; `version` the record's version (If-Match).
import type { Session } from "../../contract";
import type { Invoice } from "../billing/types";
import type {
  CheckoutInput,
  CreateHouseholdInput,
  FamilyMember,
  FamilyRole,
  Household,
  HouseholdBilling,
  HouseholdListItem,
  HouseholdPermission,
  HouseholdStaff,
  HouseholdTask,
  HouseholdSubscription,
  MemberInput,
  Property,
  PropertyInput,
  RolePermissions,
  StaffInviteInput,
  StaffLoginInviteInput,
  StaffDocumentInput,
  StaffMessage,
  StaffPatch,
  StaffSelfProfile,
  StaffThread,
  StaffWorkplace,
  UpgradePreview,
} from "./types";

export interface HouseholdsApi {
  // GET /me/households (standalone and camp Lite households the caller belongs to)
  myHouseholds(session: Session): Promise<HouseholdListItem[]>;
  // POST /households (the caller becomes the owner; starts with no plan until checkout or trial)
  createHousehold(session: Session, input: CreateHouseholdInput, key: string): Promise<Household>;
  // GET /households/{householdId}
  household(session: Session, householdId: string): Promise<Household>;

  // GET /households/{id}/members · POST · PATCH /members/{personId} { role } · DELETE
  householdMembers(session: Session, householdId: string): Promise<FamilyMember[]>;
  addHouseholdMember(session: Session, householdId: string, input: MemberInput, key: string): Promise<FamilyMember>;
  setHouseholdMemberRole(session: Session, householdId: string, personId: string, role: FamilyRole, version: number): Promise<FamilyMember>;
  // GET /households/{id}/roles · PUT /households/{id}/roles/{role} (owner only; 423 without hc.roles)
  rolePermissions(session: Session, householdId: string): Promise<RolePermissions[]>;
  setRolePermissions(session: Session, householdId: string, role: Exclude<FamilyRole, "owner">, permissions: HouseholdPermission[]): Promise<RolePermissions>;

  // GET /households/{id}/properties · POST (423 hc.multi_property / 409 property_limit) · PUT /{propertyId}/staff
  properties(session: Session, householdId: string): Promise<Property[]>;
  addProperty(session: Session, householdId: string, input: PropertyInput, key: string): Promise<Property>;
  // GET /households/{id}/tasks?property= · PATCH /households/{id}/tasks/{taskId} { propertyId }
  householdTasks(session: Session, householdId: string, query: { propertyId?: string }): Promise<HouseholdTask[]>;
  assignTaskProperty(session: Session, householdId: string, taskId: string, propertyId: string, version: number): Promise<HouseholdTask>;

  // GET /households/{id}/staff · GET /{staffId} · POST (invite; 409 staff_limit) · PATCH /{staffId}
  householdStaff(session: Session, householdId: string): Promise<HouseholdStaff[]>;
  householdStaffMember(session: Session, householdId: string, staffId: string): Promise<HouseholdStaff>;
  inviteHouseholdStaff(session: Session, householdId: string, input: StaffInviteInput, key: string): Promise<HouseholdStaff>;
  updateHouseholdStaff(session: Session, householdId: string, staffId: string, patch: StaffPatch, version: number): Promise<HouseholdStaff>;
  // POST /households/{id}/staff/{staffId}/login-invite (send or resend the staff login invitation; 409 already_active)
  inviteStaffLogin(session: Session, householdId: string, staffId: string, input: StaffLoginInviteInput, key: string): Promise<HouseholdStaff>;
  // POST /households/{id}/staff/{staffId}/documents (multipart in real mode) · DELETE /documents/{documentId}
  // 423 without hc.staff_documents; files up to 10 MB (PDF, Word or photo).
  addStaffDocument(session: Session, householdId: string, staffId: string, input: StaffDocumentInput, key: string): Promise<HouseholdStaff>;
  removeStaffDocument(session: Session, householdId: string, staffId: string, documentId: string, version: number): Promise<HouseholdStaff>;
  // GET /households/{id}/staff/{staffId}/messages · POST
  staffMessages(session: Session, householdId: string, staffId: string): Promise<StaffMessage[]>;
  sendStaffMessage(session: Session, householdId: string, staffId: string, body: string, key: string): Promise<StaffMessage>;

  // GET /households/{id}/billing · GET /billing/invoices
  householdBilling(session: Session, householdId: string): Promise<HouseholdBilling>;
  householdInvoices(session: Session, householdId: string): Promise<Invoice[]>;
  // POST /households/{id}/billing/checkout → the provider's hosted page (trial starts without a card)
  householdCheckout(session: Session, householdId: string, input: CheckoutInput): Promise<{ url?: string; subscription?: HouseholdSubscription }>;
  // POST /households/{id}/billing/checkout/complete (mock only: the provider's webhook in real mode)
  completeHouseholdCheckout(session: Session, householdId: string, sessionId: string, outcome: "success" | "cancel"): Promise<HouseholdSubscription>;

  // GET /households/{id}/upgrade (Lite → full preview) · POST /households/{id}/upgrade
  upgradePreview(session: Session, householdId: string): Promise<UpgradePreview>;
  upgradeHousehold(session: Session, householdId: string, input: CheckoutInput, key: string): Promise<{ url?: string; household: Household }>;

  // Staff workspace (Batch 4): the caller is a staff member signed in with their staff login, not a family member.
  // GET /me/staff-workplaces (every household the account works for, ended ones included)
  myStaffWorkplaces(session: Session): Promise<StaffWorkplace[]>;
  // GET /households/{id}/me/staff-profile · GET /households/{id}/me/messages · POST (404 if the account doesn't work there;
  // 403 once the employment has ended). Messages go only to family members whose role includes staff.message.
  staffSelfProfile(session: Session, householdId: string): Promise<StaffSelfProfile>;
  staffSelfMessages(session: Session, householdId: string): Promise<StaffThread>;
  sendStaffSelfMessage(session: Session, householdId: string, body: string, key: string): Promise<StaffMessage>;
}
