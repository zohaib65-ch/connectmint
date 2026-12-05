// Labels and display helpers for finance (client-safe; no server imports). Money formatting reuses
// src/lib/format/money (MoneyText renders through it); never compute balances here (business rule 1).

import type { StatusKey } from "@/components/shared/display/status";
import type {
  ApproverRole,
  AuditEntityType,
  Decision,
  ExpenseSourceType,
  ExpenseStatus,
  FiscalYearStatus,
  PaymentMethod,
  PreviewWarningCode,
  ReceiptStatus,
  ReconciliationCheckKey,
  ReimbursementFilter,
  RequestStatus,
  RequestType,
  StepStatus,
} from "@/lib/api/domains/finance/types";
import { formatMoney, type Money } from "@/lib/format/money";

export { formatMoney };

export const requestTypeLabels: Record<RequestType, string> = { spending: "Spending request", reimbursement: "Reimbursement" };

export const requestStatusBadge: Record<RequestStatus, { status: StatusKey; label: string }> = {
  draft: { status: "draft", label: "Draft" },
  submitted: { status: "submitted", label: "Submitted" },
  in_review: { status: "pending", label: "In review" },
  changes_requested: { status: "changes_requested", label: "Changes requested" },
  approved: { status: "approved", label: "Approved" },
  rejected: { status: "rejected", label: "Rejected" },
  withdrawn: { status: "closed", label: "Withdrawn" },
  partially_paid: { status: "partially_paid", label: "Partly paid" },
  paid: { status: "paid", label: "Paid" },
};

export const expenseStatusBadge: Record<ExpenseStatus, { status: StatusKey; label: string }> = {
  committed: { status: "submitted", label: "Committed" },
  partially_paid: { status: "partially_paid", label: "Partly paid" },
  paid: { status: "paid", label: "Paid" },
  partially_refunded: { status: "partially_paid", label: "Partly refunded" },
  refunded: { status: "refunded", label: "Refunded" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};

export const receiptStatusBadge: Record<ReceiptStatus, { status: StatusKey; label: string }> = {
  needs_review: { status: "pending", label: "Needs review" },
  reviewed: { status: "approved", label: "Reviewed" },
  rejected: { status: "rejected", label: "Rejected" },
};

export const fiscalYearStatusBadge: Record<FiscalYearStatus, { status: StatusKey; label: string }> = {
  open: { status: "active", label: "Open" },
  closing: { status: "pending", label: "Closing" },
  closed: { status: "closed", label: "Closed" },
};

export const stepStatusLabels: Record<StepStatus, string> = {
  pending: "Waiting",
  current: "Current step",
  approved: "Approved",
  rejected: "Rejected",
  changes_requested: "Changes requested",
};

export const approverRoleLabels: Record<ApproverRole, string> = {
  committee_treasurer: "Committee treasurer",
  committee_chair: "Committee chair",
  finance_officer: "Finance officer",
  camp_admin: "Camp admin",
  coordinator: "Coordinator",
};

export const decisionLabels: Record<Decision, string> = { approve: "Approved", reject: "Rejected", request_changes: "Requested changes" };

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  card: "Card",
  cash: "Cash",
  cheque: "Cheque",
  other: "Other",
};

export const expenseSourceLabels: Record<ExpenseSourceType, string> = { request: "Request", event: "Event", direct: "Direct" };

export const reimbursementFilterLabels: Record<ReimbursementFilter, string> = {
  awaiting_approval: "Awaiting approval",
  ready_to_pay: "Ready to pay",
  paid: "Paid",
  all: "All",
};

export const auditEntityLabels: Record<AuditEntityType, string> = {
  allocation: "Budget line",
  transfer: "Transfer",
  request: "Request",
  expense: "Expense",
  payment: "Payment",
  refund: "Refund",
  cancellation: "Cancellation",
  receipt: "Receipt",
  rollover: "Rollover",
  settings: "Settings",
  rule: "Approval rule",
  reconciliation: "Reconciliation",
};

/** Audit `action` keys written by the API/mock. Unknown keys fall back to the raw key via auditActionLabel. */
export const auditActionLabels: Record<string, string> = {
  "allocation.created": "Budget line created",
  "allocation.adjusted": "Allocation adjusted",
  "allocation.transferred": "Funds transferred",
  "request.submitted": "Request submitted",
  "request.step_approved": "Step approved",
  "request.approved": "Request approved",
  "request.rejected": "Request rejected",
  "request.changes_requested": "Changes requested",
  "request.withdrawn": "Request withdrawn",
  "expense.created": "Expense entered",
  "payment.recorded": "Payment recorded",
  "refund.recorded": "Refund recorded",
  "commitment.cancelled": "Commitment cancelled",
  "receipt.uploaded": "Receipt uploaded",
  "receipt.reviewed": "Receipt reviewed",
  "receipt.rejected": "Receipt rejected",
  "entry.reversed": "Reversal",
  "rollover.completed": "Fiscal year rolled over",
  "settings.updated": "Settings changed",
  "rate.added": "Exchange rate added",
  "rule.created": "Approval rule added",
  "rule.updated": "Approval rule changed",
  "rule.archived": "Approval rule archived",
  "signoff.recorded": "Closeout signed off",
};
export const auditActionLabel = (action: string) => auditActionLabels[action] ?? action;

export const reconciliationCheckLabels: Record<ReconciliationCheckKey, string> = {
  commitments_resolved: "Commitments resolved",
  actuals_match: "Actuals match",
  reimbursements_paid: "Reimbursements paid",
  receipts_reviewed: "Receipts reviewed",
  exchange_variance: "Exchange variance",
};

export const previewWarningTitles: Record<PreviewWarningCode, string> = {
  would_overdraw: "Would overdraw the budget line",
  self_excluded: "You can't approve your own request",
  no_rule_fallback: "No approval rule matches",
  above_spending_limit: "Above your spending limit",
};

/** Problem codes the finance API returns, with the alert copy screens show after a refetch (rule 9). */
export const problemMessages: Record<string, string> = {
  self_approval_prohibited: "Camp policy doesn't allow you to approve or pay your own request.",
  spending_limit_exceeded: "This is above your delegated spending limit.",
  delegation_revoked: "Your coordinator delegation has ended.",
  out_of_scope: "This committee isn't one you manage finances for.",
  insufficient_funds: "There isn't enough available in the budget line. A finance officer must add or transfer funds first.",
  already_decided: "Someone else decided this a moment ago.",
  version_mismatch: "This changed while you were working. The latest figures are shown.",
  fiscal_year_closed: "This fiscal year is closed and read-only.",
  rate_missing: "There is no exchange rate for that currency and date. Add one in Finance settings.",
  receipts_required: "Add at least one receipt for a reimbursement.",
  exceeds_outstanding: "A payment can't be more than the outstanding amount.",
  exceeds_paid: "A refund can't be more than paid minus refunded.",
  already_cancelled: "This commitment was already cancelled.",
  already_reversed: "This entry was already reversed.",
  not_reversible: "This entry can't be reversed.",
  below_spent: "You can't decrease the line below what's committed and spent.",
  reconciliation_blocked: "Items still need attention, or figures changed since the report loaded.",
  rule_overlap: "This band overlaps another rule for the same committees and request type.",
  currency_in_use: "That currency is used by open requests or unpaid expenses.",
  duplicate: "This looks like a duplicate.",
  rollover_in_progress: "This year is already closing.",
  plan_locked: "Finance is part of the Plus plan.",
};

/** "+AED 1,250.00" style signed amounts for audit `amountChange`. */
export const formatSignedMoney = (value: Money, locale?: string) => formatMoney(value, locale, { signDisplay: "exceptZero" });

/** Basis points (percentUsed) to "84.5%". Integer arithmetic only. */
export function formatBasisPoints(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const rest = Math.abs(bp % 100);
  return rest ? `${whole}.${String(rest).padStart(2, "0").replace(/0$/, "")}%` : `${whole}%`;
}

/** "1 USD = 3.6725 AED" from a decimal-string rate. */
export const formatRate = (rate: string, from: string, to: string) => `1 ${from} = ${rate} ${to}`;
