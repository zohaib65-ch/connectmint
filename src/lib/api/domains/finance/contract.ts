// Finance domain contract: one method per endpoint in docs/api-contract.md § Finance (Plus plan; 423 plan_locked on Starter).
// Every mutation takes an Idempotency-Key; versioned records also take the `version` sent as If-Match.
import type { Session } from "../../contract";
import type {
  Allocation,
  AllocationMutation,
  ApprovalQuery,
  ApprovalRule,
  ApprovalRuleInput,
  AuditEntry,
  AuditQuery,
  BudgetVsActual,
  CancellationResult,
  CountedPage,
  DecisionInput,
  EditFinanceRequestInput,
  EditReceiptInput,
  ExchangeQuote,
  ExchangeRate,
  Expense,
  ExpensePage,
  ExpenseQuery,
  ExportInput,
  ExportJob,
  FinanceComment,
  FinanceLimits,
  FinancePolicy,
  FinanceRequest,
  FinanceRequestQuery,
  FinanceSettings,
  FinanceSummary,
  FiscalYear,
  Money,
  NewExpenseInput,
  NewFinanceRequestInput,
  NewReceiptInput,
  Page,
  PaymentInput,
  PaymentResult,
  Receipt,
  ReceiptQuery,
  ReceiptReviewInput,
  ReceiptWithDuplicates,
  Reconciliation,
  ReconciliationScope,
  RefundInput,
  RefundResult,
  ReimbursementQuery,
  ReimbursementRow,
  RequestPreview,
  RequestSummary,
  RequestType,
  ReversalResult,
  RolloverInput,
  RolloverPreview,
  RolloverResult,
  RuleGap,
  SignOff,
  TransferResult,
  Trends,
} from "./types";

export interface FinanceApi {
  // ---- Fiscal years, summary, allocations, rollover (FIN-01, FIN-06) ----
  // GET /camps/{campId}/finance/fiscal-years (newest first)
  financeFiscalYears(session: Session, campId: string): Promise<FiscalYear[]>;
  // GET /camps/{campId}/finance/summary?fiscalYearId&committeeId (403 out_of_scope for CCH/COO without a committee in scope)
  financeSummary(session: Session, campId: string, query: { fiscalYearId?: string; committeeId?: string }): Promise<FinanceSummary>;
  // GET /camps/{campId}/finance/me/limits
  financeMyLimits(session: Session, campId: string): Promise<FinanceLimits>;
  // GET /camps/{campId}/finance/allocations?fiscalYearId&committeeId
  financeAllocations(session: Session, campId: string, query: { fiscalYearId?: string; committeeId?: string }): Promise<Allocation[]>;
  // POST /camps/{campId}/finance/allocations (409 duplicate, fiscal_year_closed)
  createFinanceAllocation(
    session: Session,
    campId: string,
    input: { fiscalYearId: string; committeeId: string; name: string; amount: Money; notes?: string },
    idempotencyKey: string,
  ): Promise<Allocation>;
  // POST /camps/{campId}/finance/allocations/{allocationId}/adjustments (If-Match; 409 below_spent, fiscal_year_closed)
  adjustFinanceAllocation(
    session: Session,
    campId: string,
    allocationId: string,
    input: { direction: "increase" | "decrease"; amount: Money; reason: string },
    version: number,
    idempotencyKey: string,
  ): Promise<AllocationMutation>;
  // POST /camps/{campId}/finance/allocations/transfers (409 insufficient_funds, fiscal_year_closed; 422 same_allocation)
  transferFinanceFunds(
    session: Session,
    campId: string,
    input: { fromAllocationId: string; toAllocationId: string; amount: Money; reason: string },
    idempotencyKey: string,
  ): Promise<TransferResult>;
  // POST /camps/{campId}/finance/fiscal-years/{fiscalYearId}/rollover/preview (409 rollover_in_progress, fiscal_year_closed)
  previewFinanceRollover(session: Session, campId: string, fiscalYearId: string, idempotencyKey: string): Promise<RolloverPreview>;
  // POST /camps/{campId}/finance/fiscal-years/{fiscalYearId}/rollover (409 version_mismatch; 422 confirm_name_mismatch, carry_over_exceeds_available)
  rolloverFinanceYear(
    session: Session,
    campId: string,
    fiscalYearId: string,
    input: RolloverInput,
    idempotencyKey: string,
  ): Promise<RolloverResult>;

  // ---- Approvals and requests (FIN-01..FIN-05) ----
  // GET /camps/{campId}/finance/approvals?view&type&committeeId&minAmount&maxAmount&submittedFrom&submittedTo&cursor&limit
  financeApprovals(session: Session, campId: string, query: ApprovalQuery): Promise<CountedPage<RequestSummary>>;
  // GET /camps/{campId}/finance/requests?q&mine&status&type&committeeId&cursor&limit
  financeRequests(session: Session, campId: string, query: FinanceRequestQuery): Promise<Page<RequestSummary>>;
  // POST /camps/{campId}/finance/requests/preview (403 out_of_scope; 409 rate_missing)
  previewFinanceRequest(
    session: Session,
    campId: string,
    input: { type: RequestType; committeeId: string; allocationId: string; amount: Money },
  ): Promise<RequestPreview>;
  // POST /camps/{campId}/finance/requests (403 out_of_scope, spending_limit_exceeded, delegation_revoked; 409 fiscal_year_closed, rate_missing; 422 receipts_required)
  createFinanceRequest(session: Session, campId: string, input: NewFinanceRequestInput, idempotencyKey: string): Promise<FinanceRequest>;
  // GET /camps/{campId}/finance/requests/{requestId}
  financeRequest(session: Session, campId: string, requestId: string): Promise<FinanceRequest>;
  // PATCH /camps/{campId}/finance/requests/{requestId} (If-Match; draft or changes_requested, submitter only)
  updateFinanceRequest(
    session: Session,
    campId: string,
    requestId: string,
    input: EditFinanceRequestInput,
    version: number,
    idempotencyKey: string,
  ): Promise<FinanceRequest>;
  // POST /camps/{campId}/finance/requests/{requestId}/submit (If-Match)
  submitFinanceRequest(session: Session, campId: string, requestId: string, version: number, idempotencyKey: string): Promise<FinanceRequest>;
  // POST /camps/{campId}/finance/requests/{requestId}/withdraw (If-Match; 409 already_decided)
  withdrawFinanceRequest(session: Session, campId: string, requestId: string, version: number, idempotencyKey: string): Promise<FinanceRequest>;
  // POST /camps/{campId}/finance/requests/{requestId}/decisions (If-Match; 403 self_approval_prohibited, spending_limit_exceeded; 409 already_decided, insufficient_funds)
  decideFinanceRequest(
    session: Session,
    campId: string,
    requestId: string,
    input: DecisionInput,
    version: number,
    idempotencyKey: string,
  ): Promise<FinanceRequest>;
  // GET /camps/{campId}/finance/requests/{requestId}/comments?cursor (oldest first)
  financeRequestComments(session: Session, campId: string, requestId: string, cursor?: string | null): Promise<Page<FinanceComment>>;
  // POST /camps/{campId}/finance/requests/{requestId}/comments (≤ 2000 characters)
  addFinanceRequestComment(session: Session, campId: string, requestId: string, body: string, idempotencyKey: string): Promise<FinanceComment>;

  // ---- Receipts (FIN-04, FIN-05, FIN-08) ----
  // GET /camps/{campId}/finance/receipts?status&linked&duplicate&mine&q&cursor&limit (non-FIN callers: own receipts only)
  financeReceipts(session: Session, campId: string, query: ReceiptQuery): Promise<CountedPage<Receipt>>;
  // POST /camps/{campId}/finance/receipts (409 duplicate; 422 upload_not_ready, type_not_allowed, too_large)
  createFinanceReceipt(session: Session, campId: string, input: NewReceiptInput, idempotencyKey: string): Promise<ReceiptWithDuplicates>;
  // GET /camps/{campId}/finance/receipts/{receiptId}
  financeReceipt(session: Session, campId: string, receiptId: string): Promise<ReceiptWithDuplicates>;
  // PATCH /camps/{campId}/finance/receipts/{receiptId} (If-Match; 409 conflict when reviewed)
  updateFinanceReceipt(
    session: Session,
    campId: string,
    receiptId: string,
    input: EditReceiptInput,
    version: number,
    idempotencyKey: string,
  ): Promise<Receipt>;
  // DELETE /camps/{campId}/finance/receipts/{receiptId} (uploader; unlinked and not reviewed)
  deleteFinanceReceipt(session: Session, campId: string, receiptId: string, idempotencyKey: string): Promise<void>;
  // POST /camps/{campId}/finance/receipts/{receiptId}/review (If-Match; 403 self_approval_prohibited; 409 already_decided)
  reviewFinanceReceipt(
    session: Session,
    campId: string,
    receiptId: string,
    input: ReceiptReviewInput,
    version: number,
    idempotencyKey: string,
  ): Promise<Receipt>;
  // POST /camps/{campId}/finance/receipts/{receiptId}/links (409 duplicate, fiscal_year_closed)
  linkFinanceReceipt(
    session: Session,
    campId: string,
    receiptId: string,
    input: { targetType: "request" | "expense"; targetId: string },
    idempotencyKey: string,
  ): Promise<{ linkId: string; receipt: Receipt }>;
  // DELETE /camps/{campId}/finance/receipts/{receiptId}/links/{linkId} (409 conflict, detail code supports_payment)
  unlinkFinanceReceipt(session: Session, campId: string, receiptId: string, linkId: string, idempotencyKey: string): Promise<void>;

  // ---- Expenses (FIN-07, FIN-08) ----
  // GET /camps/{campId}/finance/expenses?fiscalYearId&status&committeeId&source&currency&from&to&q&cursor&limit
  financeExpenses(session: Session, campId: string, query: ExpenseQuery): Promise<ExpensePage>;
  // POST /camps/{campId}/finance/expenses (409 insufficient_funds, fiscal_year_closed, rate_missing)
  createFinanceExpense(session: Session, campId: string, input: NewExpenseInput, idempotencyKey: string): Promise<Expense>;
  // GET /camps/{campId}/finance/expenses/{expenseId}
  financeExpense(session: Session, campId: string, expenseId: string): Promise<Expense>;
  // POST /camps/{campId}/finance/expenses/{expenseId}/payments (If-Match; 403 self_approval_prohibited; 409 exceeds_outstanding, already_cancelled, fiscal_year_closed, rate_missing)
  recordFinancePayment(
    session: Session,
    campId: string,
    expenseId: string,
    input: PaymentInput,
    version: number,
    idempotencyKey: string,
  ): Promise<PaymentResult>;
  // POST /camps/{campId}/finance/expenses/{expenseId}/refunds (If-Match; 409 exceeds_paid, fiscal_year_closed, rate_missing)
  recordFinanceRefund(
    session: Session,
    campId: string,
    expenseId: string,
    input: RefundInput,
    version: number,
    idempotencyKey: string,
  ): Promise<RefundResult>;
  // POST /camps/{campId}/finance/expenses/{expenseId}/cancellation (If-Match; 409 already_cancelled, conflict when fully paid)
  cancelFinanceExpense(
    session: Session,
    campId: string,
    expenseId: string,
    reason: string,
    version: number,
    idempotencyKey: string,
  ): Promise<CancellationResult>;

  // ---- Reimbursements (FIN-09) ----
  // GET /camps/{campId}/finance/reimbursements?status&mine&committeeId&cursor&limit
  financeReimbursements(session: Session, campId: string, query: ReimbursementQuery): Promise<CountedPage<ReimbursementRow>>;

  // ---- Audit (FIN-10) ----
  // GET /camps/{campId}/finance/audit?fiscalYearId&entityType&entityId&actorId&action&from&to&cursor&limit (newest first)
  financeAudit(session: Session, campId: string, query: AuditQuery): Promise<Page<AuditEntry>>;
  // GET /camps/{campId}/finance/audit/{entryId}
  financeAuditEntry(session: Session, campId: string, entryId: string): Promise<AuditEntry>;
  // POST /camps/{campId}/finance/audit/{entryId}/reversal (reason 10–500; 409 already_reversed, not_reversible, conflict, fiscal_year_closed)
  reverseFinanceAuditEntry(session: Session, campId: string, entryId: string, reason: string, idempotencyKey: string): Promise<ReversalResult>;

  // ---- Reports and reconciliation (FIN-11) ----
  // GET /camps/{campId}/finance/reports/budget-vs-actual?fiscalYearId&committeeId&groupBy
  financeBudgetVsActual(
    session: Session,
    campId: string,
    query: { fiscalYearId?: string; committeeId?: string; groupBy?: "committee" | "category" },
  ): Promise<BudgetVsActual>;
  // GET /camps/{campId}/finance/reports/trends?fiscalYearId&committeeId (423 plan_locked reports.advanced)
  financeTrends(session: Session, campId: string, query: { fiscalYearId?: string; committeeId?: string }): Promise<Trends>;
  // GET /camps/{campId}/finance/reconciliation?fiscalYearId&scope&scopeId (scope=event: scopeId is the events-domain eventId)
  financeReconciliation(
    session: Session,
    campId: string,
    query: { fiscalYearId?: string; scope: ReconciliationScope; scopeId?: string },
  ): Promise<Reconciliation>;
  // POST /camps/{campId}/finance/reconciliation/sign-off (409 reconciliation_blocked, conflict)
  signOffFinanceReconciliation(
    session: Session,
    campId: string,
    input: { fiscalYearId: string; scope: ReconciliationScope; scopeId?: string; note?: string; reconciliationVersion: number },
    idempotencyKey: string,
  ): Promise<{ signOff: SignOff; reconciliation: Reconciliation }>;
  // POST /camps/{campId}/finance/exports (202; 423 plan_locked for trends)
  createFinanceExport(session: Session, campId: string, input: ExportInput, idempotencyKey: string): Promise<ExportJob>;
  // GET /camps/{campId}/finance/exports/{exportId}
  financeExport(session: Session, campId: string, exportId: string): Promise<ExportJob>;

  // ---- Currencies, rates, rules (FIN-04, FIN-08, FIN-09, FIN-12) ----
  // GET /camps/{campId}/finance/exchange-rates/quote?from&to&amountMinor&date (409 rate_missing)
  financeExchangeQuote(
    session: Session,
    campId: string,
    query: { from: string; to: string; amountMinor: number; date: string },
  ): Promise<ExchangeQuote>;
  // GET /camps/{campId}/finance/settings
  financeSettings(session: Session, campId: string): Promise<FinanceSettings>;
  // PATCH /camps/{campId}/finance/settings (If-Match; 409 currency_in_use; 422 base_currency_required)
  updateFinanceSettings(
    session: Session,
    campId: string,
    input: { enabledCurrencies?: string[]; policy?: Partial<FinancePolicy> },
    version: number,
    idempotencyKey: string,
  ): Promise<FinanceSettings>;
  // GET /camps/{campId}/finance/exchange-rates?currency&cursor&limit (newest effective date first)
  financeExchangeRates(
    session: Session,
    campId: string,
    query: { currency?: string; cursor?: string | null; limit?: number },
  ): Promise<Page<ExchangeRate>>;
  // POST /camps/{campId}/finance/exchange-rates (409 duplicate; 422 invalid_rate)
  createFinanceExchangeRate(
    session: Session,
    campId: string,
    input: { currency: string; rate: string; effectiveOn: string; source?: string },
    idempotencyKey: string,
  ): Promise<ExchangeRate>;
  // GET /camps/{campId}/finance/approval-rules
  financeApprovalRules(session: Session, campId: string): Promise<{ items: ApprovalRule[]; gaps: RuleGap[] }>;
  // POST /camps/{campId}/finance/approval-rules (409 rule_overlap)
  createFinanceApprovalRule(session: Session, campId: string, input: ApprovalRuleInput, idempotencyKey: string): Promise<ApprovalRule>;
  // PATCH /camps/{campId}/finance/approval-rules/{ruleId} (If-Match; 409 rule_overlap)
  updateFinanceApprovalRule(
    session: Session,
    campId: string,
    ruleId: string,
    input: Partial<ApprovalRuleInput> & { position?: number },
    version: number,
    idempotencyKey: string,
  ): Promise<ApprovalRule>;
  // DELETE /camps/{campId}/finance/approval-rules/{ruleId} (archives; in-flight requests keep their route)
  deleteFinanceApprovalRule(session: Session, campId: string, ruleId: string, idempotencyKey: string): Promise<void>;
}
