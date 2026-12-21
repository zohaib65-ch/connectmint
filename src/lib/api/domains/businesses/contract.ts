// Standalone BusinessConnect contract (docs/api-contract.md § BusinessConnect). Every business-scoped method answers
// 404 to anyone who isn't a member of that business (same answer whether it exists or not), 403 when the caller's
// role lacks the permission, 423 plan_locked when the plan lacks the feature, and 423 module_off when the business has
// switched the module off. Managers, employees and contractors only see their own locations' records.
// `key` is the Idempotency-Key; `version` the record's version (If-Match).
import type { Session } from "../../contract";
import type { Invoice } from "../billing/types";
import type {
  AiCenter,
  AiReminderProposal,
  AiSuggestion,
  AiSummary,
  AiTaskProposal,
  BusinessAnalytics,
  BusinessDocument,
  BusinessReminder,
  Certification,
  CertificationInput,
  ComplianceItem,
  ComplianceOverview,
  DirectoryListing,
  DirectoryResults,
  DocumentInput,
  DocumentUpdateInput,
  InventoryItem,
  InventoryItemInput,
  InventoryOverview,
  ListingInput,
  ListingSettings,
  PurchaseInput,
  PurchaseRequest,
  Recognition,
  RecognitionBoard,
  RecognitionInput,
  Redemption,
  ReminderInput,
  StockCountInput,
  StockMoveInput,
  Supplier,
  SupplierInput,
  BookingInput,
  Business,
  BusinessBilling,
  BusinessBooking,
  BusinessCheckoutInput,
  BusinessClient,
  BusinessDashboard,
  BusinessListItem,
  BusinessLocation,
  BusinessMember,
  BusinessMessage,
  BusinessModule,
  ScheduleConflict,
  BusinessPermission,
  BusinessPlanKey,
  BusinessRole,
  BusinessSettingsInput,
  BusinessShift,
  BusinessSubscription,
  BusinessTask,
  BusinessThread,
  BusinessThreadDetail,
  BusinessProject,
  BusinessSchedule,
  CheckInPoster,
  ClockInInput,
  ClockState,
  ClientInput,
  MessageInput,
  PollInput,
  ProjectInput,
  RecurringChecklist,
  RecurringInput,
  ScheduleChange,
  ShiftInput,
  ShiftSwap,
  SwapInput,
  ThreadInput,
  TimeEntry,
  Timesheet,
  ClientInvoice,
  CreateBusinessInput,
  LeaveRequest,
  LocationInput,
  MemberDocument,
  MemberInviteInput,
  MemberPatch,
  PlanChangePreview,
  RoleGrant,
  TaskInput,
  Workspace,
  Appointment,
  AppointmentInput,
  ClientContactInput,
  ClientProfile,
  ContractInput,
  CustomerPortal,
  DigitalForm,
  DispatchBoard,
  DispatchConflict,
  DispatchInput,
  Expense,
  ExpenseInput,
  FollowUp,
  FollowUpInput,
  FormInput,
  Inquiry,
  InquiryInput,
  InvoiceInput,
  JobCheckInInput,
  JobInput,
  JobStatus,
  PaymentInput,
  PayRun,
  Quote,
  QuoteInput,
  RecurringContract,
  Resource,
  ServiceInput,
  ServiceItem,
  ServiceRequest,
  ServiceRequestInput,
  WorkOrder,
} from "./types";

export interface BusinessesApi {
  // GET /me/workspaces (camps, households and businesses for the one identity; each keeps its own role)
  myWorkspaces(session: Session): Promise<Workspace[]>;
  // GET /me/businesses · POST /businesses (the caller becomes owner; a 14-day Business Team trial, no card)
  myBusinesses(session: Session): Promise<BusinessListItem[]>;
  createBusiness(session: Session, input: CreateBusinessInput, key: string): Promise<Business>;
  // GET /businesses/{businessId} (accepts the slug too) · PATCH /businesses/{id} (workspace.manage)
  business(session: Session, businessId: string): Promise<Business>;
  updateBusiness(session: Session, businessId: string, input: BusinessSettingsInput, version: number): Promise<Business>;
  // PUT /businesses/{id}/modules (workspace.manage; 423 when a module isn't in the plan)
  setBusinessModules(session: Session, businessId: string, modules: BusinessModule[], version: number): Promise<Business>;

  // GET /businesses/{id}/dashboard?location= (blocks the role can't see are null)
  businessDashboard(session: Session, businessId: string, locationId: string | null): Promise<BusinessDashboard>;

  // Locations: POST (locations.manage; 409 location_limit) · PATCH /locations/{locationId}
  addLocation(session: Session, businessId: string, input: LocationInput, key: string): Promise<BusinessLocation>;
  updateLocation(session: Session, businessId: string, locationId: string, input: LocationInput, version: number): Promise<BusinessLocation>;

  // Members: GET /members?location= · GET /members/{memberId} · POST (members.manage; 409 member_limit, manager_limit)
  // PATCH /members/{memberId} (members.manage for role; team.manage for the rest)
  businessMembers(session: Session, businessId: string, locationId: string | null): Promise<BusinessMember[]>;
  businessMember(session: Session, businessId: string, memberId: string): Promise<BusinessMember>;
  inviteBusinessMember(session: Session, businessId: string, input: MemberInviteInput, key: string): Promise<BusinessMember>;
  updateBusinessMember(session: Session, businessId: string, memberId: string, patch: MemberPatch, version: number): Promise<BusinessMember>;
  // PUT /members/{memberId}/onboarding/{itemId} { done } · POST /members/{memberId}/training · PATCH …/training/{id}
  setOnboardingItem(session: Session, businessId: string, memberId: string, itemId: string, done: boolean): Promise<BusinessMember>;
  assignTraining(session: Session, businessId: string, memberId: string, input: { course: string; dueOn?: string }, key: string): Promise<BusinessMember>;
  completeTraining(session: Session, businessId: string, memberId: string, trainingId: string): Promise<BusinessMember>;
  // POST /members/{memberId}/documents (file uploaded first with scope "biz:<businessId>") · DELETE …/documents/{id}
  addMemberDocument(session: Session, businessId: string, memberId: string, input: { uploadId: string; name: string; kind: MemberDocument["kind"]; expiresOn?: string }, key: string): Promise<BusinessMember>;
  removeMemberDocument(session: Session, businessId: string, memberId: string, documentId: string): Promise<BusinessMember>;
  // Leave: GET /leave?status= · POST /members/{memberId}/leave (self, or team.manage) · POST /leave/{id}/decision
  businessLeave(session: Session, businessId: string, locationId: string | null): Promise<LeaveRequest[]>;
  requestLeave(session: Session, businessId: string, memberId: string, input: { kind: LeaveRequest["kind"]; from: string; to: string; note?: string }, key: string): Promise<LeaveRequest>;
  decideLeave(session: Session, businessId: string, leaveId: string, decision: "approved" | "declined", version: number): Promise<LeaveRequest>;
  // Performance: POST /members/{memberId}/reviews · POST /members/{memberId}/goals (performance.manage)
  addReview(session: Session, businessId: string, memberId: string, input: { period: string; rating: number; summary: string }, key: string): Promise<BusinessMember>;
  addGoal(session: Session, businessId: string, memberId: string, input: { title: string; dueOn?: string }, key: string): Promise<BusinessMember>;

  // Roles: GET /roles · PUT /roles/{role} (roles.manage + advanced_permissions)
  businessRoles(session: Session, businessId: string): Promise<RoleGrant[]>;
  setBusinessRole(session: Session, businessId: string, role: Exclude<BusinessRole, "owner" | "customer">, permissions: BusinessPermission[]): Promise<RoleGrant>;

  // Shifts (scheduling): GET /shifts?location= (upcoming)
  businessShifts(session: Session, businessId: string, locationId: string | null): Promise<BusinessShift[]>;

  // ---- Scheduling and attendance (Batch 2; module "scheduling", timesheets need "timesheets") ----
  // GET /schedule?from=&to=&location= (schedule.view; staff see their locations' rota, contractors only their own)
  businessSchedule(session: Session, businessId: string, range: { from: string; to: string }, locationId: string | null): Promise<BusinessSchedule>;
  // POST /shifts · PATCH /shifts/{id} · DELETE /shifts/{id} (schedule.manage). 409 shift_conflict { conflicts } when a
  // blocking rule fails (overlap, approved leave, daily/weekly maximum, rest gap, not at the location); the attempt is
  // recorded in the history as "blocked".
  createBusinessShift(session: Session, businessId: string, input: ShiftInput, key: string): Promise<BusinessShift>;
  updateBusinessShift(session: Session, businessId: string, shiftId: string, input: ShiftInput, version: number): Promise<BusinessShift>;
  deleteBusinessShift(session: Session, businessId: string, shiftId: string, version: number): Promise<void>;
  // GET /schedule/check?… : the conflicts a shift would have, without saving (the form shows them as you type)
  checkBusinessShift(session: Session, businessId: string, input: ShiftInput, shiftId?: string): Promise<ScheduleConflict[]>;
  // GET /schedule/history (schedule.manage): approved changes and blocked attempts, newest first
  businessScheduleHistory(session: Session, businessId: string, locationId: string | null): Promise<ScheduleChange[]>;
  // Clock: GET /clock · POST /clock/in { locationId, method, code } (QR: the location's check-in code) · POST /clock/out
  businessClockState(session: Session, businessId: string): Promise<ClockState>;
  businessClockIn(session: Session, businessId: string, input: ClockInInput, key: string): Promise<TimeEntry>;
  businessClockOut(session: Session, businessId: string, entryId: string): Promise<TimeEntry>;
  // GET /locations/{id}/check-in (schedule.manage): the poster with the QR code staff scan to clock in
  businessCheckInPoster(session: Session, businessId: string, locationId: string): Promise<CheckInPoster>;
  // Timesheets: GET /timesheets?week=&location= · POST /timesheets/{id}/submit (own) · POST …/decision (schedule.manage)
  businessTimesheets(session: Session, businessId: string, weekStart: string, locationId: string | null): Promise<Timesheet[]>;
  submitBusinessTimesheet(session: Session, businessId: string, timesheetId: string, version: number): Promise<Timesheet>;
  decideBusinessTimesheet(session: Session, businessId: string, timesheetId: string, decision: "approved" | "rejected", note: string | undefined, version: number): Promise<Timesheet>;
  // Swaps: GET /swaps · POST /swaps (own shift) · POST /swaps/{id}/decision (schedule.manage; 409 when the taker has a
  // blocking conflict) · POST /swaps/{id}/cancel (the requester)
  businessSwaps(session: Session, businessId: string, locationId: string | null): Promise<ShiftSwap[]>;
  requestBusinessSwap(session: Session, businessId: string, input: SwapInput, key: string): Promise<ShiftSwap>;
  decideBusinessSwap(session: Session, businessId: string, swapId: string, decision: "approved" | "declined", note: string | undefined, version: number): Promise<ShiftSwap>;
  cancelBusinessSwap(session: Session, businessId: string, swapId: string, version: number): Promise<ShiftSwap>;

  // Tasks: GET /tasks?location= · POST · PATCH /tasks/{taskId} { status } (a task that needs approval goes to
  // "review" when its assignee finishes it) · POST /tasks/{id}/review { outcome, note } (tasks.manage)
  // PUT /tasks/{id}/checklist/{itemId} { done }
  businessTasks(session: Session, businessId: string, locationId: string | null): Promise<BusinessTask[]>;
  createBusinessTask(session: Session, businessId: string, input: TaskInput, key: string): Promise<BusinessTask>;
  setBusinessTaskStatus(session: Session, businessId: string, taskId: string, status: BusinessTask["status"], version: number): Promise<BusinessTask>;
  reviewBusinessTask(session: Session, businessId: string, taskId: string, outcome: "approved" | "returned", note: string | undefined, version: number): Promise<BusinessTask>;
  setBusinessChecklistItem(session: Session, businessId: string, taskId: string, itemId: string, done: boolean): Promise<BusinessTask>;
  // Projects: GET /projects?location= · POST (tasks.manage) · PATCH /projects/{id} { status }
  businessProjects(session: Session, businessId: string, locationId: string | null): Promise<BusinessProject[]>;
  createBusinessProject(session: Session, businessId: string, input: ProjectInput, key: string): Promise<BusinessProject>;
  setBusinessProjectStatus(session: Session, businessId: string, projectId: string, status: BusinessProject["status"], version: number): Promise<BusinessProject>;
  // Recurring checklists: GET /checklists · POST (tasks.manage) · PATCH /checklists/{id} { active }. Each due date
  // makes a task with the checklist's items, assigned and (optionally) needing approval.
  businessRecurringChecklists(session: Session, businessId: string, locationId: string | null): Promise<RecurringChecklist[]>;
  createBusinessRecurring(session: Session, businessId: string, input: RecurringInput, key: string): Promise<RecurringChecklist>;
  setBusinessRecurringActive(session: Session, businessId: string, checklistId: string, active: boolean, version: number): Promise<RecurringChecklist>;

  // ---- Customers (Batch 3; module "clients") ----
  // Clients: GET /clients?location= · POST (clients.manage) · GET /clients/{id} (profile: contacts, notes, follow-ups,
  // appointments and the full history; quotes need finance.view or bookings.manage, invoices finance.view)
  // PATCH /clients/{id} · POST /clients/{id}/contacts · DELETE /clients/{id}/contacts/{contactId} (not the main one)
  // POST /clients/{id}/notes (anyone who can see the client)
  businessClients(session: Session, businessId: string, locationId: string | null): Promise<BusinessClient[]>;
  createBusinessClient(session: Session, businessId: string, input: ClientInput, key: string): Promise<BusinessClient>;
  businessClient(session: Session, businessId: string, clientId: string): Promise<ClientProfile>;
  updateBusinessClient(session: Session, businessId: string, clientId: string, input: ClientInput, version: number): Promise<BusinessClient>;
  addClientContact(session: Session, businessId: string, clientId: string, input: ClientContactInput): Promise<ClientProfile>;
  removeClientContact(session: Session, businessId: string, clientId: string, contactId: string): Promise<ClientProfile>;
  addClientNote(session: Session, businessId: string, clientId: string, body: string, key: string): Promise<ClientProfile>;
  // Follow-ups: GET /follow-ups?location= · POST (clients.manage) · PATCH /follow-ups/{id} { done } (assignee or clients.manage)
  businessFollowUps(session: Session, businessId: string, locationId: string | null): Promise<FollowUp[]>;
  createFollowUp(session: Session, businessId: string, input: FollowUpInput, key: string): Promise<FollowUp>;
  setFollowUpDone(session: Session, businessId: string, followUpId: string, done: boolean, version: number): Promise<FollowUp>;
  // Inquiries: GET /inquiries · POST · PATCH /inquiries/{id} { status } · POST /inquiries/{id}/convert (makes or links the client)
  businessInquiries(session: Session, businessId: string, locationId: string | null): Promise<Inquiry[]>;
  createInquiry(session: Session, businessId: string, input: InquiryInput, key: string): Promise<Inquiry>;
  setInquiryStatus(session: Session, businessId: string, inquiryId: string, status: Inquiry["status"], version: number): Promise<Inquiry>;
  convertInquiry(session: Session, businessId: string, inquiryId: string, version: number, key: string): Promise<BusinessClient>;
  // Appointments (meetings with a client, not jobs): GET /appointments · POST (409 staff_busy) · PATCH /appointments/{id} { status }
  businessAppointments(session: Session, businessId: string, locationId: string | null): Promise<Appointment[]>;
  createAppointment(session: Session, businessId: string, input: AppointmentInput, key: string): Promise<Appointment>;
  setAppointmentStatus(session: Session, businessId: string, appointmentId: string, status: "done" | "cancelled", version: number): Promise<Appointment>;

  // Bookings: GET /bookings?location= · POST (409 staff_busy) · PATCH /bookings/{id} { status }
  businessBookings(session: Session, businessId: string, locationId: string | null): Promise<{ bookings: BusinessBooking[]; services: { name: string; minutes: number; price: { amountMinor: number; currency: string } }[] }>;
  createBusinessBooking(session: Session, businessId: string, input: BookingInput, key: string): Promise<BusinessBooking>;
  setBookingStatus(session: Session, businessId: string, bookingId: string, status: BusinessBooking["status"], version: number): Promise<BusinessBooking>;

  // ---- Services and work (Batch 3; module "bookings") ----
  // Catalogue: GET /services (customers see active ones) · POST · PATCH /services/{id} (bookings.manage)
  businessServices(session: Session, businessId: string): Promise<ServiceItem[]>;
  createBusinessService(session: Session, businessId: string, input: ServiceInput, key: string): Promise<ServiceItem>;
  updateBusinessService(session: Session, businessId: string, serviceId: string, input: ServiceInput, version: number): Promise<ServiceItem>;
  // GET /resources?location= (vans and equipment for dispatch)
  businessResources(session: Session, businessId: string, locationId: string | null): Promise<Resource[]>;
  // Work orders: GET /jobs?location= (staff see their own) · GET /jobs/{id} · POST /jobs (bookings.manage)
  // POST /jobs/{id}/status { status, note } follows the job flow (requested → scheduled → dispatched → in progress →
  // completed → verified); 409 job_transition with the reason when a rule stops it. Every change is in `history`.
  // POST /jobs/{id}/dispatch (time, people, resources; 409 dispatch_conflict { conflicts }) · GET /jobs/{id}/dispatch/check
  // GET /dispatch?date=&location= (the day board)
  businessJobs(session: Session, businessId: string, locationId: string | null): Promise<WorkOrder[]>;
  businessJob(session: Session, businessId: string, jobId: string): Promise<WorkOrder>;
  createBusinessJob(session: Session, businessId: string, input: JobInput, key: string): Promise<WorkOrder>;
  setBusinessJobStatus(session: Session, businessId: string, jobId: string, status: JobStatus, note: string | undefined, version: number): Promise<WorkOrder>;
  dispatchBusinessJob(session: Session, businessId: string, jobId: string, input: DispatchInput, version: number): Promise<WorkOrder>;
  checkBusinessDispatch(session: Session, businessId: string, jobId: string, input: DispatchInput): Promise<DispatchConflict[]>;
  businessDispatch(session: Session, businessId: string, date: string, locationId: string | null): Promise<DispatchBoard>;
  // Job site check-in: POST /jobs/{id}/check-in { method, code, forms } (the job sheet's QR; check-in forms are filled
  // here, 409 form_required) · POST /jobs/{id}/check-out · PUT /jobs/{id}/forms/{formId} (staff forms; customer forms
  // from the portal)
  jobCheckIn(session: Session, businessId: string, jobId: string, input: JobCheckInInput, key: string): Promise<WorkOrder>;
  jobCheckOut(session: Session, businessId: string, jobId: string): Promise<WorkOrder>;
  submitJobForm(session: Session, businessId: string, jobId: string, formId: string, answers: { fieldId: string; value: string }[]): Promise<WorkOrder>;
  // Service requests: GET /requests · POST (bookings.manage, or the Customer Portal for its own client)
  // POST /requests/{id}/decline { reason } · POST /requests/{id}/quote (drafts a quote) · POST /requests/{id}/schedule (job)
  businessServiceRequests(session: Session, businessId: string, locationId: string | null): Promise<ServiceRequest[]>;
  createServiceRequest(session: Session, businessId: string, input: ServiceRequestInput, key: string): Promise<ServiceRequest>;
  declineServiceRequest(session: Session, businessId: string, requestId: string, reason: string, version: number): Promise<ServiceRequest>;
  quoteServiceRequest(session: Session, businessId: string, requestId: string, version: number, key: string): Promise<Quote>;
  scheduleServiceRequest(session: Session, businessId: string, requestId: string, input: DispatchInput | null, version: number, key: string): Promise<WorkOrder>;
  // Recurring contracts: GET /contracts · POST · PATCH /contracts/{id} { status }. Each visit becomes a job 14 days ahead.
  businessContracts(session: Session, businessId: string, locationId: string | null): Promise<RecurringContract[]>;
  createBusinessContract(session: Session, businessId: string, input: ContractInput, key: string): Promise<RecurringContract>;
  setBusinessContractStatus(session: Session, businessId: string, contractId: string, status: RecurringContract["status"], version: number): Promise<RecurringContract>;
  // Digital forms: GET /forms · POST · PATCH /forms/{id} (bookings.manage). Attached to jobs through services.
  businessForms(session: Session, businessId: string): Promise<DigitalForm[]>;
  createBusinessForm(session: Session, businessId: string, input: FormInput, key: string): Promise<DigitalForm>;
  updateBusinessForm(session: Session, businessId: string, formId: string, input: FormInput, version: number): Promise<DigitalForm>;

  // ---- Money (Batch 3; module "invoicing", quotes also with "bookings") ----
  // Quotes (estimates): GET /quotes · GET /quotes/{id} · POST · PATCH (draft only) · POST /quotes/{id}/send
  // POST /quotes/{id}/decision { accepted | declined } (the client in the portal, or staff on their behalf; 409 when
  // expired) · POST /quotes/{id}/schedule (booking + job) · POST /quotes/{id}/invoice (finance.manage)
  businessQuotes(session: Session, businessId: string, locationId: string | null): Promise<Quote[]>;
  businessQuote(session: Session, businessId: string, quoteId: string): Promise<Quote>;
  createQuote(session: Session, businessId: string, input: QuoteInput, key: string): Promise<Quote>;
  updateQuote(session: Session, businessId: string, quoteId: string, input: QuoteInput, version: number): Promise<Quote>;
  sendQuote(session: Session, businessId: string, quoteId: string, version: number): Promise<Quote>;
  decideQuote(session: Session, businessId: string, quoteId: string, decision: "accepted" | "declined", note: string | undefined, version: number): Promise<Quote>;
  scheduleQuote(session: Session, businessId: string, quoteId: string, input: DispatchInput, version: number, key: string): Promise<WorkOrder>;
  invoiceQuote(session: Session, businessId: string, quoteId: string, version: number, key: string): Promise<ClientInvoice>;
  // Invoices: GET /invoices?location= · GET /invoices/{id} · POST · POST /invoices/{id}/send · POST /invoices/{id}/payments
  // (partial or full; 422 when more than the balance) · POST /invoices/{id}/void { reason } · POST /jobs/{id}/invoice
  businessInvoices(session: Session, businessId: string, locationId: string | null): Promise<ClientInvoice[]>;
  businessInvoice(session: Session, businessId: string, invoiceId: string): Promise<ClientInvoice>;
  createInvoice(session: Session, businessId: string, input: InvoiceInput, key: string): Promise<ClientInvoice>;
  sendInvoice(session: Session, businessId: string, invoiceId: string, version: number): Promise<ClientInvoice>;
  recordInvoicePayment(session: Session, businessId: string, invoiceId: string, input: PaymentInput, version: number): Promise<ClientInvoice>;
  voidInvoice(session: Session, businessId: string, invoiceId: string, reason: string, version: number): Promise<ClientInvoice>;
  invoiceJob(session: Session, businessId: string, jobId: string, key: string): Promise<ClientInvoice>;
  // Expenses: GET /expenses (finance.view: all; managers: their own) · POST (receipt uploaded first) · POST /expenses/{id}/decision
  businessExpenses(session: Session, businessId: string, locationId: string | null): Promise<Expense[]>;
  createExpense(session: Session, businessId: string, input: ExpenseInput, key: string): Promise<Expense>;
  decideExpense(session: Session, businessId: string, expenseId: string, decision: "approved" | "rejected", note: string | undefined, version: number): Promise<Expense>;
  // Pay: GET /pay?week= (from approved timesheets, hourly rates and the overtime rule) · POST /pay/{week}/finalise (locks it)
  businessPayRun(session: Session, businessId: string, weekStart: string): Promise<PayRun>;
  finaliseBusinessPayRun(session: Session, businessId: string, weekStart: string): Promise<PayRun>;

  // Customer Portal: GET /portal (portal.use; only the caller's own client)
  businessPortal(session: Session, businessId: string): Promise<CustomerPortal>;

  // Messages (Batch 2): location threads, groups, channels and DMs. GET /threads · POST /threads (groups and channels
  // need team.manage; anyone may start a DM) · GET /threads/{id} (messages, members; marks read)
  // POST /threads/{id}/messages (text, files, voice notes; 403 in a channel you can only read)
  // PATCH|DELETE /messages/{id} (own) · PUT /messages/{id}/reactions { emoji } (toggle)
  // POST /threads/{id}/polls · POST /polls/{id}/votes { optionIds }
  businessThreads(session: Session, businessId: string): Promise<BusinessThread[]>;
  businessThread(session: Session, businessId: string, threadId: string): Promise<BusinessThreadDetail>;
  createBusinessThread(session: Session, businessId: string, input: ThreadInput, key: string): Promise<BusinessThread>;
  sendBusinessMessage(session: Session, businessId: string, threadId: string, input: MessageInput, key: string): Promise<BusinessMessage>;
  editBusinessMessage(session: Session, businessId: string, messageId: string, body: string): Promise<BusinessMessage>;
  deleteBusinessMessage(session: Session, businessId: string, messageId: string): Promise<void>;
  reactBusinessMessage(session: Session, businessId: string, messageId: string, emoji: string): Promise<BusinessMessage>;
  createBusinessPoll(session: Session, businessId: string, threadId: string, input: PollInput, key: string): Promise<BusinessMessage>;
  voteBusinessPoll(session: Session, businessId: string, pollId: string, optionIds: string[]): Promise<BusinessMessage>;

  // Billing (billing.manage): GET /billing · GET /billing/preview?plan= · POST /billing/checkout (hosted page)
  // POST /billing/checkout/complete (mock only; the provider's webhook in real mode) · POST /billing/plan (downgrade)
  businessBilling(session: Session, businessId: string): Promise<BusinessBilling>;
  businessInvoicesBilling(session: Session, businessId: string): Promise<Invoice[]>;
  previewBusinessPlan(session: Session, businessId: string, plan: BusinessPlanKey): Promise<PlanChangePreview>;
  businessCheckout(session: Session, businessId: string, input: BusinessCheckoutInput): Promise<{ url: string }>;
  completeBusinessCheckout(session: Session, businessId: string, sessionId: string, outcome: "success" | "cancel"): Promise<BusinessSubscription>;
  downgradeBusiness(session: Session, businessId: string, plan: BusinessPlanKey, version: number): Promise<BusinessSubscription>;

  // Inventory and purchasing (Batch 4, Business Pro, module inventory). GET /inventory?location= · POST /inventory/items
  // PATCH /inventory/items/{id} · POST /inventory/items/{id}/movements · POST /inventory/counts · POST|PATCH /suppliers
  // POST /purchases · POST /purchases/{id}/{approve|reject|order|receive|cancel} (403 own approval; 409 wrong status)
  businessInventory(session: Session, businessId: string, locationId: string | null): Promise<InventoryOverview>;
  createBusinessItem(session: Session, businessId: string, input: InventoryItemInput, key: string): Promise<InventoryItem>;
  updateBusinessItem(session: Session, businessId: string, itemId: string, input: Partial<Omit<InventoryItemInput, "locationId" | "onHand">> & { active?: boolean }, version: number): Promise<InventoryItem>;
  moveBusinessStock(session: Session, businessId: string, itemId: string, input: StockMoveInput, version: number, key: string): Promise<InventoryItem>;
  countBusinessStock(session: Session, businessId: string, input: StockCountInput, key: string): Promise<InventoryItem[]>;
  createBusinessSupplier(session: Session, businessId: string, input: SupplierInput, key: string): Promise<Supplier>;
  updateBusinessSupplier(session: Session, businessId: string, supplierId: string, input: Partial<SupplierInput> & { active?: boolean }, version: number): Promise<Supplier>;
  createBusinessPurchase(session: Session, businessId: string, input: PurchaseInput, key: string): Promise<PurchaseRequest>;
  businessPurchaseStep(session: Session, businessId: string, purchaseId: string, action: "approve" | "reject" | "order" | "receive" | "cancel", note: string | undefined, version: number): Promise<PurchaseRequest>;

  // Documents and compliance (Batch 4). GET /compliance · POST /documents · PATCH /documents/{id} (new version, access,
  // expiry) · POST /certifications · PATCH /certifications/{id} · POST /compliance/{kind}/{id}/remind
  businessCompliance(session: Session, businessId: string): Promise<ComplianceOverview>;
  createBusinessDocument(session: Session, businessId: string, input: DocumentInput, key: string): Promise<BusinessDocument>;
  updateBusinessDocument(session: Session, businessId: string, documentId: string, input: DocumentUpdateInput, version: number): Promise<BusinessDocument>;
  createBusinessCertification(session: Session, businessId: string, input: CertificationInput, key: string): Promise<Certification>;
  updateBusinessCertification(session: Session, businessId: string, certificationId: string, input: Partial<Omit<CertificationInput, "memberId" | "name">>, version: number): Promise<Certification>;
  sendBusinessComplianceReminder(session: Session, businessId: string, kind: "document" | "certification", itemId: string): Promise<ComplianceItem>;

  // Analytics (Batch 4, reports.view). GET /analytics?from=&to=&location= (labour and profitability need finance.view;
  // consolidated needs Business Enterprise)
  businessAnalytics(session: Session, businessId: string, range: { from?: string; to?: string }, locationId: string | null): Promise<BusinessAnalytics>;

  // AI assistant (Batch 4, Business Pro, module ai). Rule-based in mock mode. Nothing happens until a person confirms.
  // GET /ai · POST /ai/summaries { threadId | notes } · POST /ai/suggestions/{id}/decision { decision, edits }
  // POST /reminders · PATCH /reminders/{id}
  businessAiCenter(session: Session, businessId: string): Promise<AiCenter>;
  businessAiSummarize(session: Session, businessId: string, input: { threadId?: string; notes?: string }): Promise<AiSummary>;
  decideBusinessAiSuggestion(session: Session, businessId: string, suggestionId: string, decision: "accept" | "dismiss", edits: { task?: Partial<AiTaskProposal>; reminder?: Partial<AiReminderProposal> } | undefined, version: number): Promise<AiSuggestion>;
  createBusinessReminder(session: Session, businessId: string, input: ReminderInput, key: string): Promise<BusinessReminder>;
  setBusinessReminderDone(session: Session, businessId: string, reminderId: string, done: boolean, version: number): Promise<BusinessReminder>;

  // Recognition and rewards (Batch 4). GET /recognition · POST /recognition · POST /rewards/{id}/redeem
  // POST /redemptions/{id}/decision (team.manage)
  businessRecognition(session: Session, businessId: string): Promise<RecognitionBoard>;
  giveBusinessRecognition(session: Session, businessId: string, input: RecognitionInput, key: string): Promise<Recognition>;
  redeemBusinessReward(session: Session, businessId: string, rewardId: string, key: string): Promise<Redemption>;
  decideBusinessRedemption(session: Session, businessId: string, redemptionId: string, decision: "approved" | "declined", version: number): Promise<Redemption>;

  // Public directory (Batch 4; no sign-in). GET /directory?q=&service=&area= · GET /directory/{slug}
  // GET|PUT /businesses/{id}/listing (workspace.manage)
  businessDirectory(session: Session, query: { q?: string; service?: string; area?: string }): Promise<DirectoryResults>;
  businessDirectoryListing(session: Session, slug: string): Promise<DirectoryListing>;
  businessListing(session: Session, businessId: string): Promise<ListingSettings>;
  updateBusinessListing(session: Session, businessId: string, input: ListingInput, version: number): Promise<ListingSettings>;
}
