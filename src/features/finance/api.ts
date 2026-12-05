import "server-only";
import { api, ApiError } from "@/lib/api";
import type {
  ApprovalQuery,
  AuditQuery,
  ExpenseQuery,
  FinanceRequestQuery,
  ReceiptQuery,
  ReconciliationScope,
  ReimbursementQuery,
} from "@/lib/api/domains/finance/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for FIN-01..FIN-12. Each returns a Result so pages render PageState / PermissionDenied /
// PlanGate from the problem (403 forbidden or out_of_scope, 423 plan_locked) instead of throwing.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export const PAGE_SIZE = 25;

/** Every screen: fiscal years (FiscalYearSelect), the caller's limits and policy flags. */
export async function getFinanceContext(campId: string) {
  const session = await getSession();
  return result(async () => {
    const [fiscalYears, limits] = await Promise.all([api.financeFiscalYears(session, campId), api.financeMyLimits(session, campId)]);
    return { fiscalYears, limits };
  });
}

/** FIN-01: summary for a year (CCH/COO pass a committee in scope) plus the approvals waiting for the caller. */
export async function getDashboard(campId: string, query: { fiscalYearId?: string; committeeId?: string }) {
  const session = await getSession();
  return result(async () => {
    const [fiscalYears, summary, approvals] = await Promise.all([
      api.financeFiscalYears(session, campId),
      api.financeSummary(session, campId, query),
      api.financeApprovals(session, campId, { view: "mine", limit: 5 }),
    ]);
    return { fiscalYears, summary, approvals };
  });
}

/** FIN-02: one page of the approval queue. */
export async function getApprovals(campId: string, query: ApprovalQuery) {
  const session = await getSession();
  return result(() => api.financeApprovals(session, campId, { limit: PAGE_SIZE, ...query }));
}

/** FIN-03: request, comments and its audit trail. */
export async function getRequestDetail(campId: string, requestId: string) {
  const session = await getSession();
  return result(async () => {
    const request = await api.financeRequest(session, campId, requestId);
    const [comments, audit] = await Promise.all([
      api.financeRequestComments(session, campId, requestId),
      api.financeAudit(session, campId, { entityId: requestId, limit: 100 }),
    ]);
    return { request, comments: comments.items, commentsCursor: comments.nextCursor, audit: audit.items };
  });
}

/** FIN-04: limits, settings (enabled currencies) and budget lines for the request form; the draft when editing. */
export async function getRequestForm(campId: string, requestId?: string) {
  const session = await getSession();
  return result(async () => {
    const [limits, settings, allocations, request] = await Promise.all([
      api.financeMyLimits(session, campId),
      api.financeSettings(session, campId),
      api.financeAllocations(session, campId, {}),
      requestId ? api.financeRequest(session, campId, requestId) : Promise.resolve(null),
    ]);
    return { limits, settings, allocations, request };
  });
}

/** FIN-05: one page of receipts (non-FIN callers get their own only). */
export async function getReceipts(campId: string, query: ReceiptQuery) {
  const session = await getSession();
  return result(() => api.financeReceipts(session, campId, { limit: PAGE_SIZE, ...query }));
}

export async function getReceipt(campId: string, receiptId: string) {
  const session = await getSession();
  return result(() => api.financeReceipt(session, campId, receiptId));
}

export async function getRequests(campId: string, query: FinanceRequestQuery) {
  const session = await getSession();
  return result(() => api.financeRequests(session, campId, { limit: PAGE_SIZE, ...query }));
}

/** FIN-06: years, summary and allocations for a year. */
export async function getAllocations(campId: string, fiscalYearId?: string) {
  const session = await getSession();
  return result(async () => {
    const [fiscalYears, summary] = await Promise.all([api.financeFiscalYears(session, campId), api.financeSummary(session, campId, { fiscalYearId })]);
    return { fiscalYears, summary };
  });
}

/** FIN-07: expenses page with totals; allocations for the new-expense dialog. */
export async function getExpenses(campId: string, query: ExpenseQuery) {
  const session = await getSession();
  return result(async () => {
    const [fiscalYears, page, allocations] = await Promise.all([
      api.financeFiscalYears(session, campId),
      api.financeExpenses(session, campId, { limit: PAGE_SIZE, ...query }),
      api.financeAllocations(session, campId, { fiscalYearId: query.fiscalYearId, committeeId: query.committeeId }),
    ]);
    return { fiscalYears, page, allocations };
  });
}

/** FIN-08: expense, its audit trail and the settings (currency rules). */
export async function getExpenseDetail(campId: string, expenseId: string) {
  const session = await getSession();
  return result(async () => {
    const [expense, audit] = await Promise.all([
      api.financeExpense(session, campId, expenseId),
      api.financeAudit(session, campId, { entityId: expenseId, limit: 100 }),
    ]);
    return { expense, audit: audit.items };
  });
}

/** FIN-09: reimbursements page. */
export async function getReimbursements(campId: string, query: ReimbursementQuery) {
  const session = await getSession();
  return result(() => api.financeReimbursements(session, campId, { limit: PAGE_SIZE, ...query }));
}

/** FIN-10: audit page. */
export async function getAudit(campId: string, query: AuditQuery) {
  const session = await getSession();
  return result(() => api.financeAudit(session, campId, { limit: PAGE_SIZE, ...query }));
}

export async function getAuditEntry(campId: string, entryId: string) {
  const session = await getSession();
  return result(() => api.financeAuditEntry(session, campId, entryId));
}

/** FIN-11: budget vs actual and the reconciliation for a scope (event scope keyed by the events-domain eventId). */
export async function getReports(
  campId: string,
  query: { fiscalYearId?: string; committeeId?: string; groupBy?: "committee" | "category"; scope?: ReconciliationScope; scopeId?: string },
) {
  const session = await getSession();
  return result(async () => {
    const [fiscalYears, budget, reconciliation] = await Promise.all([
      api.financeFiscalYears(session, campId),
      api.financeBudgetVsActual(session, campId, { fiscalYearId: query.fiscalYearId, committeeId: query.committeeId, groupBy: query.groupBy }),
      query.scope
        ? api.financeReconciliation(session, campId, { fiscalYearId: query.fiscalYearId, scope: query.scope, scopeId: query.scopeId })
        : Promise.resolve(null),
    ]);
    return { fiscalYears, budget, reconciliation };
  });
}

/** FIN-11 Trends tab (423 plan_locked `reports.advanced` below Premium: render PlanGate). */
export async function getTrends(campId: string, query: { fiscalYearId?: string; committeeId?: string }) {
  const session = await getSession();
  return result(() => api.financeTrends(session, campId, query));
}

export async function getReconciliation(campId: string, query: { fiscalYearId?: string; scope: ReconciliationScope; scopeId?: string }) {
  const session = await getSession();
  return result(() => api.financeReconciliation(session, campId, query));
}

/** FIN-12: settings, rates and approval rules. */
export async function getFinanceSettings(campId: string, currency?: string) {
  const session = await getSession();
  return result(async () => {
    const [settings, rates, rules] = await Promise.all([
      api.financeSettings(session, campId),
      api.financeExchangeRates(session, campId, { currency, limit: 100 }),
      api.financeApprovalRules(session, campId),
    ]);
    return { settings, rates: rates.items, ratesCursor: rates.nextCursor, rules: rules.items, gaps: rules.gaps };
  });
}
