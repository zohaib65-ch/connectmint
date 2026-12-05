import "server-only";
import type { Session } from "../../contract";
import { get, post, request } from "../../http/core";
import type { FinanceApi } from "./contract";
import type { Allocation, FiscalYear } from "./types";

const etag = (version: number) => `"${version}"`;
const base = (campId: string) => `/camps/${campId}/finance`;
const seg = (id: string) => encodeURIComponent(id);

/** Every finance mutation sends the caller's Idempotency-Key, plus If-Match for versioned records. */
const send = <T>(s: Session, method: string, path: string, body: unknown, key: string, version?: number) =>
  request<T>(s, method, path, body, version === undefined ? undefined : etag(version), key).then((r) => r.data);

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const financeHttp: FinanceApi = {
  financeFiscalYears: async (s, campId) => (await get<{ items: FiscalYear[] }>(s, `${base(campId)}/fiscal-years`)).items,
  financeSummary: (s, campId, query) => get(s, `${base(campId)}/summary${qs(query)}`),
  financeMyLimits: (s, campId) => get(s, `${base(campId)}/me/limits`),
  financeAllocations: async (s, campId, query) => (await get<{ items: Allocation[] }>(s, `${base(campId)}/allocations${qs(query)}`)).items,
  createFinanceAllocation: (s, campId, input, key) => send(s, "POST", `${base(campId)}/allocations`, input, key),
  adjustFinanceAllocation: (s, campId, id, input, version, key) =>
    send(s, "POST", `${base(campId)}/allocations/${seg(id)}/adjustments`, input, key, version),
  transferFinanceFunds: (s, campId, input, key) => send(s, "POST", `${base(campId)}/allocations/transfers`, input, key),
  previewFinanceRollover: (s, campId, fyId, key) => send(s, "POST", `${base(campId)}/fiscal-years/${seg(fyId)}/rollover/preview`, {}, key),
  rolloverFinanceYear: (s, campId, fyId, input, key) => send(s, "POST", `${base(campId)}/fiscal-years/${seg(fyId)}/rollover`, input, key),

  financeApprovals: (s, campId, query) => get(s, `${base(campId)}/approvals${qs(query)}`),
  financeRequests: (s, campId, query) => get(s, `${base(campId)}/requests${qs(query)}`),
  previewFinanceRequest: (s, campId, input) => post(s, `${base(campId)}/requests/preview`, input),
  createFinanceRequest: (s, campId, input, key) => send(s, "POST", `${base(campId)}/requests`, input, key),
  financeRequest: (s, campId, id) => get(s, `${base(campId)}/requests/${seg(id)}`),
  updateFinanceRequest: (s, campId, id, input, version, key) => send(s, "PATCH", `${base(campId)}/requests/${seg(id)}`, input, key, version),
  submitFinanceRequest: (s, campId, id, version, key) => send(s, "POST", `${base(campId)}/requests/${seg(id)}/submit`, {}, key, version),
  withdrawFinanceRequest: (s, campId, id, version, key) => send(s, "POST", `${base(campId)}/requests/${seg(id)}/withdraw`, {}, key, version),
  decideFinanceRequest: (s, campId, id, input, version, key) =>
    send(s, "POST", `${base(campId)}/requests/${seg(id)}/decisions`, input, key, version),
  financeRequestComments: (s, campId, id, cursor) => get(s, `${base(campId)}/requests/${seg(id)}/comments${qs({ cursor })}`),
  addFinanceRequestComment: (s, campId, id, body, key) => send(s, "POST", `${base(campId)}/requests/${seg(id)}/comments`, { body }, key),

  financeReceipts: (s, campId, query) => get(s, `${base(campId)}/receipts${qs(query)}`),
  createFinanceReceipt: (s, campId, input, key) => send(s, "POST", `${base(campId)}/receipts`, input, key),
  financeReceipt: (s, campId, id) => get(s, `${base(campId)}/receipts/${seg(id)}`),
  updateFinanceReceipt: (s, campId, id, input, version, key) => send(s, "PATCH", `${base(campId)}/receipts/${seg(id)}`, input, key, version),
  deleteFinanceReceipt: async (s, campId, id, key) => {
    await send<void>(s, "DELETE", `${base(campId)}/receipts/${seg(id)}`, undefined, key);
  },
  reviewFinanceReceipt: (s, campId, id, input, version, key) =>
    send(s, "POST", `${base(campId)}/receipts/${seg(id)}/review`, input, key, version),
  linkFinanceReceipt: (s, campId, id, input, key) => send(s, "POST", `${base(campId)}/receipts/${seg(id)}/links`, input, key),
  unlinkFinanceReceipt: async (s, campId, id, linkId, key) => {
    await send<void>(s, "DELETE", `${base(campId)}/receipts/${seg(id)}/links/${seg(linkId)}`, undefined, key);
  },

  financeExpenses: (s, campId, query) => get(s, `${base(campId)}/expenses${qs(query)}`),
  createFinanceExpense: (s, campId, input, key) => send(s, "POST", `${base(campId)}/expenses`, input, key),
  financeExpense: (s, campId, id) => get(s, `${base(campId)}/expenses/${seg(id)}`),
  recordFinancePayment: (s, campId, id, input, version, key) =>
    send(s, "POST", `${base(campId)}/expenses/${seg(id)}/payments`, input, key, version),
  recordFinanceRefund: (s, campId, id, input, version, key) => send(s, "POST", `${base(campId)}/expenses/${seg(id)}/refunds`, input, key, version),
  cancelFinanceExpense: (s, campId, id, reason, version, key) =>
    send(s, "POST", `${base(campId)}/expenses/${seg(id)}/cancellation`, { reason }, key, version),

  financeReimbursements: (s, campId, query) => get(s, `${base(campId)}/reimbursements${qs(query)}`),

  financeAudit: (s, campId, query) => get(s, `${base(campId)}/audit${qs(query)}`),
  financeAuditEntry: (s, campId, id) => get(s, `${base(campId)}/audit/${seg(id)}`),
  reverseFinanceAuditEntry: (s, campId, id, reason, key) => send(s, "POST", `${base(campId)}/audit/${seg(id)}/reversal`, { reason }, key),

  financeBudgetVsActual: (s, campId, query) => get(s, `${base(campId)}/reports/budget-vs-actual${qs(query)}`),
  financeTrends: (s, campId, query) => get(s, `${base(campId)}/reports/trends${qs(query)}`),
  financeReconciliation: (s, campId, query) => get(s, `${base(campId)}/reconciliation${qs(query)}`),
  signOffFinanceReconciliation: (s, campId, input, key) => send(s, "POST", `${base(campId)}/reconciliation/sign-off`, input, key),
  createFinanceExport: (s, campId, input, key) => send(s, "POST", `${base(campId)}/exports`, input, key),
  financeExport: (s, campId, id) => get(s, `${base(campId)}/exports/${seg(id)}`),

  financeExchangeQuote: (s, campId, query) => get(s, `${base(campId)}/exchange-rates/quote${qs(query)}`),
  financeSettings: (s, campId) => get(s, `${base(campId)}/settings`),
  updateFinanceSettings: (s, campId, input, version, key) => send(s, "PATCH", `${base(campId)}/settings`, input, key, version),
  financeExchangeRates: (s, campId, query) => get(s, `${base(campId)}/exchange-rates${qs(query)}`),
  createFinanceExchangeRate: (s, campId, input, key) => send(s, "POST", `${base(campId)}/exchange-rates`, input, key),
  financeApprovalRules: (s, campId) => get(s, `${base(campId)}/approval-rules`),
  createFinanceApprovalRule: (s, campId, input, key) => send(s, "POST", `${base(campId)}/approval-rules`, input, key),
  updateFinanceApprovalRule: (s, campId, id, input, version, key) =>
    send(s, "PATCH", `${base(campId)}/approval-rules/${seg(id)}`, input, key, version),
  deleteFinanceApprovalRule: async (s, campId, id, key) => {
    await send<void>(s, "DELETE", `${base(campId)}/approval-rules/${seg(id)}`, undefined, key);
  },
};
