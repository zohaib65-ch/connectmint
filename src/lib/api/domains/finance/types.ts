// Finance domain types (docs/api-contract.md § Finance, docs/screens.md § Finance FIN-01..FIN-12).
// Money is always integer minor units plus an ISO 4217 code; exchange rates are decimal strings, never floats.

import type { Money } from "@/lib/format/money";

export type { Money };

export type PersonRef = { id: string; name: string };
export type CommitteeRef = { id: string; name: string };
export type AllocationRef = { id: string; name: string };
/** An exchange rate as applied to an amount: decimal string (≤ 8 places) and the date it is effective from. */
export type AppliedRate = { value: string; effectiveOn: string };

// ---------------------------------------------------------------------------------------------------------------
// Fiscal years, balances and allocations

/** All base currency. `available = allocated − committed − actual`, computed server-side (business rule 1). */
export type Balances = { allocated: Money; committed: Money; actual: Money; available: Money };

export type FiscalYearStatus = "open" | "closing" | "closed";

export type FiscalYear = {
  id: string;
  name: string;
  /** YYYY-MM-DD, camp time zone. */
  startDate: string;
  endDate: string;
  status: FiscalYearStatus;
  baseCurrency: string;
  version: number;
};

export type Allocation = {
  id: string;
  fiscalYearId: string;
  committee: CommitteeRef;
  name: string;
  /** Spending category used by budget-vs-actual `groupBy=category` (mock addition; see report notes). */
  category?: string;
  notes?: string;
  balances: Balances;
  lowBalance: boolean;
  overBudget: boolean;
  version: number;
};

export type FinanceSummary = {
  fiscalYear: FiscalYear;
  totals: Balances;
  rows: Allocation[];
  subtotals: { committeeId: string; balances: Balances }[];
};

export type AllocationMutation = Allocation & { auditEntryId: string };
export type TransferResult = { from: Allocation; to: Allocation; auditEntryId: string };

export type RolloverPreview = {
  nextYear: { name: string; startDate: string; endDate: string; baseCurrency: string };
  allocations: { allocationId: string; committee: CommitteeRef; name: string; balances: Balances }[];
  movingCommitments: { expenseId: string; reference: string; outstanding: Money }[];
  movingRequests: { requestId: string; reference: string; amount: Money }[];
  warnings: { code: "receipts_unreviewed" | "requests_undecided"; count: number }[];
  previewVersion: number;
};

export type CarryOver = "none" | "all" | "custom";

export type RolloverInput = {
  previewVersion: number;
  /** Must equal the closing year's name exactly (422 confirm_name_mismatch). */
  confirmName: string;
  allocations: { allocationId: string; copy: boolean; carryOver: CarryOver; carryOverAmount?: Money }[];
};

export type RolloverResult = { closedYear: FiscalYear; openedYear: FiscalYear };

// ---------------------------------------------------------------------------------------------------------------
// Limits, approval routes and requests

export type SpendingLimit = {
  limit: Money;
  used: Money;
  remaining: Money;
  periodStart: string;
  periodEnd: string;
  delegationId: string;
};

export type FinanceLimits = {
  canRequest: boolean;
  requestScopes: { committee: CommitteeRef }[];
  /** Whether the caller can be an approver on any route (FIN-02 permission state). Mock addition. */
  canApprove: boolean;
  spendingLimit?: SpendingLimit;
  approvalLimit?: Money;
  prohibitSelfApproval: boolean;
  requireReceiptsForReimbursement: boolean;
};

export type ApproverRole = "committee_treasurer" | "committee_chair" | "finance_officer" | "camp_admin" | "coordinator";
export type StepStatus = "pending" | "current" | "approved" | "rejected" | "changes_requested";
export type Decision = "approve" | "reject" | "request_changes";

export type RouteApproval = { by: PersonRef; decision: Decision; comment?: string; at: string };

export type RouteStep = {
  index: number;
  approverRole: ApproverRole;
  /** 1–3 approvals needed at this step. */
  required: number;
  status: StepStatus;
  approvals: RouteApproval[];
};

export type RequestType = "spending" | "reimbursement";

export type RequestStatus =
  "draft" | "submitted" | "in_review" | "changes_requested" | "approved" | "rejected" | "withdrawn" | "partially_paid" | "paid";

export type RequestAction = "approve" | "reject" | "request_changes" | "edit" | "submit" | "withdraw" | "record_payment" | "comment";

export type BlockedAction = { action: RequestAction; code: string; reason: string };

export type ReceiptStatus = "needs_review" | "reviewed" | "rejected";

export type DuplicateFlag = { ofReceiptId: string; reason?: string; matchedOn: "file" | "details" };

export type ReceiptSummary = {
  id: string;
  fileName: string;
  contentType: string;
  thumbnailUrl?: string;
  /** Signed URL of the original file (image or PDF), for previews on requests and expenses. */
  fileUrl: string;
  /** Backend image of page 1 for PDFs. */
  previewImageUrl?: string;
  vendor: string;
  receiptDate: string;
  amount: Money;
  status: ReceiptStatus;
  duplicate?: DuplicateFlag;
};

/**
 * Optional itemisation of a request (mock addition: the contract has a single amount). When present, the line
 * amounts must add up to `amount` and share its currency (422 line_items_mismatch).
 */
export type LineItem = { id: string; description: string; amount: Money };

export type FinanceRequest = {
  id: string;
  reference: string;
  type: RequestType;
  status: RequestStatus;
  title: string;
  description: string;
  amount: Money;
  /** Base-currency equivalent when `amount` is in another currency. */
  baseAmount?: Money;
  rate?: AppliedRate;
  lineItems: LineItem[];
  committee: CommitteeRef;
  allocation: AllocationRef;
  payee?: string;
  neededBy?: string;
  event?: { id: string; title: string };
  submittedBy: PersonRef;
  submittedAt?: string;
  route: RouteStep[];
  receipts: ReceiptSummary[];
  impact?: { availableNow: Money; availableAfter: Money };
  allowedActions: RequestAction[];
  blockedActions: BlockedAction[];
  expenseId?: string;
  paid?: Money;
  outstanding?: Money;
  latestChangeRequest?: { by: PersonRef; comment: string; at: string };
  fiscalYearId: string;
  version: number;
};

export type RequestSummary = {
  id: string;
  reference: string;
  type: RequestType;
  title: string;
  committee: CommitteeRef;
  submittedBy: PersonRef;
  amount: Money;
  baseAmount: Money;
  status: RequestStatus;
  submittedAt?: string;
  currentStep?: { index: number; approverRole: ApproverRole };
  waitingSince?: string;
  canDecide: boolean;
  cannotDecideReason?: string;
};

export type ApprovalView = "mine" | "pending" | "decided";

export type ApprovalQuery = {
  view?: ApprovalView;
  type?: RequestType;
  committeeId?: string;
  /** Base-currency minor units. */
  minAmount?: number;
  maxAmount?: number;
  submittedFrom?: string;
  submittedTo?: string;
  cursor?: string | null;
  limit?: number;
};

export type FinanceRequestQuery = {
  q?: string;
  mine?: boolean;
  status?: RequestStatus;
  type?: RequestType;
  committeeId?: string;
  cursor?: string | null;
  limit?: number;
};

export type Page<T> = { items: T[]; nextCursor: string | null };
export type CountedPage<T> = Page<T> & { total: number };

export type PreviewWarningCode = "would_overdraw" | "self_excluded" | "no_rule_fallback" | "above_spending_limit";

export type RequestPreview = {
  route: RouteStep[];
  availableNow: Money;
  availableAfter: Money;
  baseAmount?: Money;
  warnings: { code: PreviewWarningCode; message: string }[];
};

export type NewFinanceRequestInput = {
  type: RequestType;
  committeeId: string;
  allocationId: string;
  title: string;
  description: string;
  amount: Money;
  lineItems?: { description: string; amount: Money }[];
  payee?: string;
  neededBy?: string;
  eventId?: string;
  receiptIds: string[];
  submit: boolean;
};

export type EditFinanceRequestInput = Partial<Omit<NewFinanceRequestInput, "type" | "submit">>;

export type DecisionInput = { decision: Decision; comment?: string };

export type FinanceComment = { id: string; author: PersonRef & { avatarUrl?: string }; body: string; createdAt: string };

// ---------------------------------------------------------------------------------------------------------------
// Receipts

export type ReceiptLink = { id: string; targetType: "request" | "expense"; targetId: string; reference: string };

export type Receipt = ReceiptSummary & {
  currency: string;
  taxAmount?: Money;
  receiptNumber?: string;
  notes?: string;
  /** Reason given when keeping a flagged duplicate. */
  duplicateReason?: string;
  uploadedBy: PersonRef;
  uploadedAt: string;
  links: ReceiptLink[];
  review?: { outcome: "reviewed" | "rejected"; by: PersonRef; at: string; reason?: string };
  supportsPayment: boolean;
  url: string;
  version: number;
};

export type PossibleDuplicate = { receiptId: string; vendor: string; receiptDate: string; amount: Money; linkedReference?: string };

export type ReceiptWithDuplicates = Receipt & { possibleDuplicates: PossibleDuplicate[] };

export type ReceiptQuery = {
  status?: ReceiptStatus;
  linked?: boolean;
  duplicate?: boolean;
  mine?: boolean;
  q?: string;
  cursor?: string | null;
  limit?: number;
};

export type NewReceiptInput = {
  uploadId: string;
  vendor: string;
  receiptDate: string;
  amount: Money;
  taxAmount?: Money;
  receiptNumber?: string;
  notes?: string;
  /** Required to keep a file identical to an earlier receipt (409 duplicate otherwise). */
  duplicateReason?: string;
};

export type EditReceiptInput = Partial<Omit<NewReceiptInput, "uploadId">>;

export type ReceiptReviewInput = { outcome: "reviewed" | "rejected"; reason?: string };

// ---------------------------------------------------------------------------------------------------------------
// Expenses, payments, refunds

export type ExpenseStatus = "committed" | "partially_paid" | "paid" | "partially_refunded" | "refunded" | "cancelled";
export type ExpenseSourceType = "request" | "event" | "direct";
export type PaymentMethod = "bank_transfer" | "card" | "cash" | "cheque" | "other";

export type Payment = {
  id: string;
  amount: Money;
  baseAmount: Money;
  rate?: AppliedRate;
  paidOn: string;
  method: PaymentMethod;
  reference?: string;
  receiptId?: string;
  recordedBy: PersonRef;
  recordedAt: string;
  reversed: boolean;
  reversalEntryId?: string;
};

export type Refund = {
  id: string;
  amount: Money;
  baseAmount: Money;
  rate?: AppliedRate;
  refundedOn: string;
  reason: string;
  recordedBy: PersonRef;
  recordedAt: string;
  reversed: boolean;
  reversalEntryId?: string;
};

export type ExpenseSummary = {
  id: string;
  reference: string;
  description: string;
  committee: CommitteeRef;
  allocation: AllocationRef;
  source: { type: ExpenseSourceType; id?: string; reference?: string };
  vendor: string;
  dueDate?: string;
  status: ExpenseStatus;
  committed: Money;
  paid: Money;
  refunded: Money;
  outstanding: Money;
  baseAmounts: { committed: Money; paid: Money; refunded: Money; outstanding: Money };
  /** Rate applied to the commitment (approval date) when not in base currency. */
  rate?: AppliedRate;
  fiscalYearId: string;
  version: number;
};

export type Expense = ExpenseSummary & {
  payments: Payment[];
  refunds: Refund[];
  receipts: ReceiptSummary[];
  cancellation?: { by: PersonRef; reason: string; at: string; released: Money };
  /** What the caller may do (FIN/ADM; CCH of the committee reads only). */
  readOnly: boolean;
};

export type ExpenseQuery = {
  fiscalYearId?: string;
  /** "open" = committed or partially paid (FIN-07 Open tab). */
  status?: ExpenseStatus | "open";
  committeeId?: string;
  source?: ExpenseSourceType;
  currency?: string;
  from?: string;
  to?: string;
  q?: string;
  cursor?: string | null;
  limit?: number;
};

export type ExpensePage = CountedPage<ExpenseSummary> & { totals: { committed: Money; paid: Money; outstanding: Money } };

export type NewExpenseInput = {
  allocationId: string;
  description: string;
  vendor: string;
  amount: Money;
  dueDate?: string;
  receiptIds?: string[];
};

export type PaymentInput = { amount: Money; paidOn: string; method: PaymentMethod; reference?: string; receiptId?: string };
export type RefundInput = { amount: Money; refundedOn: string; reason: string };

export type PaymentResult = { payment: Payment; expense: Expense; auditEntryId: string };
export type RefundResult = { refund: Refund; expense: Expense; auditEntryId: string };
export type CancellationResult = { expense: Expense; released: Money; auditEntryId: string };

// ---------------------------------------------------------------------------------------------------------------
// Reimbursements

export type ReimbursementFilter = "awaiting_approval" | "ready_to_pay" | "paid" | "all";

export type ReimbursementRow = {
  requestId: string;
  reference: string;
  submittedBy: PersonRef;
  committee: CommitteeRef;
  amount: Money;
  paid: Money;
  outstanding: Money;
  submittedAt?: string;
  status: RequestStatus;
  expenseId?: string;
  canPay: boolean;
  cannotPayReason?: string;
};

export type ReimbursementQuery = {
  status?: ReimbursementFilter;
  mine?: boolean;
  committeeId?: string;
  cursor?: string | null;
  limit?: number;
};

// ---------------------------------------------------------------------------------------------------------------
// Audit

export type AuditEntityType =
  | "allocation"
  | "transfer"
  | "request"
  | "expense"
  | "payment"
  | "refund"
  | "cancellation"
  | "receipt"
  | "rollover"
  | "settings"
  | "rule"
  | "reconciliation";

export type AuditEntry = {
  id: string;
  occurredAt: string;
  actor: PersonRef;
  /** Machine action key, e.g. "payment.recorded", "allocation.adjusted", "entry.reversed" (labels in features/finance/labels). */
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  entityReference?: string;
  amountChange?: Money;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  requestId: string;
  fiscalYearId: string;
  reversible: boolean;
  reversalBlockedReason?: string;
  reversedBy?: { entryId: string; at: string };
  reversalOf?: string;
};

export type AuditQuery = {
  fiscalYearId?: string;
  entityType?: AuditEntityType;
  entityId?: string;
  actorId?: string;
  action?: string;
  from?: string;
  to?: string;
  cursor?: string | null;
  limit?: number;
};

export type ReversalResult = { reversal: AuditEntry; original: AuditEntry };

// ---------------------------------------------------------------------------------------------------------------
// Reports and reconciliation

export type BudgetVsActualRow = { key: string; label: string; balances: Balances; variance: Money; percentUsed: number };
export type BudgetVsActual = { rows: BudgetVsActualRow[]; totals: Balances };

export type Trends = { months: { month: string; series: { committeeId: string; label: string; actual: Money }[] }[] };

export type ReconciliationScope = "camp" | "committee" | "event";
export type ReconciliationCheckKey =
  "commitments_resolved" | "actuals_match" | "reimbursements_paid" | "receipts_reviewed" | "exchange_variance";

export type SignOff = { by: PersonRef; at: string; note?: string };

export type Reconciliation = {
  scope: { type: ReconciliationScope; id?: string; label: string };
  fiscalYearId: string;
  checks: { key: ReconciliationCheckKey; passed: boolean; detail: string }[];
  totals: { committedAtApproval: Money; paid: Money; refunded: Money; cancelled: Money; outstanding: Money; exchangeVariance: Money };
  blockingItems: { type: "commitment" | "reimbursement" | "receipt"; id: string; reference: string; amount?: Money; fix: string }[];
  signOff?: SignOff;
  reconciliationVersion: number;
};

export type SignOffInput = {
  fiscalYearId: string;
  scope: ReconciliationScope;
  scopeId?: string;
  note?: string;
  reconciliationVersion: number;
};

export type ExportKind = "summary" | "audit" | "budget_vs_actual" | "reconciliation" | "trends";
export type ExportInput = {
  kind: ExportKind;
  format: "csv" | "pdf";
  fiscalYearId: string;
  committeeId?: string;
  scope?: ReconciliationScope;
  scopeId?: string;
  filters?: Record<string, string>;
};
export type ExportJob = {
  exportId: string;
  status: "queued" | "running" | "ready" | "failed";
  url?: string;
  expiresAt?: string;
  error?: string;
};

// ---------------------------------------------------------------------------------------------------------------
// Settings, exchange rates, approval rules

export type ExchangeQuote = { amount: Money; converted: Money; rate: string; effectiveOn: string };

export type FinancePolicy = { prohibitSelfApproval: boolean; requireReceiptsForReimbursement: boolean };

export type FinanceSettings = {
  baseCurrency: string;
  enabledCurrencies: string[];
  currenciesInUse: string[];
  policy: FinancePolicy;
  version: number;
};

export type ExchangeRate = {
  id: string;
  currency: string;
  baseCurrency: string;
  rate: string;
  effectiveOn: string;
  source?: string;
  addedBy: PersonRef;
  addedAt: string;
  used: boolean;
  supersededBy?: string;
};

export type RuleStep = { approverRole: ApproverRole; required: number };

export type ApprovalRule = {
  id: string;
  name: string;
  position: number;
  appliesTo: RequestType[];
  /** Empty means every committee. */
  committeeIds: string[];
  minAmount: Money;
  /** Exclusive upper bound; absent means no upper bound. */
  maxAmount?: Money;
  steps: RuleStep[];
  version: number;
};

export type RuleGap = { committeeId?: string; type: RequestType; fromAmount: Money; fallback: "finance_officer" };

export type ApprovalRuleInput = {
  name: string;
  appliesTo: RequestType[];
  committeeIds: string[];
  minAmount: Money;
  maxAmount?: Money;
  steps: RuleStep[];
};
