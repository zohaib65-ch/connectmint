"use server";

// Thin Server Actions over the finance service layer. Never optimistic and never queued (business rule 8): each
// returns the server's answer. Every mutation takes the form's Idempotency-Key; versioned records also take the
// `version` the screen loaded (sent as If-Match; 412 version_mismatch carries `problem.current`).

import { api, ApiError } from "@/lib/api";
import type {
  ApprovalQuery,
  ApprovalRuleInput,
  AuditQuery,
  DecisionInput,
  EditFinanceRequestInput,
  EditReceiptInput,
  ExpenseQuery,
  ExportInput,
  FinancePolicy,
  FinanceRequestQuery,
  Money,
  NewExpenseInput,
  NewFinanceRequestInput,
  NewReceiptInput,
  PaymentInput,
  ReceiptQuery,
  ReceiptReviewInput,
  ReconciliationScope,
  RefundInput,
  ReimbursementQuery,
  RequestType,
  RolloverInput,
} from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

async function call<T>(fn: (s: Awaited<ReturnType<typeof getSession>>) => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const str = (v: unknown, max = 200) => typeof v === "string" && v.length > 0 && v.length <= max;
const ver = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0;
function bad(): ActionResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      detail: "Something in the form isn't valid.",
    },
  };
}
/** Shared guard: camp, record id and Idempotency-Key are present and sane. */
const ok = (campId: string, key: string, ...ids: string[]) => str(campId, 64) && str(key, 80) && ids.every((id) => str(id, 64));

// ---- Allocations and rollover (FIN-06) ----

export async function createAllocationAction(
  campId: string,
  input: { fiscalYearId: string; committeeId: string; name: string; amount: Money; notes?: string },
  key: string,
) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.createFinanceAllocation(s, campId, input, key));
}

export async function adjustAllocationAction(
  campId: string,
  allocationId: string,
  input: { direction: "increase" | "decrease"; amount: Money; reason: string },
  version: number,
  key: string,
) {
  if (!ok(campId, key, allocationId) || !ver(version)) return bad();
  return call((s) => api.adjustFinanceAllocation(s, campId, allocationId, input, version, key));
}

export async function transferFundsAction(
  campId: string,
  input: { fromAllocationId: string; toAllocationId: string; amount: Money; reason: string },
  key: string,
) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.transferFinanceFunds(s, campId, input, key));
}

export async function previewRolloverAction(campId: string, fiscalYearId: string, key: string) {
  if (!ok(campId, key, fiscalYearId)) return bad();
  return call((s) => api.previewFinanceRollover(s, campId, fiscalYearId, key));
}

export async function rolloverAction(campId: string, fiscalYearId: string, input: RolloverInput, key: string) {
  if (!ok(campId, key, fiscalYearId)) return bad();
  return call((s) => api.rolloverFinanceYear(s, campId, fiscalYearId, input, key));
}

// ---- Lists for client-side "Load more" ----

export async function loadApprovalsAction(campId: string, query: ApprovalQuery) {
  return call((s) => api.financeApprovals(s, campId, query));
}
export async function loadRequestsAction(campId: string, query: FinanceRequestQuery) {
  return call((s) => api.financeRequests(s, campId, query));
}
export async function loadReceiptsAction(campId: string, query: ReceiptQuery) {
  return call((s) => api.financeReceipts(s, campId, query));
}
export async function loadExpensesAction(campId: string, query: ExpenseQuery) {
  return call((s) => api.financeExpenses(s, campId, query));
}
/** FIN-03 / FIN-09 PaymentDialog: the linked expense's version and outstanding amount when the dialog opens. */
export async function loadExpenseAction(campId: string, expenseId: string) {
  if (!str(campId, 64) || !str(expenseId, 64)) return bad();
  return call((s) => api.financeExpense(s, campId, expenseId));
}
export async function loadReimbursementsAction(campId: string, query: ReimbursementQuery) {
  return call((s) => api.financeReimbursements(s, campId, query));
}
export async function loadAuditAction(campId: string, query: AuditQuery) {
  return call((s) => api.financeAudit(s, campId, query));
}
export async function loadCommentsAction(campId: string, requestId: string, cursor: string | null) {
  return call((s) => api.financeRequestComments(s, campId, requestId, cursor));
}
export async function loadAllocationsAction(campId: string, query: { fiscalYearId?: string; committeeId?: string }) {
  return call((s) => api.financeAllocations(s, campId, query));
}

// ---- Requests (FIN-03, FIN-04) ----

/** FIN-04 route preview and impact; re-run when committee, line or amount changes. */
export async function previewRequestAction(
  campId: string,
  input: { type: RequestType; committeeId: string; allocationId: string; amount: Money },
) {
  return call((s) => api.previewFinanceRequest(s, campId, input));
}

export async function createRequestAction(campId: string, input: NewFinanceRequestInput, key: string) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.createFinanceRequest(s, campId, input, key));
}

export async function updateRequestAction(campId: string, requestId: string, input: EditFinanceRequestInput, version: number, key: string) {
  if (!ok(campId, key, requestId) || !ver(version)) return bad();
  return call((s) => api.updateFinanceRequest(s, campId, requestId, input, version, key));
}

export async function submitRequestAction(campId: string, requestId: string, version: number, key: string) {
  if (!ok(campId, key, requestId) || !ver(version)) return bad();
  return call((s) => api.submitFinanceRequest(s, campId, requestId, version, key));
}

export async function withdrawRequestAction(campId: string, requestId: string, version: number, key: string) {
  if (!ok(campId, key, requestId) || !ver(version)) return bad();
  return call((s) => api.withdrawFinanceRequest(s, campId, requestId, version, key));
}

/** Approve, reject (comment required) or request changes (comment required). */
export async function decideRequestAction(campId: string, requestId: string, input: DecisionInput, version: number, key: string) {
  if (!ok(campId, key, requestId) || !ver(version)) return bad();
  return call((s) => api.decideFinanceRequest(s, campId, requestId, input, version, key));
}

export async function addCommentAction(campId: string, requestId: string, body: string, key: string) {
  if (!ok(campId, key, requestId) || !str(body, 2000)) return bad();
  return call((s) => api.addFinanceRequestComment(s, campId, requestId, body, key));
}

// ---- Receipts (FIN-04, FIN-05, FIN-08) ----

/** After the shared uploader finishes (POST /uploads + complete); 409 duplicate asks for `duplicateReason`. */
export async function createReceiptAction(campId: string, input: NewReceiptInput, key: string) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.createFinanceReceipt(s, campId, input, key));
}

export async function updateReceiptAction(campId: string, receiptId: string, input: EditReceiptInput, version: number, key: string) {
  if (!ok(campId, key, receiptId) || !ver(version)) return bad();
  return call((s) => api.updateFinanceReceipt(s, campId, receiptId, input, version, key));
}

export async function deleteReceiptAction(campId: string, receiptId: string, key: string) {
  if (!ok(campId, key, receiptId)) return bad();
  return call((s) => api.deleteFinanceReceipt(s, campId, receiptId, key));
}

export async function reviewReceiptAction(campId: string, receiptId: string, input: ReceiptReviewInput, version: number, key: string) {
  if (!ok(campId, key, receiptId) || !ver(version)) return bad();
  return call((s) => api.reviewFinanceReceipt(s, campId, receiptId, input, version, key));
}

export async function linkReceiptAction(
  campId: string,
  receiptId: string,
  input: { targetType: "request" | "expense"; targetId: string },
  key: string,
) {
  if (!ok(campId, key, receiptId, input.targetId)) return bad();
  return call((s) => api.linkFinanceReceipt(s, campId, receiptId, input, key));
}

export async function unlinkReceiptAction(campId: string, receiptId: string, linkId: string, key: string) {
  if (!ok(campId, key, receiptId, linkId)) return bad();
  return call((s) => api.unlinkFinanceReceipt(s, campId, receiptId, linkId, key));
}

// ---- Expenses (FIN-07, FIN-08, FIN-09) ----

export async function createExpenseAction(campId: string, input: NewExpenseInput, key: string) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.createFinanceExpense(s, campId, input, key));
}

export async function recordPaymentAction(campId: string, expenseId: string, input: PaymentInput, version: number, key: string) {
  if (!ok(campId, key, expenseId) || !ver(version)) return bad();
  return call((s) => api.recordFinancePayment(s, campId, expenseId, input, version, key));
}

export async function recordRefundAction(campId: string, expenseId: string, input: RefundInput, version: number, key: string) {
  if (!ok(campId, key, expenseId) || !ver(version)) return bad();
  return call((s) => api.recordFinanceRefund(s, campId, expenseId, input, version, key));
}

export async function cancelCommitmentAction(campId: string, expenseId: string, reason: string, version: number, key: string) {
  if (!ok(campId, key, expenseId) || !ver(version) || !str(reason, 500)) return bad();
  return call((s) => api.cancelFinanceExpense(s, campId, expenseId, reason, version, key));
}

// ---- Audit (FIN-10) ----

export async function reverseEntryAction(campId: string, entryId: string, reason: string, key: string) {
  if (!ok(campId, key, entryId) || !str(reason, 500)) return bad();
  return call((s) => api.reverseFinanceAuditEntry(s, campId, entryId, reason, key));
}

// ---- Reports, reconciliation and exports (FIN-01, FIN-10, FIN-11) ----

export async function signOffAction(
  campId: string,
  input: { fiscalYearId: string; scope: ReconciliationScope; scopeId?: string; note?: string; reconciliationVersion: number },
  key: string,
) {
  if (!ok(campId, key, input.fiscalYearId)) return bad();
  return call((s) => api.signOffFinanceReconciliation(s, campId, input, key));
}

export async function createExportAction(campId: string, input: ExportInput, key: string) {
  if (!ok(campId, key, input.fiscalYearId)) return bad();
  return call((s) => api.createFinanceExport(s, campId, input, key));
}

/** Poll until `status` is ready or failed. */
export async function pollExportAction(campId: string, exportId: string) {
  if (!str(campId, 64) || !str(exportId, 64)) return bad();
  return call((s) => api.financeExport(s, campId, exportId));
}

// ---- Currencies, rates, rules (FIN-04, FIN-08, FIN-09, FIN-12) ----

/** Conversion quote for CurrencyAmount and the money dialogs; the UI never multiplies amounts itself. */
export async function quoteAction(campId: string, query: { from: string; to: string; amountMinor: number; date: string }) {
  return call((s) => api.financeExchangeQuote(s, campId, query));
}

export async function updateSettingsAction(
  campId: string,
  input: { enabledCurrencies?: string[]; policy?: Partial<FinancePolicy> },
  version: number,
  key: string,
) {
  if (!ok(campId, key) || !ver(version)) return bad();
  return call((s) => api.updateFinanceSettings(s, campId, input, version, key));
}

export async function createRateAction(
  campId: string,
  input: { currency: string; rate: string; effectiveOn: string; source?: string },
  key: string,
) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.createFinanceExchangeRate(s, campId, input, key));
}

export async function createRuleAction(campId: string, input: ApprovalRuleInput, key: string) {
  if (!ok(campId, key)) return bad();
  return call((s) => api.createFinanceApprovalRule(s, campId, input, key));
}

export async function updateRuleAction(
  campId: string,
  ruleId: string,
  input: Partial<ApprovalRuleInput> & { position?: number },
  version: number,
  key: string,
) {
  if (!ok(campId, key, ruleId) || !ver(version)) return bad();
  return call((s) => api.updateFinanceApprovalRule(s, campId, ruleId, input, version, key));
}

export async function archiveRuleAction(campId: string, ruleId: string, key: string) {
  if (!ok(campId, key, ruleId)) return bad();
  return call((s) => api.deleteFinanceApprovalRule(s, campId, ruleId, key));
}
