import "server-only";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { formatMoney, minorDigits, type Money } from "@/lib/format/money";
import { can, hasRole } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import { committeesForFinance } from "../committees/mock";
import { eventsDb } from "../events/mock";
import { photoPlaceholder } from "@/demo-data/maintenance";
import type { FinanceApi } from "./contract";
import {
  buildFinanceSeed,
  convertMinor,
  fiscalYearsFor,
  RATE_PATTERN,
  type RateRef,
  type StoredAllocation,
  type StoredAudit,
  type StoredExpense,
  type StoredReceipt,
  type StoredRequest,
  type StoredRule,
  type StoredYear,
} from "@/demo-data/finance";
import type {
  Allocation,
  ApprovalRule,
  ApproverRole,
  AuditEntry,
  Balances,
  BlockedAction,
  Expense,
  ExpenseStatus,
  ExpenseSummary,
  FinanceRequest,
  FiscalYear,
  PersonRef,
  Receipt,
  ReceiptSummary,
  ReceiptWithDuplicates,
  Reconciliation,
  ReconciliationScope,
  RequestAction,
  RequestStatus,
  RequestSummary,
  RequestType,
  RouteStep,
  RuleGap,
} from "./types";

const RECEIPT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic"];
const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
const MAX_RECEIPTS_PER_REQUEST = 10;
const UNDECIDED: StoredRequest["status"][] = ["draft", "submitted", "in_review", "changes_requested"];
const IN_FLIGHT: StoredRequest["status"][] = ["submitted", "in_review"];

/** Exported for other mocks (upload duplicate check); rebuilt by Reset demo data. */
export const financeDb = defineDomainStore("finance", () => ({
  ...buildFinanceSeed(Date.now()),
  seq: 1,
  nextRequestRef: 1055,
  nextExpenseRef: 2015,
  /** Bumped by every money movement: reconciliation and rollover-preview versions. */
  ledgerVersion: 1,
  idempotency: new Map<string, unknown>(),
  exports: new Map<string, { campId: string; polls: number; format: "csv" | "pdf" }>(),
}));

const db = () => financeDb();
const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
const nowIso = () => new Date().toISOString();
const reqId = () => `req_${Math.random().toString(36).slice(2, 12)}`;

/** For the core upload adapter: an earlier receipt in the camp with the same file hash (FIN-04 duplicateOf). */
export function receiptIdByHash(campId: string, sha256: string): string | undefined {
  return db().receipts.find((r) => r.campId === campId && r.sha256 === sha256)?.id;
}

// ---------------------------------------------------------------------------------------------------------------
// Problems

const planLocked = (feature: "finance" | "reports.advanced") =>
  problem(
    423,
    "plan_locked",
    "Not on your plan",
    feature === "finance" ? "Finance is part of the Plus plan." : "Advanced reports are part of the Premium plan.",
    { current: { feature } },
  );
const versionMismatch = (current: unknown) =>
  problem(
    412,
    "version_mismatch",
    "Changed by someone else",
    "Someone else changed this while you were working. Check the latest figures.",
    {
      current,
    },
  );
const fyClosed = () => problem(409, "fiscal_year_closed", "Fiscal year closed", "This fiscal year is read-only. Choose the open year.");
const rateMissing = (currency: string, date: string) =>
  problem(
    409,
    "rate_missing",
    "Exchange rate missing",
    `There is no ${currency} exchange rate effective on ${date}. Add one in Finance settings.`,
  );
const outOfScope = () => problem(403, "out_of_scope", "Outside your scope", "This committee isn't one you manage finances for.");
const keyRequired = () => problem(400, "idempotency_key_required", "Missing Idempotency-Key", "Send the request again.");
const field = (name: string, code: string, message: string) => validation([{ field: name, code, message }]);

function idem<T>(key: string, run: () => T): T {
  const cache = db().idempotency;
  if (cache.has(key)) return cache.get(key) as T;
  const result = run();
  cache.set(key, result);
  return result;
}

// ---------------------------------------------------------------------------------------------------------------
// Camp setup, caller and scope

function campRecord(campId: string) {
  return store().camps.find((c) => c.id === campId);
}

/** Camps without seeded finance data get settings, a default rule and an open year with no allocations. */
function ensureCamp(campId: string) {
  if (db().settings.some((x) => x.campId === campId)) return;
  const camp = campRecord(campId);
  const base = camp?.currency ?? "AED";
  db().settings.push({
    campId,
    baseCurrency: base,
    enabledCurrencies: [base],
    policy: { prohibitSelfApproval: true, requireReceiptsForReimbursement: true },
    version: 1,
  });
  const [open] = fiscalYearsFor(campId, Date.now(), camp?.timeZone ?? "UTC", base);
  if (open) db().years.push({ ...open, version: 1 });
  db().rules.push({
    id: nextId("frl"),
    campId,
    name: "All requests",
    position: 1,
    appliesTo: ["spending", "reimbursement"],
    committeeIds: [],
    minAmount: { amountMinor: 0, currency: base },
    steps: [{ approverRole: "finance_officer", required: 1 }],
    version: 1,
    archived: false,
  });
}

const settingsOf = (campId: string) => {
  ensureCamp(campId);
  return db().settings.find((x) => x.campId === campId)!;
};

function viewerIn(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  if (!(featuresForPlan(camp.plan) as string[]).includes("finance")) throw planLocked("finance");
  const settings = settingsOf(campId);
  const fin = hasRole(access, "finance_officer");
  const admin = can(access, "admin.access");
  const full = fin || admin;
  const committees = committeesForFinance(campId);
  const chairOf = new Set<string>();
  const treasurerOf = new Set<string>();
  for (const c of committees)
    for (const o of c.officers) if (o.personId === person.id) (o.role === "treasurer" ? treasurerOf : chairOf).add(c.id);
  const granted = access.permissions
    .filter((g) => g.key === "finance.request" && g.scope.type === "committee")
    .map((g) => (g.scope.type === "camp" ? "" : g.scope.id));
  const m = person.memberships.find((x) => x.campId === campId);
  const delegation = db().delegations.find((d) => d.campId === campId && d.personId === person.id && !d.revoked && !!m?.coordinatorArea);
  /** A delegation revoked mid-session (ADM-15 or the mock revokeCoordinatorArea control): 403 delegation_revoked. */
  const lostDelegation = delegation ? undefined : db().delegations.find((d) => d.campId === campId && d.personId === person.id);
  const requestScopes = new Set<string>([...chairOf, ...treasurerOf, ...granted, ...(delegation?.committeeIds ?? [])]);
  /** Committee figures the caller may read (CCH, treasurers, COO with a finance delegation). */
  const viewScopes = new Set<string>([...chairOf, ...treasurerOf, ...(delegation?.committeeIds ?? [])]);
  // Group admins and everyone else without a finance grant get 403 (test 19).
  if (!full && requestScopes.size === 0 && viewScopes.size === 0) throw forbidden("Finance isn't part of your role in this camp.");
  return {
    person,
    camp,
    access,
    settings,
    fin,
    admin,
    full,
    committees,
    chairOf,
    treasurerOf,
    delegation,
    lostDelegation,
    requestScopes,
    viewScopes,
  };
}
type Viewer = ReturnType<typeof viewerIn>;

const requireFull = (v: Viewer) => {
  if (!v.full) throw forbidden("Only finance officers and camp admins can do this.");
};
const requireKey = (key: string) => {
  if (!key) throw keyRequired();
};
const sees = (v: Viewer, committeeId: string) => v.full || v.viewScopes.has(committeeId);

const personRef = (id: string): PersonRef => ({ id, name: store().people.find((p) => p.id === id)?.name ?? "Former member" });
const committeeRef = (campId: string, id: string) => ({
  id,
  name: committeesForFinance(campId).find((c) => c.id === id)?.name ?? "Committee",
});
const eventRef = (campId: string, id: string) => {
  const e = eventsDb().events.find((x) => x.id === id && x.campId === campId);
  return e ? { id: e.id, title: e.title } : undefined;
};
const tzOf = (campId: string) => campRecord(campId)?.timeZone ?? "UTC";
const today = (campId: string) => localDateInZone(new Date(), tzOf(campId));
const money = (amountMinor: number, currency: string): Money => ({ amountMinor, currency });

// ---------------------------------------------------------------------------------------------------------------
// Fiscal years and exchange rates

const yearsOf = (campId: string) => {
  ensureCamp(campId);
  return db()
    .years.filter((y) => y.campId === campId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
};
const openYear = (campId: string) => yearsOf(campId).find((y) => y.status === "open");

function yearFor(campId: string, fiscalYearId?: string): StoredYear {
  const years = yearsOf(campId);
  const y = fiscalYearId ? years.find((x) => x.id === fiscalYearId) : (years.find((x) => x.status === "open") ?? years[0]);
  if (!y) throw notFound();
  return y;
}
const yearById = (id: string) => db().years.find((y) => y.id === id);
const writable = (fiscalYearId: string) => yearById(fiscalYearId)?.status === "open";
const assertWritable = (fiscalYearId: string) => {
  if (!writable(fiscalYearId)) throw fyClosed();
};
const fyOut = (y: StoredYear): FiscalYear => ({
  id: y.id,
  name: y.name,
  startDate: y.startDate,
  endDate: y.endDate,
  status: y.status,
  baseCurrency: y.baseCurrency,
  version: y.version,
});

/** The rate for `currency` → base effective on `date` (latest on or before it). */
function rateOn(campId: string, currency: string, date: string): RateRef | undefined {
  const r = db()
    .rates.filter((x) => x.campId === campId && x.currency === currency && x.effectiveOn <= date)
    .sort((a, b) => b.effectiveOn.localeCompare(a.effectiveOn) || b.addedAt.localeCompare(a.addedAt))[0];
  return r ? { rateId: r.id, value: r.rate, effectiveOn: r.effectiveOn } : undefined;
}
function requireRate(campId: string, currency: string, date: string): RateRef | undefined {
  const base = settingsOf(campId).baseCurrency;
  if (currency === base) return undefined;
  const r = rateOn(campId, currency, date);
  if (!r) throw rateMissing(currency, date);
  return r;
}
const toBase = (campId: string, amountMinor: number, currency: string, rate?: RateRef) =>
  rate ? convertMinor(amountMinor, currency, settingsOf(campId).baseCurrency, rate.value) : amountMinor;
const applied = (r?: RateRef) => (r ? { value: r.value, effectiveOn: r.effectiveOn } : undefined);

function assertCurrency(campId: string, m: Money, name = "amount") {
  if (!Number.isInteger(m.amountMinor) || m.amountMinor <= 0) throw field(name, "invalid_amount", "Enter an amount greater than zero.");
  if (!settingsOf(campId).enabledCurrencies.includes(m.currency))
    throw field(
      `${name}.currency`,
      "currency_not_enabled",
      `${m.currency} isn't enabled for this camp. Ask a finance officer to enable it.`,
    );
}

// ---------------------------------------------------------------------------------------------------------------
// Ledger figures

function expenseFigures(e: StoredExpense) {
  const base = settingsOf(e.campId).baseCurrency;
  const live = e.payments.filter((p) => !p.reversed);
  const liveRefunds = e.refunds.filter((r) => !r.reversed);
  const paid = live.reduce((n, p) => n + p.amountMinor, 0);
  const paidBase = live.reduce((n, p) => n + p.baseMinor, 0);
  const refunded = liveRefunds.reduce((n, r) => n + r.amountMinor, 0);
  const refundedBase = liveRefunds.reduce((n, r) => n + r.baseMinor, 0);
  const outstanding = e.cancellation ? 0 : Math.max(0, e.committedMinor - paid);
  const atCommit = (minor: number) => (e.rate ? convertMinor(minor, e.currency, base, e.rate.value) : minor);
  const outstandingBase = atCommit(outstanding);
  const exchangeVariance = paidBase - refundedBase - atCommit(paid - refunded);
  let status: ExpenseStatus;
  if (e.cancellation) status = "cancelled";
  else if (refunded > 0) status = refunded >= paid ? "refunded" : "partially_refunded";
  else if (paid >= e.committedMinor) status = "paid";
  else if (paid > 0) status = "partially_paid";
  else status = "committed";
  return {
    base,
    paid,
    paidBase,
    refunded,
    refundedBase,
    outstanding,
    outstandingBase,
    exchangeVariance,
    status,
    releasedBase: e.cancellation ? atCommit(e.cancellation.releasedMinor) : 0,
  };
}

function balancesFor(campId: string, allocs: StoredAllocation[]): Balances {
  const base = settingsOf(campId).baseCurrency;
  const ids = new Set(allocs.map((a) => a.id));
  let committed = 0;
  let actual = 0;
  for (const e of db().expenses)
    if (ids.has(e.allocationId)) {
      const f = expenseFigures(e);
      committed += f.outstandingBase;
      actual += f.paidBase - f.refundedBase;
    }
  const allocated = allocs.reduce((n, a) => n + a.allocatedMinor, 0);
  return {
    allocated: money(allocated, base),
    committed: money(committed, base),
    actual: money(actual, base),
    available: money(allocated - committed - actual, base),
  };
}

const availableOf = (a: StoredAllocation) => balancesFor(a.campId, [a]).available.amountMinor;

function allocationOut(a: StoredAllocation): Allocation {
  const balances = balancesFor(a.campId, [a]);
  const avail = balances.available.amountMinor;
  return {
    id: a.id,
    fiscalYearId: a.fiscalYearId,
    committee: committeeRef(a.campId, a.committeeId),
    name: a.name,
    category: a.category,
    ...(a.notes ? { notes: a.notes } : {}),
    balances,
    lowBalance: avail >= 0 && a.allocatedMinor > 0 && avail * 10 < a.allocatedMinor,
    overBudget: avail < 0,
    version: a.version,
  };
}

function findAllocation(campId: string, id: string) {
  const a = db().allocations.find((x) => x.id === id && x.campId === campId);
  if (!a) throw notFound();
  return a;
}

const bump = () => {
  db().ledgerVersion += 1;
};

function writeAudit(
  campId: string,
  fiscalYearId: string,
  actorId: string,
  e: Omit<StoredAudit, "id" | "campId" | "fiscalYearId" | "actorId" | "occurredAt" | "requestId" | "meta"> & { meta?: StoredAudit["meta"] },
) {
  const entry: StoredAudit = { id: nextId("aud"), campId, fiscalYearId, actorId, occurredAt: nowIso(), requestId: reqId(), meta: {}, ...e };
  db().audit.push(entry);
  return entry;
}

// ---------------------------------------------------------------------------------------------------------------
// Receipts projection

function receiptUrl(r: StoredReceipt, i = 0) {
  if (r.uploadId) {
    const kept = mockUploadUrl(r.uploadId);
    if (kept.startsWith("data:")) return kept;
  }
  return photoPlaceholder(r.vendor, i + r.id.length);
}

const supportsPayment = (r: StoredReceipt) => db().expenses.some((e) => e.payments.some((p) => !p.reversed && p.receiptId === r.id));

function receiptSummary(r: StoredReceipt): ReceiptSummary {
  const url = receiptUrl(r);
  return {
    id: r.id,
    fileName: r.fileName,
    contentType: r.contentType,
    thumbnailUrl: url,
    fileUrl: url,
    ...(r.contentType === "application/pdf" ? { previewImageUrl: photoPlaceholder(`${r.vendor} (page 1)`, r.id.length) } : {}),
    vendor: r.vendor,
    receiptDate: r.receiptDate,
    amount: money(r.amountMinor, r.currency),
    status: r.status,
    ...(r.duplicate ? { duplicate: r.duplicate } : {}),
  };
}

function linkReference(targetType: "request" | "expense", targetId: string) {
  return targetType === "request"
    ? (db().requests.find((x) => x.id === targetId)?.reference ?? targetId)
    : (db().expenses.find((x) => x.id === targetId)?.reference ?? targetId);
}

function receiptOut(r: StoredReceipt): Receipt {
  return {
    ...receiptSummary(r),
    ...(r.contentType === "application/pdf" ? { previewImageUrl: photoPlaceholder(`${r.vendor} (page 1)`, r.id.length) } : {}),
    currency: r.currency,
    ...(r.taxAmountMinor !== undefined ? { taxAmount: money(r.taxAmountMinor, r.currency) } : {}),
    ...(r.receiptNumber ? { receiptNumber: r.receiptNumber } : {}),
    ...(r.notes ? { notes: r.notes } : {}),
    ...(r.duplicateReason ? { duplicateReason: r.duplicateReason } : {}),
    uploadedBy: personRef(r.uploadedBy),
    uploadedAt: r.uploadedAt,
    links: r.links.map((l) => ({ ...l, reference: linkReference(l.targetType, l.targetId) })),
    ...(r.review
      ? {
          review: {
            outcome: r.review.outcome,
            by: personRef(r.review.by),
            at: r.review.at,
            ...(r.review.reason ? { reason: r.review.reason } : {}),
          },
        }
      : {}),
    supportsPayment: supportsPayment(r),
    url: receiptUrl(r),
    version: r.version,
  };
}

function possibleDuplicates(r: Pick<StoredReceipt, "id" | "campId" | "vendor" | "receiptDate" | "amountMinor" | "currency">) {
  return db()
    .receipts.filter(
      (x) =>
        x.id !== r.id &&
        x.campId === r.campId &&
        x.vendor.trim().toLowerCase() === r.vendor.trim().toLowerCase() &&
        x.amountMinor === r.amountMinor &&
        x.currency === r.currency &&
        x.receiptDate === r.receiptDate,
    )
    .map((x) => ({
      receiptId: x.id,
      vendor: x.vendor,
      receiptDate: x.receiptDate,
      amount: money(x.amountMinor, x.currency),
      ...(x.links[0] ? { linkedReference: linkReference(x.links[0].targetType, x.links[0].targetId) } : {}),
    }));
}

const withDuplicates = (r: StoredReceipt): ReceiptWithDuplicates => ({ ...receiptOut(r), possibleDuplicates: possibleDuplicates(r) });
const receiptsFor = (targetType: "request" | "expense", id: string) =>
  db().receipts.filter((r) => r.links.some((l) => l.targetType === targetType && l.targetId === id));

function findReceipt(v: Viewer, id: string) {
  const r = db().receipts.find((x) => x.id === id && x.campId === v.camp.id);
  if (!r) throw notFound();
  if (!v.full && r.uploadedBy !== v.person.id) throw forbidden("You can only open your own receipts.");
  return r;
}

// ---------------------------------------------------------------------------------------------------------------
// Approval routes and request access

function ruleMatches(rule: StoredRule, type: RequestType, committeeId: string, baseMinor: number) {
  return (
    !rule.archived &&
    rule.appliesTo.includes(type) &&
    (rule.committeeIds.length === 0 || rule.committeeIds.includes(committeeId)) &&
    baseMinor >= rule.minAmount.amountMinor &&
    (rule.maxAmount === undefined || baseMinor < rule.maxAmount.amountMinor)
  );
}

function computeRoute(
  campId: string,
  type: RequestType,
  committeeId: string,
  baseMinor: number,
): { route: RouteStep[]; fallback: boolean } {
  const rule = db()
    .rules.filter((r) => r.campId === campId)
    .sort((a, b) => a.position - b.position)
    .find((r) => ruleMatches(r, type, committeeId, baseMinor));
  const steps = rule?.steps ?? [{ approverRole: "finance_officer" as const, required: 1 }];
  return {
    route: steps.map((s, index) => ({
      index,
      approverRole: s.approverRole,
      required: s.required,
      status: index === 0 ? "current" : "pending",
      approvals: [],
    })),
    fallback: !rule,
  };
}

function eligible(v: Viewer, role: ApproverRole, committeeId: string): boolean {
  switch (role) {
    case "committee_treasurer":
      return v.treasurerOf.has(committeeId);
    case "committee_chair":
      return v.chairOf.has(committeeId);
    case "finance_officer":
      return v.fin;
    case "camp_admin":
      return v.admin;
    case "coordinator":
      return !!v.delegation?.canApprove && v.delegation.committeeIds.includes(committeeId);
  }
}

/** People other than the submitter who could decide a step (for the self_excluded preview warning). */
function holdersOf(campId: string, role: ApproverRole, committeeId: string): string[] {
  const c = committeesForFinance(campId).find((x) => x.id === committeeId);
  const roleKey = role === "finance_officer" ? "finance_officer" : role === "camp_admin" ? "camp_admin" : null;
  if (role === "committee_treasurer") return c?.officers.filter((o) => o.role === "treasurer").map((o) => o.personId) ?? [];
  if (role === "committee_chair") return c?.officers.filter((o) => o.role !== "treasurer").map((o) => o.personId) ?? [];
  if (role === "coordinator")
    return db()
      .delegations.filter((d) => d.campId === campId && d.canApprove && !d.revoked && d.committeeIds.includes(committeeId))
      .map((d) => d.personId);
  return store()
    .people.filter((p) => p.memberships.some((m) => m.campId === campId && roleKey && m.roles.includes(roleKey)))
    .map((p) => p.id);
}

function requestBase(r: StoredRequest): { baseMinor: number; rate?: RateRef } {
  const base = settingsOf(r.campId).baseCurrency;
  if (r.currency === base) return { baseMinor: r.amountMinor };
  const rate = r.rate ?? rateOn(r.campId, r.currency, today(r.campId));
  return rate ? { baseMinor: convertMinor(r.amountMinor, r.currency, base, rate.value), rate } : { baseMinor: r.amountMinor };
}

const currentStep = (r: StoredRequest) => r.route.find((s) => s.status === "current");

function delegationUsed(personId: string, campId: string, exceptId?: string) {
  const d = db().delegations.find((x) => x.campId === campId && x.personId === personId && !x.revoked);
  if (!d) return 0;
  return db()
    .requests.filter(
      (r) =>
        r.campId === campId &&
        r.submittedBy === personId &&
        r.id !== exceptId &&
        ["submitted", "in_review", "approved"].includes(r.status) &&
        d.committeeIds.includes(r.committeeId) &&
        (r.submittedAt ?? "").slice(0, 10) >= d.periodStart,
    )
    .reduce((n, r) => n + requestBase(r).baseMinor, 0);
}

/** Why the caller can't decide the current step, or null when they can. */
function decisionBlock(v: Viewer, r: StoredRequest, step: RouteStep): { code: string; reason: string } | null {
  if (v.settings.policy.prohibitSelfApproval && r.submittedBy === v.person.id)
    return {
      code: "self_approval_prohibited",
      reason: "You submitted this request, and camp policy doesn't allow approving your own requests.",
    };
  if (r.route.some((s) => s.index !== step.index && s.approvals.some((a) => a.by.id === v.person.id && a.decision === "approve")))
    return {
      code: "already_approved_step",
      reason: "You already approved an earlier step of this request. Someone else must decide this step.",
    };
  if (step.approvals.some((a) => a.by.id === v.person.id))
    return { code: "already_decided", reason: "You already recorded a decision at this step." };
  if (
    step.approverRole === "coordinator" &&
    v.delegation &&
    requestBase(r).baseMinor > v.delegation.limitMinor - delegationUsed(v.person.id, r.campId, r.id)
  )
    return { code: "spending_limit_exceeded", reason: "This amount is above what's left of your spending limit." };
  if (!writable(r.fiscalYearId)) return { code: "fiscal_year_closed", reason: "This request's fiscal year is closed." };
  return null;
}

function canView(v: Viewer, r: StoredRequest) {
  if (r.submittedBy === v.person.id) return true;
  if (r.status === "draft") return false;
  return v.full || v.viewScopes.has(r.committeeId) || r.route.some((s) => eligible(v, s.approverRole, r.committeeId));
}

function findRequest(v: Viewer, id: string) {
  const r = db().requests.find((x) => x.id === id && x.campId === v.camp.id);
  if (!r) throw notFound();
  if (!canView(v, r)) throw forbidden("Only the submitter, approvers on its route and finance officers can open this request.");
  return r;
}

function derivedStatus(r: StoredRequest): RequestStatus {
  if (r.status !== "approved" || !r.expenseId) return r.status;
  const e = db().expenses.find((x) => x.id === r.expenseId);
  if (!e) return r.status;
  const f = expenseFigures(e);
  if (f.paid >= e.committedMinor) return "paid";
  return f.paid > 0 ? "partially_paid" : "approved";
}

function payBlock(v: Viewer, r: StoredRequest): string | undefined {
  if (!v.full) return "Only finance officers and camp admins record payments.";
  if (v.settings.policy.prohibitSelfApproval && r.submittedBy === v.person.id)
    return "You submitted this request, so someone else must record its payment.";
  if (!writable(r.fiscalYearId)) return "This fiscal year is closed.";
  return undefined;
}

function requestOut(v: Viewer, r: StoredRequest): FinanceRequest {
  const base = v.settings.baseCurrency;
  const { baseMinor, rate } = requestBase(r);
  const status = derivedStatus(r);
  const expense = r.expenseId ? db().expenses.find((x) => x.id === r.expenseId) : undefined;
  const fig = expense ? expenseFigures(expense) : undefined;
  const alloc = db().allocations.find((a) => a.id === r.allocationId);
  const allowed: RequestAction[] = [];
  const blocked: BlockedAction[] = [];
  const mine = r.submittedBy === v.person.id;
  if (mine && (r.status === "draft" || r.status === "changes_requested")) allowed.push("edit", "submit");
  if (mine && IN_FLIGHT.includes(r.status)) {
    if (r.route.some((s) => s.approvals.length))
      blocked.push({ action: "withdraw", code: "already_decided", reason: "An approver has already decided a step." });
    else allowed.push("withdraw");
  }
  const step = currentStep(r);
  if (IN_FLIGHT.includes(r.status) && step && eligible(v, step.approverRole, r.committeeId)) {
    const block = decisionBlock(v, r, step);
    for (const action of ["approve", "reject", "request_changes"] as const)
      if (block && (block.code !== "spending_limit_exceeded" || action === "approve")) blocked.push({ action, ...block });
      else allowed.push(action);
  }
  if ((status === "approved" || status === "partially_paid") && fig && fig.outstanding > 0) {
    const why = payBlock(v, r);
    if (!why) allowed.push("record_payment");
    else if (v.full) blocked.push({ action: "record_payment", code: "self_approval_prohibited", reason: why });
  }
  if (r.status !== "draft") allowed.push("comment");
  const availableNow = alloc ? availableOf(alloc) : 0;
  return {
    id: r.id,
    reference: r.reference,
    type: r.type,
    status,
    title: r.title,
    description: r.description,
    amount: money(r.amountMinor, r.currency),
    ...(r.currency !== base ? { baseAmount: money(baseMinor, base), ...(rate ? { rate: applied(rate) } : {}) } : {}),
    lineItems: r.lineItems,
    committee: committeeRef(r.campId, r.committeeId),
    allocation: { id: r.allocationId, name: alloc?.name ?? "Budget line" },
    ...(r.payee ? { payee: r.payee } : {}),
    ...(r.neededBy ? { neededBy: r.neededBy } : {}),
    ...(r.eventId && eventRef(r.campId, r.eventId) ? { event: eventRef(r.campId, r.eventId) } : {}),
    submittedBy: personRef(r.submittedBy),
    ...(r.submittedAt ? { submittedAt: r.submittedAt } : {}),
    route: r.route,
    receipts: receiptsFor("request", r.id).map(receiptSummary),
    ...(UNDECIDED.includes(r.status) && alloc
      ? { impact: { availableNow: money(availableNow, base), availableAfter: money(availableNow - baseMinor, base) } }
      : {}),
    allowedActions: allowed,
    blockedActions: blocked,
    ...(r.expenseId ? { expenseId: r.expenseId } : {}),
    ...(expense && fig ? { paid: money(fig.paid, expense.currency), outstanding: money(fig.outstanding, expense.currency) } : {}),
    ...(r.latestChangeRequest ? { latestChangeRequest: r.latestChangeRequest } : {}),
    fiscalYearId: r.fiscalYearId,
    version: r.version,
  };
}

function waitingSince(r: StoredRequest) {
  const step = currentStep(r);
  if (!step) return undefined;
  const prev = r.route[step.index - 1];
  return prev?.approvals.at(-1)?.at ?? r.submittedAt;
}

function summaryOut(v: Viewer, r: StoredRequest): RequestSummary {
  const base = v.settings.baseCurrency;
  const step = currentStep(r);
  const live = IN_FLIGHT.includes(r.status) && step && eligible(v, step.approverRole, r.committeeId);
  const block = live && step ? decisionBlock(v, r, step) : null;
  return {
    id: r.id,
    reference: r.reference,
    type: r.type,
    title: r.title,
    committee: committeeRef(r.campId, r.committeeId),
    submittedBy: personRef(r.submittedBy),
    amount: money(r.amountMinor, r.currency),
    baseAmount: money(requestBase(r).baseMinor, base),
    status: derivedStatus(r),
    ...(r.submittedAt ? { submittedAt: r.submittedAt } : {}),
    ...(step && IN_FLIGHT.includes(r.status)
      ? { currentStep: { index: step.index, approverRole: step.approverRole }, waitingSince: waitingSince(r) }
      : {}),
    canDecide: !!live && !block,
    ...(block ? { cannotDecideReason: block.reason } : {}),
  };
}

function paginate<T>(items: T[], cursor: string | null | undefined, limit = 25) {
  const start = cursor ? Math.max(0, Number(cursor) || 0) : 0;
  const size = Math.min(Math.max(limit, 1), 100);
  const page = items.slice(start, start + size);
  return { items: page, nextCursor: start + size < items.length ? String(start + size) : null };
}

// ---------------------------------------------------------------------------------------------------------------
// Request validation shared by create, edit and submit

function assertRequestScope(v: Viewer, committeeId: string) {
  if (v.lostDelegation?.committeeIds.includes(committeeId) && !v.chairOf.has(committeeId) && !v.treasurerOf.has(committeeId))
    throw problem(
      403,
      "delegation_revoked",
      "Delegation ended",
      "Your coordinator delegation has ended, so you can't raise requests for this committee.",
    );
  if (!v.requestScopes.has(committeeId)) throw outOfScope();
}

function assertSubmittable(v: Viewer, r: StoredRequest) {
  const alloc = findAllocation(r.campId, r.allocationId);
  assertWritable(alloc.fiscalYearId);
  if (r.currency !== v.settings.baseCurrency) requireRate(r.campId, r.currency, today(r.campId));
  if (r.type === "reimbursement" && v.settings.policy.requireReceiptsForReimbursement && receiptsFor("request", r.id).length === 0)
    throw field("receiptIds", "receipts_required", "Add at least one receipt before submitting a reimbursement.");
  const viaDelegation =
    v.delegation?.committeeIds.includes(r.committeeId) && !v.chairOf.has(r.committeeId) && !v.treasurerOf.has(r.committeeId);
  if (viaDelegation && v.delegation) {
    const remaining = v.delegation.limitMinor - delegationUsed(v.person.id, r.campId, r.id);
    if (requestBase(r).baseMinor > remaining)
      throw problem(
        403,
        "spending_limit_exceeded",
        "Above your spending limit",
        `Your remaining delegated limit is ${formatMoney(money(Math.max(remaining, 0), v.settings.baseCurrency))}.`,
        {
          current: { remaining: money(Math.max(remaining, 0), v.settings.baseCurrency) },
        },
      );
  }
}

function validateRequestFields(
  v: Viewer,
  input: {
    title?: string;
    description?: string;
    amount?: Money;
    allocationId?: string;
    committeeId?: string;
    lineItems?: { description: string; amount: Money }[];
    eventId?: string;
  },
) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (input.title !== undefined && (input.title.trim().length < 3 || input.title.length > 120))
    errors.push({ field: "title", code: "invalid", message: "Give the request a title of 3 to 120 characters." });
  if (input.description !== undefined && input.description.length > 2000)
    errors.push({ field: "description", code: "too_long", message: "Keep the description under 2000 characters." });
  if (errors.length) throw validation(errors);
  if (input.amount) assertCurrency(v.camp.id, input.amount);
  if (input.lineItems?.length && input.amount) {
    const sum = input.lineItems.reduce((n, l) => n + l.amount.amountMinor, 0);
    if (
      input.lineItems.some((l) => l.amount.currency !== input.amount!.currency || !l.description.trim()) ||
      sum !== input.amount.amountMinor
    )
      throw field("lineItems", "line_items_mismatch", "Line items must use the request currency and add up to the total.");
  }
  if (input.allocationId) {
    const a = findAllocation(v.camp.id, input.allocationId);
    if (input.committeeId && a.committeeId !== input.committeeId)
      throw field("allocationId", "allocation_mismatch", "Choose a budget line that belongs to the chosen committee.");
    assertWritable(a.fiscalYearId);
  }
  if (input.eventId && !eventRef(v.camp.id, input.eventId)) throw field("eventId", "not_found", "Choose an event from this camp.");
}

function linkReceiptsToRequest(v: Viewer, r: StoredRequest, receiptIds: string[]) {
  if (receiptIds.length > MAX_RECEIPTS_PER_REQUEST)
    throw field("receiptIds", "too_many", `Attach up to ${MAX_RECEIPTS_PER_REQUEST} receipts.`);
  for (const rec of receiptsFor("request", r.id))
    if (!receiptIds.includes(rec.id) && !supportsPayment(rec))
      rec.links = rec.links.filter((l) => !(l.targetType === "request" && l.targetId === r.id));
  for (const id of receiptIds) {
    const rec = findReceipt(v, id);
    if (!rec.links.some((l) => l.targetType === "request" && l.targetId === r.id))
      rec.links.push({ id: nextId("rln"), targetType: "request", targetId: r.id });
  }
}

function submitInto(v: Viewer, r: StoredRequest) {
  assertSubmittable(v, r);
  const { baseMinor } = requestBase(r);
  const base = v.settings.baseCurrency;
  if (r.currency !== base) r.rate = requireRate(r.campId, r.currency, today(r.campId));
  r.route = computeRoute(r.campId, r.type, r.committeeId, r.currency === base ? r.amountMinor : baseMinor).route;
  r.status = "submitted";
  r.submittedAt = nowIso();
  r.version += 1;
  writeAudit(r.campId, r.fiscalYearId, v.person.id, {
    action: "request.submitted",
    entityType: "request",
    entityId: r.id,
    entityReference: r.reference,
    amountChange: money(r.amountMinor, r.currency),
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Expenses projection

function expenseSummary(e: StoredExpense): ExpenseSummary {
  const f = expenseFigures(e);
  const alloc = db().allocations.find((a) => a.id === e.allocationId);
  const sourceRef =
    e.source.type === "request" && e.source.id
      ? db().requests.find((r) => r.id === e.source.id)?.reference
      : e.source.type === "event" && e.source.id
        ? eventRef(e.campId, e.source.id)?.title
        : undefined;
  const atCommit = (minor: number) => (e.rate ? convertMinor(minor, e.currency, f.base, e.rate.value) : minor);
  return {
    id: e.id,
    reference: e.reference,
    description: e.description,
    committee: committeeRef(e.campId, e.committeeId),
    allocation: { id: e.allocationId, name: alloc?.name ?? "Budget line" },
    source: { type: e.source.type, ...(e.source.id ? { id: e.source.id } : {}), ...(sourceRef ? { reference: sourceRef } : {}) },
    vendor: e.vendor,
    ...(e.dueDate ? { dueDate: e.dueDate } : {}),
    status: f.status,
    committed: money(e.committedMinor, e.currency),
    paid: money(f.paid, e.currency),
    refunded: money(f.refunded, e.currency),
    outstanding: money(f.outstanding, e.currency),
    baseAmounts: {
      committed: money(atCommit(e.committedMinor), f.base),
      paid: money(f.paidBase, f.base),
      refunded: money(f.refundedBase, f.base),
      outstanding: money(f.outstandingBase, f.base),
    },
    ...(e.rate ? { rate: applied(e.rate) } : {}),
    fiscalYearId: e.fiscalYearId,
    version: e.version,
  };
}

function expenseOut(v: Viewer, e: StoredExpense): Expense {
  return {
    ...expenseSummary(e),
    payments: e.payments.map((p) => ({
      id: p.id,
      amount: money(p.amountMinor, e.currency),
      baseAmount: money(p.baseMinor, v.settings.baseCurrency),
      ...(p.rate ? { rate: applied(p.rate) } : {}),
      paidOn: p.paidOn,
      method: p.method,
      ...(p.reference ? { reference: p.reference } : {}),
      ...(p.receiptId ? { receiptId: p.receiptId } : {}),
      recordedBy: personRef(p.recordedBy),
      recordedAt: p.recordedAt,
      reversed: p.reversed,
      ...(p.reversalEntryId ? { reversalEntryId: p.reversalEntryId } : {}),
    })),
    refunds: e.refunds.map((r) => ({
      id: r.id,
      amount: money(r.amountMinor, e.currency),
      baseAmount: money(r.baseMinor, v.settings.baseCurrency),
      ...(r.rate ? { rate: applied(r.rate) } : {}),
      refundedOn: r.refundedOn,
      reason: r.reason,
      recordedBy: personRef(r.recordedBy),
      recordedAt: r.recordedAt,
      reversed: r.reversed,
      ...(r.reversalEntryId ? { reversalEntryId: r.reversalEntryId } : {}),
    })),
    receipts: receiptsFor("expense", e.id).map(receiptSummary),
    ...(e.cancellation
      ? {
          cancellation: {
            by: personRef(e.cancellation.by),
            reason: e.cancellation.reason,
            at: e.cancellation.at,
            released: money(e.cancellation.releasedMinor, e.currency),
          },
        }
      : {}),
    readOnly: !v.full || !writable(e.fiscalYearId),
  };
}

function findExpense(v: Viewer, id: string) {
  const e = db().expenses.find((x) => x.id === id && x.campId === v.camp.id);
  if (!e) throw notFound();
  if (!sees(v, e.committeeId)) throw forbidden("Only finance officers, camp admins and this committee's chair can open this expense.");
  return e;
}

function newExpense(
  campId: string,
  fields: Pick<
    StoredExpense,
    "description" | "committeeId" | "allocationId" | "source" | "vendor" | "currency" | "committedMinor" | "fiscalYearId"
  > &
    Partial<StoredExpense>,
): StoredExpense {
  const e: StoredExpense = {
    id: nextId("exp"),
    campId,
    reference: `EX-${db().nextExpenseRef++}`,
    commitBaseMinor: fields.rate
      ? convertMinor(fields.committedMinor, fields.currency, settingsOf(campId).baseCurrency, fields.rate.value)
      : fields.committedMinor,
    payments: [],
    refunds: [],
    version: 1,
    createdAt: nowIso(),
    ...fields,
  };
  db().expenses.push(e);
  return e;
}

const checkVersion = (record: { version: number }, version: number, current: () => unknown) => {
  if (record.version !== version) throw versionMismatch(current());
};

// ---------------------------------------------------------------------------------------------------------------
// Audit projection and reversals

const REVERSIBLE: StoredAudit["entityType"][] = ["allocation", "transfer", "payment", "refund", "cancellation"];

function reversibleType(a: StoredAudit) {
  return REVERSIBLE.includes(a.entityType) && !a.reversalOf && a.action !== "entry.reversed" && a.action !== "allocation.created";
}

function auditOut(v: Viewer, a: StoredAudit): AuditEntry {
  const reversible = reversibleType(a) && !a.reversedBy;
  let blockedReason: string | undefined;
  if (a.reversalOf) blockedReason = "A reversal can't itself be reversed.";
  else if (a.reversedBy) blockedReason = "This entry has already been reversed.";
  else if (!REVERSIBLE.includes(a.entityType))
    blockedReason = a.entityType === "request" ? "Approval decisions can't be reversed. Cancel the commitment instead." : undefined;
  else if (!writable(a.fiscalYearId)) blockedReason = "This entry's fiscal year is closed.";
  else if (!v.full) blockedReason = "Only finance officers and camp admins can reverse entries.";
  else if (v.settings.policy.prohibitSelfApproval && a.actorId === v.person.id)
    blockedReason = "You made this entry, so someone else must reverse it.";
  else {
    try {
      compensate(a, true);
    } catch (error) {
      blockedReason = error instanceof Error ? error.message : "Later entries depend on this one.";
    }
  }
  return {
    id: a.id,
    occurredAt: a.occurredAt,
    actor: personRef(a.actorId),
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    ...(a.entityReference ? { entityReference: a.entityReference } : {}),
    ...(a.amountChange ? { amountChange: a.amountChange } : {}),
    ...(a.before ? { before: a.before } : {}),
    ...(a.after ? { after: a.after } : {}),
    ...(a.reason ? { reason: a.reason } : {}),
    requestId: a.requestId,
    fiscalYearId: a.fiscalYearId,
    reversible,
    ...(blockedReason ? { reversalBlockedReason: blockedReason } : {}),
    ...(a.reversedBy ? { reversedBy: a.reversedBy } : {}),
    ...(a.reversalOf ? { reversalOf: a.reversalOf } : {}),
  };
}

const dependent = (detail: string) => problem(409, "conflict", "Later entries depend on this", detail);

/** Applies (or with dryRun only checks) the compensating change for a reversible entry. */
function compensate(
  a: StoredAudit,
  dryRun: boolean,
): { amountChange?: Money; before?: Record<string, unknown>; after?: Record<string, unknown> } {
  const m = a.meta;
  const sign = (a.amountChange?.amountMinor ?? 0) < 0 ? -1 : 1;
  if (a.entityType === "allocation" && m.allocationId && m.baseMinor !== undefined) {
    const alloc = db().allocations.find((x) => x.id === m.allocationId);
    if (!alloc) throw dependent("The budget line no longer exists.");
    const delta = sign * m.baseMinor;
    if (availableOf(alloc) - delta < 0) throw dependent("Reversing this would overdraw the budget line: later spending depends on it.");
    const before = { allocated: money(alloc.allocatedMinor, settingsOf(a.campId).baseCurrency) };
    if (!dryRun) {
      alloc.allocatedMinor -= delta;
      alloc.version += 1;
    }
    return {
      amountChange: money(-delta, settingsOf(a.campId).baseCurrency),
      before,
      after: { allocated: money(alloc.allocatedMinor - (dryRun ? delta : 0), settingsOf(a.campId).baseCurrency) },
    };
  }
  if (a.entityType === "transfer" && m.fromAllocationId && m.toAllocationId && m.baseMinor !== undefined) {
    const from = db().allocations.find((x) => x.id === m.fromAllocationId);
    const to = db().allocations.find((x) => x.id === m.toAllocationId);
    if (!from || !to) throw dependent("A budget line in this transfer no longer exists.");
    if (availableOf(to) < m.baseMinor) throw dependent(`${to.name} has already spent part of this transfer, so it can't be moved back.`);
    if (!dryRun) {
      to.allocatedMinor -= m.baseMinor;
      from.allocatedMinor += m.baseMinor;
      to.version += 1;
      from.version += 1;
    }
    return { amountChange: money(-m.baseMinor, settingsOf(a.campId).baseCurrency) };
  }
  const e = m.expenseId ? db().expenses.find((x) => x.id === m.expenseId) : undefined;
  if (!e) throw dependent("The expense for this entry no longer exists.");
  const f = expenseFigures(e);
  if (a.entityType === "payment" && m.paymentId) {
    const p = e.payments.find((x) => x.id === m.paymentId);
    if (!p || p.reversed) throw problem(409, "already_reversed", "Already reversed", "This payment has already been reversed.");
    if (e.cancellation) throw dependent("The commitment was cancelled after this payment. Reverse the cancellation first.");
    if (f.refunded > f.paid - p.amountMinor) throw dependent("A later refund depends on this payment. Reverse the refund first.");
    if (!dryRun) {
      p.reversed = true;
      e.version += 1;
    }
    return {
      amountChange: money(-p.amountMinor, e.currency),
      before: { paid: money(f.paid, e.currency) },
      after: { paid: money(f.paid - p.amountMinor, e.currency) },
    };
  }
  if (a.entityType === "refund" && m.refundId) {
    const r = e.refunds.find((x) => x.id === m.refundId);
    if (!r || r.reversed) throw problem(409, "already_reversed", "Already reversed", "This refund has already been reversed.");
    if (!dryRun) {
      r.reversed = true;
      e.version += 1;
    }
    return {
      amountChange: money(-r.amountMinor, e.currency),
      before: { refunded: money(f.refunded, e.currency) },
      after: { refunded: money(f.refunded - r.amountMinor, e.currency) },
    };
  }
  if (a.entityType === "cancellation" && e.cancellation) {
    const alloc = db().allocations.find((x) => x.id === e.allocationId);
    const restoreBase = e.rate
      ? convertMinor(e.cancellation.releasedMinor, e.currency, f.base, e.rate.value)
      : e.cancellation.releasedMinor;
    if (alloc && availableOf(alloc) < restoreBase)
      throw dependent("The released funds have been spent since, so the commitment can't be restored.");
    const released = e.cancellation.releasedMinor;
    if (!dryRun) {
      delete e.cancellation;
      e.version += 1;
    }
    return { amountChange: money(released, e.currency), after: { status: "restored" } };
  }
  throw problem(409, "not_reversible", "Can't be reversed", "This kind of entry can't be reversed.");
}

function findAudit(v: Viewer, id: string) {
  const a = db().audit.find((x) => x.id === id && x.campId === v.camp.id);
  if (!a) throw notFound();
  return a;
}

/** Entries a submitter may read: those about their own request and its expense. */
function ownRequestEntries(v: Viewer, entityId?: string) {
  if (!entityId) throw forbidden("Only finance officers and camp admins can read the full audit history.");
  const r = db().requests.find((x) => x.id === entityId && x.campId === v.camp.id);
  if (!r || (r.submittedBy !== v.person.id && !sees(v, r.committeeId)))
    throw forbidden("You can read the history of your own requests only.");
  return (a: StoredAudit) => a.entityId === r.id || (!!r.expenseId && (a.entityId === r.expenseId || a.meta.expenseId === r.expenseId));
}

// ---------------------------------------------------------------------------------------------------------------
// Reconciliation

function reconciliationFor(v: Viewer, fy: StoredYear, scope: ReconciliationScope, scopeId?: string): Reconciliation {
  const campId = v.camp.id;
  const base = v.settings.baseCurrency;
  let label = v.camp.name;
  let expenses = db().expenses.filter((e) => e.campId === campId && e.fiscalYearId === fy.id);
  let requests = db().requests.filter((r) => r.campId === campId && r.fiscalYearId === fy.id);
  if (scope === "committee") {
    if (!scopeId) throw field("scopeId", "required", "Choose a committee.");
    if (!sees(v, scopeId)) throw outOfScope();
    label = committeeRef(campId, scopeId).name;
    expenses = expenses.filter((e) => e.committeeId === scopeId);
    requests = requests.filter((r) => r.committeeId === scopeId);
  } else if (scope === "event") {
    const ev = scopeId ? eventsDb().events.find((e) => e.id === scopeId && e.campId === campId) : undefined;
    if (!ev) throw notFound();
    if (!v.full && !(ev.hostedBy.id && v.viewScopes.has(ev.hostedBy.id))) throw outOfScope();
    label = ev.title;
    const eventRequestIds = new Set(requests.filter((r) => r.eventId === ev.id).map((r) => r.id));
    expenses = expenses.filter(
      (e) =>
        (e.source.type === "event" && e.source.id === ev.id) ||
        (e.source.type === "request" && e.source.id && eventRequestIds.has(e.source.id)),
    );
    requests = requests.filter((r) => r.eventId === ev.id);
  } else if (!v.full) throw outOfScope();

  const blocking: Reconciliation["blockingItems"] = [];
  let committed = 0;
  let paid = 0;
  let refunded = 0;
  let cancelled = 0;
  let outstanding = 0;
  let variance = 0;
  for (const e of expenses) {
    const f = expenseFigures(e);
    committed += e.commitBaseMinor;
    paid += f.paidBase;
    refunded += f.refundedBase;
    cancelled += f.releasedBase;
    outstanding += f.outstandingBase;
    variance += f.exchangeVariance;
    const req = e.source.type === "request" ? requests.find((r) => r.id === e.source.id) : undefined;
    if (f.outstanding > 0 && req?.type !== "reimbursement")
      blocking.push({
        type: "commitment",
        id: e.id,
        reference: e.reference,
        amount: money(f.outstanding, e.currency),
        fix: "Record the remaining payment or cancel what is left of the commitment.",
      });
  }
  for (const r of requests)
    if (r.type === "reimbursement" && (derivedStatus(r) === "approved" || derivedStatus(r) === "partially_paid")) {
      const e = db().expenses.find((x) => x.id === r.expenseId);
      const f = e ? expenseFigures(e) : undefined;
      blocking.push({
        type: "reimbursement",
        id: r.id,
        reference: r.reference,
        ...(e && f ? { amount: money(f.outstanding, e.currency) } : {}),
        fix: "Pay the reimbursement in Reimbursements.",
      });
    }
  const receiptIds = new Set<string>();
  for (const e of expenses) for (const p of e.payments) if (!p.reversed && p.receiptId) receiptIds.add(p.receiptId);
  for (const id of receiptIds) {
    const rec = db().receipts.find((x) => x.id === id);
    if (rec && rec.status === "needs_review")
      blocking.push({
        type: "receipt",
        id: rec.id,
        reference: rec.fileName,
        amount: money(rec.amountMinor, rec.currency),
        fix: "Review the receipt in the Receipt center.",
      });
  }
  const count = (t: string) => blocking.filter((b) => b.type === t).length;
  const key = `${fy.id}:${scope}:${scopeId ?? ""}`;
  const so = db().signOffs.find((x) => x.key === key && x.campId === campId);
  const fmt = (minor: number) => formatMoney(money(minor, base));
  return {
    scope: { type: scope, ...(scopeId ? { id: scopeId } : {}), label },
    fiscalYearId: fy.id,
    checks: [
      {
        key: "commitments_resolved",
        passed: count("commitment") === 0,
        detail: count("commitment")
          ? `${count("commitment")} commitment(s) still have an unpaid amount.`
          : "Every commitment is paid or cancelled.",
      },
      { key: "actuals_match", passed: true, detail: "Payments and refunds match the expense ledger." },
      {
        key: "reimbursements_paid",
        passed: count("reimbursement") === 0,
        detail: count("reimbursement")
          ? `${count("reimbursement")} approved reimbursement(s) not paid yet.`
          : "Every approved reimbursement is paid.",
      },
      {
        key: "receipts_reviewed",
        passed: count("receipt") === 0,
        detail: count("receipt")
          ? `${count("receipt")} receipt(s) supporting payments need review.`
          : "Every receipt behind a payment is reviewed.",
      },
      {
        key: "exchange_variance",
        passed: true,
        detail: variance
          ? `Exchange variance of ${fmt(variance)} from rate changes between approval and payment.`
          : "No exchange variance.",
      },
    ],
    totals: {
      committedAtApproval: money(committed, base),
      paid: money(paid, base),
      refunded: money(refunded, base),
      cancelled: money(cancelled, base),
      outstanding: money(outstanding, base),
      exchangeVariance: money(variance, base),
    },
    blockingItems: blocking,
    ...(so ? { signOff: { by: personRef(so.by), at: so.at, ...(so.note ? { note: so.note } : {}) } } : {}),
    reconciliationVersion: db().ledgerVersion,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Rules

function ruleOut(r: StoredRule): ApprovalRule {
  return {
    id: r.id,
    name: r.name,
    position: r.position,
    appliesTo: r.appliesTo,
    committeeIds: r.committeeIds,
    minAmount: r.minAmount,
    ...(r.maxAmount ? { maxAmount: r.maxAmount } : {}),
    steps: r.steps,
    version: r.version,
  };
}

const activeRules = (campId: string) =>
  db()
    .rules.filter((r) => r.campId === campId && !r.archived)
    .sort((a, b) => a.position - b.position);

function overlaps(a: Pick<StoredRule, "appliesTo" | "committeeIds" | "minAmount" | "maxAmount">, b: StoredRule) {
  if (!a.appliesTo.some((t) => b.appliesTo.includes(t))) return false;
  const committees = a.committeeIds.length === 0 || b.committeeIds.length === 0 || a.committeeIds.some((c) => b.committeeIds.includes(c));
  if (!committees) return false;
  const aMax = a.maxAmount?.amountMinor ?? Number.POSITIVE_INFINITY;
  const bMax = b.maxAmount?.amountMinor ?? Number.POSITIVE_INFINITY;
  return a.minAmount.amountMinor < bMax && b.minAmount.amountMinor < aMax;
}

function ruleGaps(campId: string): RuleGap[] {
  const base = settingsOf(campId).baseCurrency;
  const committeeIds = [
    ...new Set(
      db()
        .allocations.filter((a) => a.campId === campId && writable(a.fiscalYearId))
        .map((a) => a.committeeId),
    ),
  ];
  const gaps: RuleGap[] = [];
  for (const type of ["spending", "reimbursement"] as RequestType[])
    for (const committeeId of committeeIds) {
      const rules = activeRules(campId)
        .filter((r) => r.appliesTo.includes(type) && (r.committeeIds.length === 0 || r.committeeIds.includes(committeeId)))
        .sort((a, b) => a.minAmount.amountMinor - b.minAmount.amountMinor);
      let cursor = 0;
      let gap: number | null = null;
      for (const r of rules) {
        if (r.minAmount.amountMinor > cursor) {
          gap = cursor;
          break;
        }
        cursor = Math.max(cursor, r.maxAmount?.amountMinor ?? Number.POSITIVE_INFINITY);
      }
      if (gap === null && Number.isFinite(cursor)) gap = cursor;
      if (gap !== null) gaps.push({ committeeId, type, fromAmount: money(gap, base), fallback: "finance_officer" });
    }
  return gaps;
}

function validateRule(
  campId: string,
  input: { name?: string; appliesTo?: RequestType[]; steps?: StoredRule["steps"]; minAmount?: Money; maxAmount?: Money },
) {
  const base = settingsOf(campId).baseCurrency;
  const errors: { field: string; code: string; message: string }[] = [];
  if (input.name !== undefined && (!input.name.trim() || input.name.length > 80))
    errors.push({ field: "name", code: "invalid", message: "Name the rule (up to 80 characters)." });
  if (input.appliesTo !== undefined && input.appliesTo.length === 0)
    errors.push({ field: "appliesTo", code: "required", message: "Choose at least one request type." });
  if (
    input.steps !== undefined &&
    (input.steps.length < 1 || input.steps.length > 5 || input.steps.some((s) => s.required < 1 || s.required > 3))
  )
    errors.push({ field: "steps", code: "invalid", message: "Add 1 to 5 steps, each needing 1 to 3 approvals." });
  if (input.minAmount && (input.minAmount.currency !== base || input.minAmount.amountMinor < 0))
    errors.push({ field: "minAmount", code: "invalid", message: `Enter a minimum in ${base}.` });
  if (
    input.maxAmount &&
    (input.maxAmount.currency !== base || (input.minAmount && input.maxAmount.amountMinor <= input.minAmount.amountMinor))
  )
    errors.push({ field: "maxAmount", code: "invalid", message: "The maximum must be above the minimum." });
  if (errors.length) throw validation(errors);
}

// ---------------------------------------------------------------------------------------------------------------
// Exchange quotes (fractions with BigInt, never floats)

function formatRate(num: bigint, den: bigint): string {
  const scaled = (num * BigInt(10) ** BigInt(8) * BigInt(2) + den) / (den * BigInt(2));
  const s = scaled.toString().padStart(9, "0");
  const whole = s.slice(0, -8);
  const frac = s.slice(-8).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

function rateFraction(value: string): [bigint, bigint] {
  const [w = "0", f = ""] = value.split(".");
  return [BigInt(`${w}${f}`), BigInt(10) ** BigInt(f.length)];
}

// ---------------------------------------------------------------------------------------------------------------

export const financeMock: FinanceApi = {
  // ---- Fiscal years, summary, allocations, rollover ----
  async financeFiscalYears(session, campId) {
    await delay();
    viewerIn(session, campId);
    return yearsOf(campId).map(fyOut);
  },

  async financeSummary(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const fy = yearFor(campId, query.fiscalYearId);
    if (!v.full && (!query.committeeId || !v.viewScopes.has(query.committeeId))) throw outOfScope();
    const allocs = db().allocations.filter(
      (a) => a.campId === campId && a.fiscalYearId === fy.id && (!query.committeeId || a.committeeId === query.committeeId),
    );
    const committeeIds = [...new Set(allocs.map((a) => a.committeeId))];
    return {
      fiscalYear: fyOut(fy),
      totals: balancesFor(campId, allocs),
      rows: allocs.map(allocationOut),
      subtotals: committeeIds.map((committeeId) => ({
        committeeId,
        balances: balancesFor(
          campId,
          allocs.filter((a) => a.committeeId === committeeId),
        ),
      })),
    };
  },

  async financeMyLimits(session, campId) {
    await delay();
    const v = viewerIn(session, campId);
    const base = v.settings.baseCurrency;
    const d = v.delegation;
    const used = d ? delegationUsed(v.person.id, campId) : 0;
    return {
      canRequest: v.requestScopes.size > 0 && !!openYear(campId),
      requestScopes: [...v.requestScopes].map((id) => ({ committee: committeeRef(campId, id) })),
      canApprove: v.full || v.treasurerOf.size > 0 || v.chairOf.size > 0 || !!d?.canApprove,
      ...(d
        ? {
            spendingLimit: {
              limit: money(d.limitMinor, base),
              used: money(used, base),
              remaining: money(Math.max(0, d.limitMinor - used), base),
              periodStart: d.periodStart,
              periodEnd: d.periodEnd,
              delegationId: d.id,
            },
            ...(d.canApprove ? { approvalLimit: money(Math.max(0, d.limitMinor - used), base) } : {}),
          }
        : {}),
      prohibitSelfApproval: v.settings.policy.prohibitSelfApproval,
      requireReceiptsForReimbursement: v.settings.policy.requireReceiptsForReimbursement,
    };
  },

  async financeAllocations(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const fy = yearFor(campId, query.fiscalYearId);
    if (query.committeeId && !sees(v, query.committeeId) && !v.requestScopes.has(query.committeeId)) throw outOfScope();
    return db()
      .allocations.filter(
        (a) =>
          a.campId === campId &&
          a.fiscalYearId === fy.id &&
          (!query.committeeId || a.committeeId === query.committeeId) &&
          (sees(v, a.committeeId) || v.requestScopes.has(a.committeeId)),
      )
      .map(allocationOut);
  },

  async createFinanceAllocation(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`alloc:${v.person.id}:${key}`, () => {
      const fy = yearFor(campId, input.fiscalYearId);
      assertWritable(fy.id);
      if (!v.committees.some((c) => c.id === input.committeeId))
        throw field("committeeId", "not_found", "Choose a committee from this camp.");
      if (!input.name.trim() || input.name.length > 80) throw field("name", "invalid", "Name the budget line (up to 80 characters).");
      if (input.amount.currency !== v.settings.baseCurrency || !Number.isInteger(input.amount.amountMinor) || input.amount.amountMinor < 0)
        throw field("amount", "invalid_amount", `Enter an amount in ${v.settings.baseCurrency}.`);
      if (
        db().allocations.some(
          (a) =>
            a.fiscalYearId === fy.id &&
            a.committeeId === input.committeeId &&
            a.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
        )
      )
        throw problem(409, "duplicate", "Already exists", "This committee already has a budget line with that name this year.");
      const a: StoredAllocation = {
        id: nextId("alc"),
        campId,
        fiscalYearId: fy.id,
        committeeId: input.committeeId,
        name: input.name.trim(),
        category: "General",
        ...(input.notes ? { notes: input.notes } : {}),
        allocatedMinor: input.amount.amountMinor,
        version: 1,
        createdAt: nowIso(),
      };
      db().allocations.push(a);
      writeAudit(campId, fy.id, v.person.id, {
        action: "allocation.created",
        entityType: "allocation",
        entityId: a.id,
        entityReference: a.name,
        amountChange: input.amount,
        after: { allocated: input.amount },
        meta: { allocationId: a.id, baseMinor: a.allocatedMinor },
      });
      bump();
      return allocationOut(a);
    });
  },

  async adjustFinanceAllocation(session, campId, allocationId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`adjust:${v.person.id}:${key}`, () => {
      const a = findAllocation(campId, allocationId);
      checkVersion(a, version, () => allocationOut(a));
      assertWritable(a.fiscalYearId);
      if (input.amount.currency !== v.settings.baseCurrency || !Number.isInteger(input.amount.amountMinor) || input.amount.amountMinor <= 0)
        throw field("amount", "invalid_amount", `Enter an amount in ${v.settings.baseCurrency}.`);
      if (!input.reason.trim()) throw field("reason", "required", "Say why the budget line is changing.");
      const available = availableOf(a);
      if (input.direction === "decrease" && input.amount.amountMinor > available)
        throw problem(
          409,
          "below_spent",
          "Below what's already spent",
          `You can decrease this line by at most ${formatMoney(money(Math.max(available, 0), v.settings.baseCurrency))}.`,
          {
            current: { maxDecrease: money(Math.max(available, 0), v.settings.baseCurrency) },
          },
        );
      const delta = input.direction === "increase" ? input.amount.amountMinor : -input.amount.amountMinor;
      const before = money(a.allocatedMinor, v.settings.baseCurrency);
      a.allocatedMinor += delta;
      a.version += 1;
      const entry = writeAudit(campId, a.fiscalYearId, v.person.id, {
        action: "allocation.adjusted",
        entityType: "allocation",
        entityId: a.id,
        entityReference: a.name,
        amountChange: money(delta, v.settings.baseCurrency),
        before: { allocated: before },
        after: { allocated: money(a.allocatedMinor, v.settings.baseCurrency) },
        reason: input.reason.trim(),
        meta: { allocationId: a.id, baseMinor: Math.abs(delta) },
      });
      bump();
      return { ...allocationOut(a), auditEntryId: entry.id };
    });
  },

  async transferFinanceFunds(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`transfer:${v.person.id}:${key}`, () => {
      if (input.fromAllocationId === input.toAllocationId)
        throw field("toAllocationId", "same_allocation", "Choose two different budget lines.");
      const from = findAllocation(campId, input.fromAllocationId);
      const to = findAllocation(campId, input.toAllocationId);
      if (from.fiscalYearId !== to.fiscalYearId)
        throw field("toAllocationId", "different_year", "Both budget lines must be in the same fiscal year.");
      assertWritable(from.fiscalYearId);
      if (input.amount.currency !== v.settings.baseCurrency || !Number.isInteger(input.amount.amountMinor) || input.amount.amountMinor <= 0)
        throw field("amount", "invalid_amount", `Enter an amount in ${v.settings.baseCurrency}.`);
      if (!input.reason.trim()) throw field("reason", "required", "Say why the funds are moving.");
      const available = availableOf(from);
      if (input.amount.amountMinor > available)
        throw problem(
          409,
          "insufficient_funds",
          "Not enough available",
          `${from.name} has ${formatMoney(money(available, v.settings.baseCurrency))} available.`,
          {
            current: { available: money(available, v.settings.baseCurrency) },
          },
        );
      const beforeFrom = from.allocatedMinor;
      const beforeTo = to.allocatedMinor;
      from.allocatedMinor -= input.amount.amountMinor;
      to.allocatedMinor += input.amount.amountMinor;
      from.version += 1;
      to.version += 1;
      const entry = writeAudit(campId, from.fiscalYearId, v.person.id, {
        action: "allocation.transferred",
        entityType: "transfer",
        entityId: nextId("trf"),
        entityReference: `${from.name} → ${to.name}`,
        amountChange: input.amount,
        before: { from: money(beforeFrom, v.settings.baseCurrency), to: money(beforeTo, v.settings.baseCurrency) },
        after: { from: money(from.allocatedMinor, v.settings.baseCurrency), to: money(to.allocatedMinor, v.settings.baseCurrency) },
        reason: input.reason.trim(),
        meta: { fromAllocationId: from.id, toAllocationId: to.id, baseMinor: input.amount.amountMinor },
      });
      bump();
      return { from: allocationOut(from), to: allocationOut(to), auditEntryId: entry.id };
    });
  },

  async previewFinanceRollover(session, campId, fiscalYearId, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    const fy = yearFor(campId, fiscalYearId);
    if (fy.status === "closed") throw fyClosed();
    if (fy.status === "closing") throw problem(409, "rollover_in_progress", "Rollover in progress", "This year is already closing.");
    const startDate = addDaysToLocalDate(fy.endDate, 1);
    const endDate = addDaysToLocalDate(`${Number(startDate.slice(0, 4)) + 1}${startDate.slice(4)}`, -1);
    const sy = startDate.slice(0, 4);
    const ey = endDate.slice(0, 4);
    const allocs = db().allocations.filter((a) => a.fiscalYearId === fy.id);
    const expenses = db().expenses.filter((e) => e.fiscalYearId === fy.id && expenseFigures(e).outstanding > 0);
    const requests = db().requests.filter((r) => r.fiscalYearId === fy.id && UNDECIDED.includes(r.status));
    const allocIds = new Set(allocs.map((a) => a.id));
    const unreviewed = db().receipts.filter(
      (r) =>
        r.campId === campId &&
        r.status === "needs_review" &&
        r.links.some((l) =>
          l.targetType === "expense"
            ? db().expenses.find((e) => e.id === l.targetId && allocIds.has(e.allocationId))
            : requests.some((q) => q.id === l.targetId),
        ),
    ).length;
    const warnings: { code: "receipts_unreviewed" | "requests_undecided"; count: number }[] = [];
    if (unreviewed) warnings.push({ code: "receipts_unreviewed", count: unreviewed });
    if (requests.filter((r) => r.status !== "draft").length)
      warnings.push({ code: "requests_undecided", count: requests.filter((r) => r.status !== "draft").length });
    return {
      nextYear: { name: sy === ey ? `FY ${sy}` : `FY ${sy}-${ey.slice(2)}`, startDate, endDate, baseCurrency: v.settings.baseCurrency },
      allocations: allocs.map((a) => ({
        allocationId: a.id,
        committee: committeeRef(campId, a.committeeId),
        name: a.name,
        balances: balancesFor(campId, [a]),
      })),
      movingCommitments: expenses.map((e) => ({
        expenseId: e.id,
        reference: e.reference,
        outstanding: money(expenseFigures(e).outstanding, e.currency),
      })),
      movingRequests: requests.map((r) => ({ requestId: r.id, reference: r.reference, amount: money(r.amountMinor, r.currency) })),
      warnings,
      previewVersion: db().ledgerVersion,
    };
  },

  async rolloverFinanceYear(session, campId, fiscalYearId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`rollover:${v.person.id}:${key}`, () => {
      const fy = yearFor(campId, fiscalYearId);
      if (fy.status === "closed") throw fyClosed();
      if (fy.status === "closing") throw problem(409, "rollover_in_progress", "Rollover in progress", "This year is already closing.");
      if (input.previewVersion !== db().ledgerVersion)
        throw versionMismatch({
          previewVersion: db().ledgerVersion,
          detail: "Figures changed since the preview. Preview the rollover again.",
        });
      if (input.confirmName.trim() !== fy.name) throw field("confirmName", "confirm_name_mismatch", `Type ${fy.name} exactly to confirm.`);
      const allocs = db().allocations.filter((a) => a.fiscalYearId === fy.id);
      const choices = new Map(input.allocations.map((c) => [c.allocationId, c]));
      const carry = new Map<string, number>();
      for (const a of allocs) {
        const c = choices.get(a.id);
        const available = Math.max(0, availableOf(a));
        const amount = !c || c.carryOver === "none" ? 0 : c.carryOver === "all" ? available : (c.carryOverAmount?.amountMinor ?? 0);
        if (amount < 0 || amount > available)
          throw validation([
            {
              field: `allocations.${a.id}.carryOverAmount`,
              code: "carry_over_exceeds_available",
              message: `Carry over at most the available balance of ${a.name}.`,
            },
          ]);
        carry.set(a.id, amount);
      }
      const startDate = addDaysToLocalDate(fy.endDate, 1);
      const endDate = addDaysToLocalDate(`${Number(startDate.slice(0, 4)) + 1}${startDate.slice(4)}`, -1);
      const sy = startDate.slice(0, 4);
      const ey = endDate.slice(0, 4);
      const next: StoredYear = {
        id: `fy_${campId.replace("camp_", "")}_${sy}`,
        campId,
        name: sy === ey ? `FY ${sy}` : `FY ${sy}-${ey.slice(2)}`,
        startDate,
        endDate,
        status: "open",
        baseCurrency: v.settings.baseCurrency,
        version: 1,
      };
      if (db().years.some((y) => y.id === next.id)) next.id = nextId("fy");
      db().years.push(next);
      const mapped = new Map<string, StoredAllocation>();
      const ensureNew = (a: StoredAllocation) => {
        let n = mapped.get(a.id);
        if (!n) {
          const c = choices.get(a.id);
          n = {
            ...a,
            id: nextId("alc"),
            fiscalYearId: next.id,
            allocatedMinor: (c?.copy ? a.allocatedMinor : 0) + (carry.get(a.id) ?? 0),
            version: 1,
            createdAt: nowIso(),
          };
          db().allocations.push(n);
          mapped.set(a.id, n);
        }
        return n;
      };
      for (const a of allocs) if (choices.get(a.id)?.copy || (carry.get(a.id) ?? 0) > 0) ensureNew(a);
      for (const e of db().expenses.filter((x) => x.fiscalYearId === fy.id)) {
        const f = expenseFigures(e);
        if (f.outstanding <= 0) continue;
        const src = allocs.find((a) => a.id === e.allocationId);
        if (!src) continue;
        e.cancellation = { by: v.person.id, reason: `Moved to ${next.name} at rollover`, at: nowIso(), releasedMinor: f.outstanding };
        e.version += 1;
        newExpense(campId, {
          description: e.description,
          committeeId: e.committeeId,
          allocationId: ensureNew(src).id,
          source: e.source,
          vendor: e.vendor,
          currency: e.currency,
          committedMinor: f.outstanding,
          fiscalYearId: next.id,
          ...(e.rate ? { rate: e.rate } : {}),
          ...(e.dueDate ? { dueDate: e.dueDate } : {}),
        });
      }
      for (const r of db().requests.filter((x) => x.fiscalYearId === fy.id && UNDECIDED.includes(x.status))) {
        const src = allocs.find((a) => a.id === r.allocationId);
        if (!src) continue;
        r.fiscalYearId = next.id;
        r.allocationId = ensureNew(src).id;
        r.version += 1;
      }
      fy.status = "closed";
      fy.version += 1;
      writeAudit(campId, fy.id, v.person.id, {
        action: "rollover.completed",
        entityType: "rollover",
        entityId: fy.id,
        entityReference: `${fy.name} → ${next.name}`,
      });
      bump();
      return { closedYear: fyOut(fy), openedYear: fyOut(next) };
    });
  },

  // ---- Approvals and requests ----
  async financeApprovals(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const view = query.view ?? "mine";
    if (view === "pending" && !v.full) throw forbidden("Only finance officers and camp admins see every pending request.");
    let rows = db().requests.filter((r) => r.campId === campId);
    if (view === "mine")
      rows = rows.filter(
        (r) => IN_FLIGHT.includes(r.status) && !!currentStep(r) && eligible(v, currentStep(r)!.approverRole, r.committeeId),
      );
    else if (view === "pending") rows = rows.filter((r) => IN_FLIGHT.includes(r.status));
    else rows = rows.filter((r) => r.route.some((s) => s.approvals.some((a) => a.by.id === v.person.id)));
    rows = rows.filter(
      (r) =>
        (!query.type || r.type === query.type) &&
        (!query.committeeId || r.committeeId === query.committeeId) &&
        (query.minAmount === undefined || requestBase(r).baseMinor >= query.minAmount) &&
        (query.maxAmount === undefined || requestBase(r).baseMinor <= query.maxAmount) &&
        (!query.submittedFrom || (r.submittedAt ?? "").slice(0, 10) >= query.submittedFrom) &&
        (!query.submittedTo || (r.submittedAt ?? "").slice(0, 10) <= query.submittedTo),
    );
    rows.sort((a, b) =>
      view === "decided"
        ? (b.submittedAt ?? "").localeCompare(a.submittedAt ?? "")
        : (waitingSince(a) ?? "").localeCompare(waitingSince(b) ?? ""),
    );
    const page = paginate(rows, query.cursor, query.limit);
    return { items: page.items.map((r) => summaryOut(v, r)), nextCursor: page.nextCursor, total: rows.length };
  },

  async financeRequests(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const q = query.q?.trim().toLowerCase();
    const rows = db()
      .requests.filter((r) => r.campId === campId && canView(v, r))
      .filter((r) => !query.mine || r.submittedBy === v.person.id)
      // Residents with only finance.request see their own requests (FIN-05, FIN-09).
      .filter(
        (r) =>
          v.full ||
          r.submittedBy === v.person.id ||
          v.viewScopes.has(r.committeeId) ||
          r.route.some((s) => eligible(v, s.approverRole, r.committeeId)),
      )
      .filter((r) => !query.status || derivedStatus(r) === query.status)
      .filter((r) => !query.type || r.type === query.type)
      .filter((r) => !query.committeeId || r.committeeId === query.committeeId)
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.reference.toLowerCase().includes(q))
      .sort((a, b) => (b.submittedAt ?? b.createdAt).localeCompare(a.submittedAt ?? a.createdAt));
    const page = paginate(rows, query.cursor, query.limit);
    return { items: page.items.map((r) => summaryOut(v, r)), nextCursor: page.nextCursor };
  },

  async previewFinanceRequest(session, campId, input) {
    await delay();
    const v = viewerIn(session, campId);
    assertRequestScope(v, input.committeeId);
    validateRequestFields(v, { amount: input.amount, allocationId: input.allocationId, committeeId: input.committeeId });
    const base = v.settings.baseCurrency;
    const rate = requireRate(campId, input.amount.currency, today(campId));
    const baseMinor = toBase(campId, input.amount.amountMinor, input.amount.currency, rate);
    const alloc = findAllocation(campId, input.allocationId);
    const availableNow = availableOf(alloc);
    const { route, fallback } = computeRoute(campId, input.type, input.committeeId, baseMinor);
    const warnings: { code: "would_overdraw" | "self_excluded" | "no_rule_fallback" | "above_spending_limit"; message: string }[] = [];
    if (availableNow - baseMinor < 0)
      warnings.push({
        code: "would_overdraw",
        message: "This would overdraw the budget line. A finance officer must add funds before it can be approved.",
      });
    if (fallback)
      warnings.push({ code: "no_rule_fallback", message: "No approval rule covers this amount, so a finance officer will decide." });
    if (v.settings.policy.prohibitSelfApproval && route.some((s) => eligible(v, s.approverRole, input.committeeId)))
      warnings.push({ code: "self_excluded", message: "You can't approve your own request; another approver will decide your step." });
    if (route.some((s) => holdersOf(campId, s.approverRole, input.committeeId).filter((id) => id !== v.person.id).length === 0))
      warnings.push({ code: "self_excluded", message: "One step has no approver other than you; a finance officer may need to step in." });
    if (v.delegation?.committeeIds.includes(input.committeeId) && baseMinor > v.delegation.limitMinor - delegationUsed(v.person.id, campId))
      warnings.push({ code: "above_spending_limit", message: "This is above your remaining spending limit." });
    return {
      route,
      availableNow: money(availableNow, base),
      availableAfter: money(availableNow - baseMinor, base),
      ...(input.amount.currency !== base ? { baseAmount: money(baseMinor, base) } : {}),
      warnings,
    };
  },

  async createFinanceRequest(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`request:${v.person.id}:${key}`, () => {
      assertRequestScope(v, input.committeeId);
      if (!input.description.trim()) throw field("description", "required", "Describe what the money is for.");
      validateRequestFields(v, input);
      const alloc = findAllocation(campId, input.allocationId);
      const r: StoredRequest = {
        id: nextId("req"),
        campId,
        fiscalYearId: alloc.fiscalYearId,
        reference: `FR-${db().nextRequestRef++}`,
        type: input.type,
        status: "draft",
        title: input.title.trim(),
        description: input.description.trim(),
        amountMinor: input.amount.amountMinor,
        currency: input.amount.currency,
        lineItems: (input.lineItems ?? []).map((l) => ({ id: nextId("li"), description: l.description.trim(), amount: l.amount })),
        committeeId: input.committeeId,
        allocationId: input.allocationId,
        ...(input.payee ? { payee: input.payee } : {}),
        ...(input.neededBy ? { neededBy: input.neededBy } : {}),
        ...(input.eventId ? { eventId: input.eventId } : {}),
        submittedBy: v.person.id,
        createdAt: nowIso(),
        route: [],
        version: 1,
      };
      db().requests.push(r);
      try {
        linkReceiptsToRequest(v, r, input.receiptIds);
        if (input.submit) submitInto(v, r);
      } catch (error) {
        // Nothing is created when submission fails.
        db().requests.splice(db().requests.indexOf(r), 1);
        for (const rec of db().receipts) rec.links = rec.links.filter((l) => l.targetId !== r.id);
        throw error;
      }
      return requestOut(v, r);
    });
  },

  async financeRequest(session, campId, requestId) {
    await delay();
    const v = viewerIn(session, campId);
    return requestOut(v, findRequest(v, requestId));
  },

  async updateFinanceRequest(session, campId, requestId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`edit:${v.person.id}:${key}`, () => {
      const r = findRequest(v, requestId);
      if (r.submittedBy !== v.person.id) throw forbidden("Only the submitter can edit this request.");
      checkVersion(r, version, () => requestOut(v, r));
      if (r.status !== "draft" && r.status !== "changes_requested")
        throw problem(409, "conflict", "Can't edit now", "This request can only be edited while it's a draft or has changes requested.");
      const committeeId = input.committeeId ?? r.committeeId;
      if (input.committeeId) assertRequestScope(v, committeeId);
      const amount = input.amount ?? money(r.amountMinor, r.currency);
      validateRequestFields(v, {
        ...input,
        committeeId,
        amount,
        allocationId: input.allocationId ?? r.allocationId,
        lineItems: input.lineItems ?? (input.amount ? r.lineItems : undefined),
      });
      if (input.title !== undefined) r.title = input.title.trim();
      if (input.description !== undefined) r.description = input.description.trim();
      r.amountMinor = amount.amountMinor;
      r.currency = amount.currency;
      r.committeeId = committeeId;
      if (input.allocationId) {
        r.allocationId = input.allocationId;
        r.fiscalYearId = findAllocation(campId, input.allocationId).fiscalYearId;
      }
      if (input.lineItems)
        r.lineItems = input.lineItems.map((l) => ({ id: nextId("li"), description: l.description.trim(), amount: l.amount }));
      if (input.payee !== undefined) r.payee = input.payee || undefined;
      if (input.neededBy !== undefined) r.neededBy = input.neededBy || undefined;
      if (input.eventId !== undefined) r.eventId = input.eventId || undefined;
      if (input.receiptIds) linkReceiptsToRequest(v, r, input.receiptIds);
      delete r.rate;
      r.version += 1;
      return requestOut(v, r);
    });
  },

  async submitFinanceRequest(session, campId, requestId, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`submit:${v.person.id}:${key}`, () => {
      const r = findRequest(v, requestId);
      if (r.submittedBy !== v.person.id) throw forbidden("Only the submitter can submit this request.");
      checkVersion(r, version, () => requestOut(v, r));
      if (r.status !== "draft" && r.status !== "changes_requested")
        throw problem(409, "conflict", "Already submitted", "This request has already been submitted.");
      assertRequestScope(v, r.committeeId);
      submitInto(v, r);
      return requestOut(v, r);
    });
  },

  async withdrawFinanceRequest(session, campId, requestId, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`withdraw:${v.person.id}:${key}`, () => {
      const r = findRequest(v, requestId);
      if (r.submittedBy !== v.person.id) throw forbidden("Only the submitter can withdraw this request.");
      checkVersion(r, version, () => requestOut(v, r));
      if (!IN_FLIGHT.includes(r.status) && r.status !== "changes_requested" && r.status !== "draft")
        throw problem(409, "already_decided", "Already decided", "This request has already been decided.");
      const decided = r.route.flatMap((s) => s.approvals).at(-1);
      if (IN_FLIGHT.includes(r.status) && decided)
        throw problem(409, "already_decided", "Already decided", `${decided.by.name} already approved a step, so it can't be withdrawn.`);
      r.status = "withdrawn";
      r.version += 1;
      writeAudit(campId, r.fiscalYearId, v.person.id, {
        action: "request.withdrawn",
        entityType: "request",
        entityId: r.id,
        entityReference: r.reference,
      });
      return requestOut(v, r);
    });
  },

  async decideFinanceRequest(session, campId, requestId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`decide:${v.person.id}:${key}`, () => {
      const r = findRequest(v, requestId);
      const step = currentStep(r);
      if (!IN_FLIGHT.includes(r.status) || !step) {
        const last = r.route.flatMap((s) => s.approvals).at(-1);
        const what = { approve: "approved", reject: "rejected", request_changes: "requested changes on" } as const;
        throw problem(
          409,
          "already_decided",
          "Already decided",
          last ? `${last.by.name} ${what[last.decision]} this request.` : "This request is no longer waiting for a decision.",
          {
            current: requestOut(v, r),
          },
        );
      }
      checkVersion(r, version, () => requestOut(v, r));
      if (!eligible(v, step.approverRole, r.committeeId)) throw forbidden("You aren't an approver for this step.");
      const block = decisionBlock(v, r, step);
      if (block && (block.code !== "spending_limit_exceeded" || input.decision === "approve")) {
        if (block.code === "already_decided") throw problem(409, "already_decided", "Already decided", block.reason);
        if (block.code === "fiscal_year_closed") throw fyClosed();
        throw problem(403, block.code, "Not allowed", block.reason);
      }
      if (input.decision !== "approve" && !input.comment?.trim())
        throw field(
          "comment",
          "comment_required",
          input.decision === "reject" ? "Give a reason for rejecting." : "Say what needs to change.",
        );
      if (input.comment && input.comment.length > 2000) throw field("comment", "too_long", "Keep the comment under 2000 characters.");
      const at = nowIso();
      const approval = {
        by: personRef(v.person.id),
        decision: input.decision,
        ...(input.comment?.trim() ? { comment: input.comment.trim() } : {}),
        at,
      };
      const base = v.settings.baseCurrency;
      if (input.decision === "approve") {
        const finalStep = step.approvals.length + 1 >= step.required && step.index === r.route.length - 1;
        if (finalStep) {
          const alloc = findAllocation(campId, r.allocationId);
          assertWritable(alloc.fiscalYearId);
          const rate = requireRate(campId, r.currency, today(campId));
          const baseMinor = toBase(campId, r.amountMinor, r.currency, rate);
          const available = availableOf(alloc);
          if (available - baseMinor < 0)
            throw problem(
              409,
              "insufficient_funds",
              "Not enough in the budget line",
              `Approving would overdraw ${alloc.name} by ${formatMoney(money(baseMinor - available, base))}.`,
              {
                current: { shortfall: money(baseMinor - available, base) },
              },
            );
          step.approvals.push(approval);
          step.status = "approved";
          r.status = "approved";
          if (rate) r.rate = rate;
          const e = newExpense(campId, {
            description: r.type === "reimbursement" ? `Reimbursement: ${r.title}` : r.title,
            committeeId: r.committeeId,
            allocationId: r.allocationId,
            source: { type: "request", id: r.id },
            vendor: r.payee ?? personRef(r.submittedBy).name,
            currency: r.currency,
            committedMinor: r.amountMinor,
            fiscalYearId: r.fiscalYearId,
            ...(rate ? { rate } : {}),
            ...(r.neededBy ? { dueDate: r.neededBy } : {}),
          });
          r.expenseId = e.id;
          for (const rec of receiptsFor("request", r.id))
            if (!rec.links.some((l) => l.targetType === "expense" && l.targetId === e.id))
              rec.links.push({ id: nextId("rln"), targetType: "expense", targetId: e.id });
          writeAudit(campId, r.fiscalYearId, v.person.id, {
            action: "request.approved",
            entityType: "request",
            entityId: r.id,
            entityReference: r.reference,
            amountChange: money(r.amountMinor, r.currency),
            after: { status: "approved", committed: money(baseMinor, base) },
            meta: { expenseId: e.id },
          });
          bump();
        } else {
          step.approvals.push(approval);
          if (step.approvals.length >= step.required) {
            step.status = "approved";
            const next = r.route[step.index + 1];
            if (next) next.status = "current";
          }
          r.status = "in_review";
          writeAudit(campId, r.fiscalYearId, v.person.id, {
            action: "request.step_approved",
            entityType: "request",
            entityId: r.id,
            entityReference: r.reference,
          });
        }
      } else {
        step.approvals.push(approval);
        step.status = input.decision === "reject" ? "rejected" : "changes_requested";
        r.status = input.decision === "reject" ? "rejected" : "changes_requested";
        if (input.decision === "request_changes") r.latestChangeRequest = { by: approval.by, comment: approval.comment ?? "", at };
        writeAudit(campId, r.fiscalYearId, v.person.id, {
          action: input.decision === "reject" ? "request.rejected" : "request.changes_requested",
          entityType: "request",
          entityId: r.id,
          entityReference: r.reference,
          reason: approval.comment,
        });
      }
      r.version += 1;
      return requestOut(v, r);
    });
  },

  async financeRequestComments(session, campId, requestId, cursor) {
    await delay();
    const v = viewerIn(session, campId);
    const r = findRequest(v, requestId);
    const items = db()
      .comments.filter((c) => c.requestId === r.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => ({ id: c.id, author: personRef(c.authorId), body: c.body, createdAt: c.createdAt }));
    return paginate(items, cursor, 50);
  },

  async addFinanceRequestComment(session, campId, requestId, body, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`comment:${v.person.id}:${key}`, () => {
      const r = findRequest(v, requestId);
      const text = body.trim();
      if (!text) throw field("body", "required", "Write a comment.");
      if (text.length > 2000) throw field("body", "too_long", "Keep the comment under 2000 characters.");
      const c = { id: nextId("fcm"), campId, requestId: r.id, authorId: v.person.id, body: text, createdAt: nowIso() };
      db().comments.push(c);
      return { id: c.id, author: personRef(c.authorId), body: c.body, createdAt: c.createdAt };
    });
  },

  // ---- Receipts ----
  async financeReceipts(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const q = query.q?.trim().toLowerCase();
    const rows = db()
      .receipts.filter((r) => r.campId === campId && (v.full ? !query.mine || r.uploadedBy === v.person.id : r.uploadedBy === v.person.id))
      .filter((r) => !query.status || r.status === query.status)
      .filter((r) => query.linked === undefined || r.links.length > 0 === query.linked)
      .filter((r) => !query.duplicate || !!r.duplicate)
      .filter(
        (r) =>
          !q ||
          r.vendor.toLowerCase().includes(q) ||
          r.fileName.toLowerCase().includes(q) ||
          (r.receiptNumber ?? "").toLowerCase().includes(q),
      )
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    const page = paginate(rows, query.cursor, query.limit);
    return { items: page.items.map(receiptOut), nextCursor: page.nextCursor, total: rows.length };
  },

  async createFinanceReceipt(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`receipt:${v.person.id}:${key}`, () => {
      const upload = store().uploads.get(input.uploadId);
      if (!upload || upload.campId !== campId || upload.status !== "ready")
        throw field("uploadId", "upload_not_ready", "The file is still uploading or being scanned. Try again in a moment.");
      if (!RECEIPT_TYPES.includes(upload.contentType)) throw field("uploadId", "type_not_allowed", "Upload a PDF, JPEG, PNG or HEIC file.");
      if (upload.size > RECEIPT_MAX_BYTES) throw field("uploadId", "too_large", "Receipts can be up to 10 MB.");
      const errors: { field: string; code: string; message: string }[] = [];
      if (!input.vendor.trim() || input.vendor.length > 120)
        errors.push({ field: "vendor", code: "required", message: "Enter the vendor name." });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receiptDate) || input.receiptDate > today(campId))
        errors.push({ field: "receiptDate", code: "invalid", message: "Enter the receipt date (not in the future)." });
      if (input.taxAmount && (input.taxAmount.currency !== input.amount.currency || input.taxAmount.amountMinor > input.amount.amountMinor))
        errors.push({ field: "taxAmount", code: "invalid", message: "Tax must be in the receipt currency and not more than the total." });
      if (errors.length) throw validation(errors);
      assertCurrency(campId, input.amount);
      const sha256 = upload.sha256 ?? input.uploadId;
      const sameFile = db().receipts.find((r) => r.campId === campId && r.sha256 === sha256);
      if (sameFile && !input.duplicateReason?.trim())
        throw problem(
          409,
          "duplicate",
          "Possible duplicate",
          "This file matches a receipt that was already uploaded. Give a reason to keep it anyway.",
          {
            current: { ofReceiptId: sameFile.id },
          },
        );
      const r: StoredReceipt = {
        id: nextId("rcp"),
        campId,
        fileName: upload.fileName,
        contentType: upload.contentType,
        sha256,
        uploadId: input.uploadId,
        url: mockUploadUrl(input.uploadId),
        vendor: input.vendor.trim(),
        receiptDate: input.receiptDate,
        amountMinor: input.amount.amountMinor,
        currency: input.amount.currency,
        ...(input.taxAmount ? { taxAmountMinor: input.taxAmount.amountMinor } : {}),
        ...(input.receiptNumber ? { receiptNumber: input.receiptNumber } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
        status: "needs_review",
        uploadedBy: v.person.id,
        uploadedAt: nowIso(),
        links: [],
        version: 1,
      };
      const details = possibleDuplicates(r);
      if (sameFile) r.duplicate = { ofReceiptId: sameFile.id, matchedOn: "file", reason: input.duplicateReason!.trim() };
      else if (details[0])
        r.duplicate = {
          ofReceiptId: details[0].receiptId,
          matchedOn: "details",
          ...(input.duplicateReason ? { reason: input.duplicateReason } : {}),
        };
      if (r.duplicate?.reason) r.duplicateReason = r.duplicate.reason;
      db().receipts.push(r);
      writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
        action: "receipt.uploaded",
        entityType: "receipt",
        entityId: r.id,
        entityReference: r.fileName,
        amountChange: input.amount,
      });
      return { ...receiptOut(r), possibleDuplicates: details };
    });
  },

  async financeReceipt(session, campId, receiptId) {
    await delay();
    const v = viewerIn(session, campId);
    return withDuplicates(findReceipt(v, receiptId));
  },

  async updateFinanceReceipt(session, campId, receiptId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`receipt-edit:${v.person.id}:${key}`, () => {
      const r = findReceipt(v, receiptId);
      checkVersion(r, version, () => receiptOut(r));
      if (r.status !== "needs_review") throw problem(409, "conflict", "Already reviewed", "A reviewed receipt can't be changed.");
      if (!v.full && r.uploadedBy !== v.person.id) throw forbidden();
      if (input.amount) assertCurrency(campId, input.amount);
      if (input.vendor !== undefined) {
        if (!input.vendor.trim()) throw field("vendor", "required", "Enter the vendor name.");
        r.vendor = input.vendor.trim();
      }
      if (input.receiptDate !== undefined) r.receiptDate = input.receiptDate;
      if (input.amount) {
        r.amountMinor = input.amount.amountMinor;
        r.currency = input.amount.currency;
      }
      if (input.taxAmount !== undefined) r.taxAmountMinor = input.taxAmount?.amountMinor;
      if (input.receiptNumber !== undefined) r.receiptNumber = input.receiptNumber || undefined;
      if (input.notes !== undefined) r.notes = input.notes || undefined;
      if (input.duplicateReason !== undefined && r.duplicate) {
        r.duplicateReason = input.duplicateReason;
        r.duplicate = { ...r.duplicate, reason: input.duplicateReason };
      }
      r.version += 1;
      return receiptOut(r);
    });
  },

  async deleteFinanceReceipt(session, campId, receiptId, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    const r = findReceipt(v, receiptId);
    if (r.uploadedBy !== v.person.id) throw forbidden("Only the person who uploaded this receipt can delete it.");
    if (r.links.length || r.status !== "needs_review")
      throw problem(409, "conflict", "Can't delete", "Linked or reviewed receipts can't be deleted.");
    db().receipts.splice(db().receipts.indexOf(r), 1);
  },

  async reviewFinanceReceipt(session, campId, receiptId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`receipt-review:${v.person.id}:${key}`, () => {
      const r = findReceipt(v, receiptId);
      if (v.settings.policy.prohibitSelfApproval && r.uploadedBy === v.person.id)
        throw problem(403, "self_approval_prohibited", "Not allowed", "You uploaded this receipt, so someone else must review it.");
      if (r.status !== "needs_review")
        throw problem(
          409,
          "already_decided",
          "Already reviewed",
          `This receipt was already marked ${r.status === "reviewed" ? "reviewed" : "rejected"}.`,
          { current: receiptOut(r) },
        );
      checkVersion(r, version, () => receiptOut(r));
      if (input.outcome === "rejected" && !input.reason?.trim()) throw field("reason", "required", "Say why the receipt is rejected.");
      r.status = input.outcome;
      r.review = {
        outcome: input.outcome,
        by: v.person.id,
        at: nowIso(),
        ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
      };
      r.version += 1;
      writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
        action: input.outcome === "reviewed" ? "receipt.reviewed" : "receipt.rejected",
        entityType: "receipt",
        entityId: r.id,
        entityReference: r.fileName,
        ...(input.reason ? { reason: input.reason } : {}),
      });
      bump();
      return receiptOut(r);
    });
  },

  async linkFinanceReceipt(session, campId, receiptId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    return idem(`receipt-link:${v.person.id}:${key}`, () => {
      const r = findReceipt(v, receiptId);
      let fiscalYearId: string;
      if (input.targetType === "request") {
        const target = findRequest(v, input.targetId);
        if (!v.full && target.submittedBy !== v.person.id) throw forbidden("You can link receipts to your own requests only.");
        fiscalYearId = target.fiscalYearId;
      } else {
        requireFull(v);
        fiscalYearId = findExpense(v, input.targetId).fiscalYearId;
      }
      if (r.links.some((l) => l.targetType === input.targetType && l.targetId === input.targetId))
        throw problem(409, "duplicate", "Already linked", "This receipt is already linked to that record.");
      assertWritable(fiscalYearId);
      const link = { id: nextId("rln"), targetType: input.targetType, targetId: input.targetId };
      r.links.push(link);
      r.version += 1;
      return { linkId: link.id, receipt: receiptOut(r) };
    });
  },

  async unlinkFinanceReceipt(session, campId, receiptId, linkId, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    const r = findReceipt(v, receiptId);
    const link = r.links.find((l) => l.id === linkId);
    if (!link) throw notFound();
    if (!v.full && r.uploadedBy !== v.person.id) throw forbidden();
    if (
      link.targetType === "expense" &&
      db().expenses.some((e) => e.id === link.targetId && e.payments.some((p) => !p.reversed && p.receiptId === r.id))
    )
      throw problem(
        409,
        "conflict",
        "Supports a payment",
        "supports_payment: this receipt supports a recorded payment, so it can't be unlinked.",
      );
    r.links = r.links.filter((l) => l.id !== linkId);
    r.version += 1;
  },

  // ---- Expenses ----
  async financeExpenses(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const fy = yearFor(campId, query.fiscalYearId);
    if (query.committeeId && !sees(v, query.committeeId)) throw outOfScope();
    const q = query.q?.trim().toLowerCase();
    const rows = db()
      .expenses.filter((e) => e.campId === campId && e.fiscalYearId === fy.id && sees(v, e.committeeId))
      .filter((e) => !query.committeeId || e.committeeId === query.committeeId)
      .filter((e) => {
        if (!query.status) return true;
        const st = expenseFigures(e).status;
        return query.status === "open" ? st === "committed" || st === "partially_paid" : st === query.status;
      })
      .filter((e) => !query.source || e.source.type === query.source)
      .filter((e) => !query.currency || e.currency === query.currency)
      .filter((e) => !query.from || e.createdAt.slice(0, 10) >= query.from)
      .filter((e) => !query.to || e.createdAt.slice(0, 10) <= query.to)
      .filter(
        (e) => !q || e.description.toLowerCase().includes(q) || e.reference.toLowerCase().includes(q) || e.vendor.toLowerCase().includes(q),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const base = v.settings.baseCurrency;
    const sums = rows.map(expenseSummary).reduce(
      (t, e) => ({
        committed: t.committed + e.baseAmounts.committed.amountMinor,
        paid: t.paid + e.baseAmounts.paid.amountMinor,
        outstanding: t.outstanding + e.baseAmounts.outstanding.amountMinor,
      }),
      { committed: 0, paid: 0, outstanding: 0 },
    );
    const page = paginate(rows, query.cursor, query.limit);
    return {
      items: page.items.map(expenseSummary),
      nextCursor: page.nextCursor,
      total: rows.length,
      totals: { committed: money(sums.committed, base), paid: money(sums.paid, base), outstanding: money(sums.outstanding, base) },
    };
  },

  async createFinanceExpense(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`expense:${v.person.id}:${key}`, () => {
      const alloc = findAllocation(campId, input.allocationId);
      assertWritable(alloc.fiscalYearId);
      if (!input.description.trim()) throw field("description", "required", "Describe the expense.");
      if (!input.vendor.trim()) throw field("vendor", "required", "Enter the vendor.");
      assertCurrency(campId, input.amount);
      const rate = requireRate(campId, input.amount.currency, today(campId));
      const baseMinor = toBase(campId, input.amount.amountMinor, input.amount.currency, rate);
      const available = availableOf(alloc);
      if (available - baseMinor < 0)
        throw problem(
          409,
          "insufficient_funds",
          "Not enough in the budget line",
          `This would overdraw ${alloc.name} by ${formatMoney(money(baseMinor - available, v.settings.baseCurrency))}.`,
          {
            current: { shortfall: money(baseMinor - available, v.settings.baseCurrency) },
          },
        );
      const e = newExpense(campId, {
        description: input.description.trim(),
        committeeId: alloc.committeeId,
        allocationId: alloc.id,
        source: { type: "direct" },
        vendor: input.vendor.trim(),
        currency: input.amount.currency,
        committedMinor: input.amount.amountMinor,
        fiscalYearId: alloc.fiscalYearId,
        ...(rate ? { rate } : {}),
        ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      });
      for (const id of input.receiptIds ?? []) {
        const rec = findReceipt(v, id);
        rec.links.push({ id: nextId("rln"), targetType: "expense", targetId: e.id });
      }
      writeAudit(campId, e.fiscalYearId, v.person.id, {
        action: "expense.created",
        entityType: "expense",
        entityId: e.id,
        entityReference: e.reference,
        amountChange: input.amount,
        meta: { expenseId: e.id },
      });
      bump();
      return expenseOut(v, e);
    });
  },

  async financeExpense(session, campId, expenseId) {
    await delay();
    const v = viewerIn(session, campId);
    return expenseOut(v, findExpense(v, expenseId));
  },

  async recordFinancePayment(session, campId, expenseId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`payment:${v.person.id}:${key}`, () => {
      const e = findExpense(v, expenseId);
      if (e.cancellation)
        throw problem(
          409,
          "already_cancelled",
          "Commitment cancelled",
          "This commitment was cancelled, so no more payments can be recorded.",
          { current: expenseOut(v, e) },
        );
      checkVersion(e, version, () => expenseOut(v, e));
      assertWritable(e.fiscalYearId);
      const source = e.source.type === "request" ? db().requests.find((r) => r.id === e.source.id) : undefined;
      if (source && v.settings.policy.prohibitSelfApproval && source.submittedBy === v.person.id)
        throw problem(
          403,
          "self_approval_prohibited",
          "Not allowed",
          "You submitted this request, so someone else must record its payment.",
        );
      if (input.amount.currency !== e.currency || !Number.isInteger(input.amount.amountMinor) || input.amount.amountMinor <= 0)
        throw field("amount", "invalid_amount", `Enter an amount in ${e.currency}.`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn) || input.paidOn > today(campId))
        throw field("paidOn", "invalid", "Enter the payment date (not in the future).");
      const f = expenseFigures(e);
      if (input.amount.amountMinor > f.outstanding)
        throw problem(
          409,
          "exceeds_outstanding",
          "More than outstanding",
          `The outstanding amount is ${formatMoney(money(f.outstanding, e.currency))}.`,
          {
            current: { outstanding: money(f.outstanding, e.currency) },
          },
        );
      const rate = requireRate(campId, e.currency, input.paidOn);
      if (input.receiptId) {
        const rec = findReceipt(v, input.receiptId);
        if (!rec.links.some((l) => l.targetType === "expense" && l.targetId === e.id))
          rec.links.push({ id: nextId("rln"), targetType: "expense", targetId: e.id });
      }
      const p = {
        id: nextId("fpay"),
        amountMinor: input.amount.amountMinor,
        baseMinor: toBase(campId, input.amount.amountMinor, e.currency, rate),
        ...(rate ? { rate } : {}),
        paidOn: input.paidOn,
        method: input.method,
        ...(input.reference ? { reference: input.reference } : {}),
        ...(input.receiptId ? { receiptId: input.receiptId } : {}),
        recordedBy: v.person.id,
        recordedAt: nowIso(),
        reversed: false,
      };
      e.payments.push(p);
      e.version += 1;
      const entry = writeAudit(campId, e.fiscalYearId, v.person.id, {
        action: "payment.recorded",
        entityType: "payment",
        entityId: p.id,
        entityReference: e.reference,
        amountChange: input.amount,
        before: { paid: money(f.paid, e.currency) },
        after: { paid: money(f.paid + p.amountMinor, e.currency) },
        meta: { expenseId: e.id, paymentId: p.id },
      });
      bump();
      const out = expenseOut(v, e);
      return { payment: out.payments.find((x) => x.id === p.id)!, expense: out, auditEntryId: entry.id };
    });
  },

  async recordFinanceRefund(session, campId, expenseId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`refund:${v.person.id}:${key}`, () => {
      const e = findExpense(v, expenseId);
      checkVersion(e, version, () => expenseOut(v, e));
      assertWritable(e.fiscalYearId);
      if (input.amount.currency !== e.currency || !Number.isInteger(input.amount.amountMinor) || input.amount.amountMinor <= 0)
        throw field("amount", "invalid_amount", `Enter an amount in ${e.currency}.`);
      if (!input.reason.trim()) throw field("reason", "required", "Say why the money came back.");
      const f = expenseFigures(e);
      if (input.amount.amountMinor > f.paid - f.refunded)
        throw problem(
          409,
          "exceeds_paid",
          "More than paid",
          `At most ${formatMoney(money(f.paid - f.refunded, e.currency))} can be refunded.`,
          {
            current: { refundable: money(f.paid - f.refunded, e.currency) },
          },
        );
      const rate = requireRate(campId, e.currency, input.refundedOn);
      const r = {
        id: nextId("fref"),
        amountMinor: input.amount.amountMinor,
        baseMinor: toBase(campId, input.amount.amountMinor, e.currency, rate),
        ...(rate ? { rate } : {}),
        refundedOn: input.refundedOn,
        reason: input.reason.trim(),
        recordedBy: v.person.id,
        recordedAt: nowIso(),
        reversed: false,
      };
      e.refunds.push(r);
      e.version += 1;
      const entry = writeAudit(campId, e.fiscalYearId, v.person.id, {
        action: "refund.recorded",
        entityType: "refund",
        entityId: r.id,
        entityReference: e.reference,
        amountChange: input.amount,
        reason: r.reason,
        meta: { expenseId: e.id, refundId: r.id },
      });
      bump();
      const out = expenseOut(v, e);
      return { refund: out.refunds.find((x) => x.id === r.id)!, expense: out, auditEntryId: entry.id };
    });
  },

  async cancelFinanceExpense(session, campId, expenseId, reason, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`cancel:${v.person.id}:${key}`, () => {
      const e = findExpense(v, expenseId);
      if (e.cancellation)
        throw problem(
          409,
          "already_cancelled",
          "Already cancelled",
          `${personRef(e.cancellation.by).name} already cancelled this commitment.`,
          { current: expenseOut(v, e) },
        );
      checkVersion(e, version, () => expenseOut(v, e));
      assertWritable(e.fiscalYearId);
      if (!reason.trim()) throw field("reason", "required", "Say why the commitment is cancelled.");
      const f = expenseFigures(e);
      if (f.outstanding <= 0) throw problem(409, "conflict", "Fully paid", "A fully paid expense can't be cancelled.");
      e.cancellation = { by: v.person.id, reason: reason.trim(), at: nowIso(), releasedMinor: f.outstanding };
      e.version += 1;
      const entry = writeAudit(campId, e.fiscalYearId, v.person.id, {
        action: "commitment.cancelled",
        entityType: "cancellation",
        entityId: e.id,
        entityReference: e.reference,
        amountChange: money(-f.outstandingBase, v.settings.baseCurrency),
        reason: reason.trim(),
        meta: { expenseId: e.id },
      });
      bump();
      return { expense: expenseOut(v, e), released: money(f.outstanding, e.currency), auditEntryId: entry.id };
    });
  },

  // ---- Reimbursements ----
  async financeReimbursements(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const filter = query.status ?? "all";
    const rows = db()
      .requests.filter((r) => r.campId === campId && r.type === "reimbursement" && r.status !== "draft")
      .filter((r) => (v.full ? !query.mine || r.submittedBy === v.person.id : r.submittedBy === v.person.id))
      .filter((r) => !query.committeeId || r.committeeId === query.committeeId)
      .map((r) => {
        const status = derivedStatus(r);
        const e = r.expenseId ? db().expenses.find((x) => x.id === r.expenseId) : undefined;
        const f = e ? expenseFigures(e) : undefined;
        const ready = (status === "approved" || status === "partially_paid") && !!f && f.outstanding > 0;
        const why = ready ? payBlock(v, r) : "Not ready to pay.";
        return {
          r,
          status,
          ready,
          row: {
            requestId: r.id,
            reference: r.reference,
            submittedBy: personRef(r.submittedBy),
            committee: committeeRef(campId, r.committeeId),
            amount: money(r.amountMinor, r.currency),
            paid: money(f?.paid ?? 0, r.currency),
            outstanding: money(f ? f.outstanding : ["rejected", "withdrawn"].includes(r.status) ? 0 : r.amountMinor, r.currency),
            ...(r.submittedAt ? { submittedAt: r.submittedAt } : {}),
            status,
            ...(r.expenseId ? { expenseId: r.expenseId } : {}),
            canPay: ready && !why,
            ...(why && v.full ? { cannotPayReason: why } : {}),
          },
        };
      })
      .filter((x) =>
        filter === "all"
          ? true
          : filter === "awaiting_approval"
            ? ["submitted", "in_review", "changes_requested"].includes(x.status)
            : filter === "ready_to_pay"
              ? x.ready
              : x.status === "paid",
      )
      .sort((a, b) => (b.r.submittedAt ?? "").localeCompare(a.r.submittedAt ?? ""));
    const page = paginate(rows, query.cursor, query.limit);
    return { items: page.items.map((x) => x.row), nextCursor: page.nextCursor, total: rows.length };
  },

  // ---- Audit ----
  async financeAudit(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const own = v.full ? null : ownRequestEntries(v, query.entityId);
    const rows = db()
      .audit.filter((a) => a.campId === campId)
      .filter((a) => (own ? own(a) : !query.entityId || a.entityId === query.entityId || a.meta.expenseId === query.entityId))
      .filter((a) => !query.fiscalYearId || a.fiscalYearId === query.fiscalYearId)
      .filter((a) => !query.entityType || a.entityType === query.entityType)
      .filter((a) => !query.actorId || a.actorId === query.actorId)
      .filter((a) => !query.action || a.action === query.action)
      .filter((a) => !query.from || a.occurredAt.slice(0, 10) >= query.from)
      .filter((a) => !query.to || a.occurredAt.slice(0, 10) <= query.to)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const page = paginate(rows, query.cursor, query.limit ?? 50);
    return { items: page.items.map((a) => auditOut(v, a)), nextCursor: page.nextCursor };
  },

  async financeAuditEntry(session, campId, entryId) {
    await delay();
    const v = viewerIn(session, campId);
    const a = findAudit(v, entryId);
    if (!v.full) {
      const own = ownRequestEntries(v, a.meta.expenseId ? db().requests.find((r) => r.expenseId === a.meta.expenseId)?.id : a.entityId);
      if (!own(a)) throw forbidden();
    }
    return auditOut(v, a);
  },

  async reverseFinanceAuditEntry(session, campId, entryId, reason, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`reverse:${v.person.id}:${key}`, () => {
      const a = findAudit(v, entryId);
      const text = reason.trim();
      if (text.length < 10 || text.length > 500) throw field("reason", "invalid_length", "Give a reason of 10 to 500 characters.");
      if (a.reversedBy)
        throw problem(
          409,
          "already_reversed",
          "Already reversed",
          `${personRef(db().audit.find((x) => x.id === a.reversedBy!.entryId)?.actorId ?? "").name} already reversed this entry.`,
          { current: auditOut(v, a) },
        );
      if (!reversibleType(a))
        throw problem(
          409,
          "not_reversible",
          "Can't be reversed",
          a.entityType === "request"
            ? "Approval decisions can't be reversed. Cancel the commitment instead."
            : "This entry can't be reversed.",
        );
      if (v.settings.policy.prohibitSelfApproval && a.actorId === v.person.id)
        throw problem(403, "self_approval_prohibited", "Not allowed", "You made this entry, so someone else must reverse it.");
      assertWritable(a.fiscalYearId);
      const change = compensate(a, false);
      const reversal = writeAudit(campId, a.fiscalYearId, v.person.id, {
        action: "entry.reversed",
        entityType: a.entityType,
        entityId: a.entityId,
        ...(a.entityReference ? { entityReference: a.entityReference } : {}),
        ...(change.amountChange ? { amountChange: change.amountChange } : {}),
        ...(change.before ? { before: change.before } : {}),
        ...(change.after ? { after: change.after } : {}),
        reason: text,
        reversalOf: a.id,
        meta: a.meta,
      });
      a.reversedBy = { entryId: reversal.id, at: reversal.occurredAt };
      if (a.entityType === "payment" || a.entityType === "refund") {
        const e = db().expenses.find((x) => x.id === a.meta.expenseId);
        const item =
          a.entityType === "payment"
            ? e?.payments.find((p) => p.id === a.meta.paymentId)
            : e?.refunds.find((r) => r.id === a.meta.refundId);
        if (item) item.reversalEntryId = reversal.id;
      }
      bump();
      return { reversal: auditOut(v, reversal), original: auditOut(v, a) };
    });
  },

  // ---- Reports ----
  async financeBudgetVsActual(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const fy = yearFor(campId, query.fiscalYearId);
    if (!v.full && (!query.committeeId || !v.viewScopes.has(query.committeeId))) throw outOfScope();
    const allocs = db().allocations.filter(
      (a) => a.campId === campId && a.fiscalYearId === fy.id && (!query.committeeId || a.committeeId === query.committeeId),
    );
    const groupBy = query.groupBy ?? "committee";
    const keys = [...new Set(allocs.map((a) => (groupBy === "committee" ? a.committeeId : a.category)))];
    const base = v.settings.baseCurrency;
    const rows = keys.map((key) => {
      const balances = balancesFor(
        campId,
        allocs.filter((a) => (groupBy === "committee" ? a.committeeId : a.category) === key),
      );
      const used = balances.committed.amountMinor + balances.actual.amountMinor;
      return {
        key,
        label: groupBy === "committee" ? committeeRef(campId, key).name : key,
        balances,
        variance: money(balances.allocated.amountMinor - balances.actual.amountMinor, base),
        percentUsed: balances.allocated.amountMinor > 0 ? Math.floor((used * 10_000) / balances.allocated.amountMinor) : 0,
      };
    });
    return { rows, totals: balancesFor(campId, allocs) };
  },

  async financeTrends(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    if (!(featuresForPlan(v.camp.plan) as string[]).includes("reports.advanced")) throw planLocked("reports.advanced");
    const fy = yearFor(campId, query.fiscalYearId);
    if (!v.full && (!query.committeeId || !v.viewScopes.has(query.committeeId))) throw outOfScope();
    const base = v.settings.baseCurrency;
    const end = [fy.endDate, today(campId)].sort()[0]!.slice(0, 7);
    const months: string[] = [];
    for (let m = fy.startDate.slice(0, 7); m <= end;) {
      months.push(m);
      const [y, mo] = m.split("-").map(Number) as [number, number];
      m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
    }
    const expenses = db().expenses.filter(
      (e) => e.campId === campId && e.fiscalYearId === fy.id && (!query.committeeId || e.committeeId === query.committeeId),
    );
    const committeeIds = [...new Set(expenses.map((e) => e.committeeId))];
    return {
      months: months.map((month) => ({
        month,
        series: committeeIds.map((committeeId) => {
          let actual = 0;
          for (const e of expenses.filter((x) => x.committeeId === committeeId)) {
            for (const p of e.payments) if (!p.reversed && p.paidOn.startsWith(month)) actual += p.baseMinor;
            for (const r of e.refunds) if (!r.reversed && r.refundedOn.startsWith(month)) actual -= r.baseMinor;
          }
          return { committeeId, label: committeeRef(campId, committeeId).name, actual: money(actual, base) };
        }),
      })),
    };
  },

  async financeReconciliation(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    return reconciliationFor(v, yearFor(campId, query.fiscalYearId), query.scope, query.scopeId);
  },

  async signOffFinanceReconciliation(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`signoff:${v.person.id}:${key}`, () => {
      const fy = yearFor(campId, input.fiscalYearId);
      const before = reconciliationFor(v, fy, input.scope, input.scopeId);
      if (before.signOff) throw problem(409, "conflict", "Already signed off", "This scope has already been signed off.");
      if (input.reconciliationVersion !== before.reconciliationVersion || before.blockingItems.length)
        throw problem(
          409,
          "reconciliation_blocked",
          "Can't sign off yet",
          before.blockingItems.length
            ? `${before.blockingItems.length} item(s) still need attention.`
            : "Figures changed since you loaded the report. Check them again.",
          {
            current: before,
          },
        );
      const so = {
        key: `${fy.id}:${input.scope}:${input.scopeId ?? ""}`,
        campId,
        by: v.person.id,
        at: nowIso(),
        ...(input.note ? { note: input.note } : {}),
      };
      db().signOffs.push(so);
      if (input.scope === "event" && input.scopeId) {
        const ev = eventsDb().events.find((e) => e.id === input.scopeId && e.campId === campId);
        if (ev && ev.closeout) ev.closeout.reconciled = true;
      }
      writeAudit(campId, fy.id, v.person.id, {
        action: "signoff.recorded",
        entityType: "reconciliation",
        entityId: input.scopeId ?? fy.id,
        entityReference: before.scope.label,
        after: { scope: input.scope, ...(input.scopeId ? { scopeId: input.scopeId } : {}) },
        ...(input.note ? { reason: input.note } : {}),
      });
      return {
        signOff: { by: personRef(so.by), at: so.at, ...(so.note ? { note: so.note } : {}) },
        reconciliation: reconciliationFor(v, fy, input.scope, input.scopeId),
      };
    });
  },

  async createFinanceExport(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireKey(key);
    if (input.kind === "trends" && !(featuresForPlan(v.camp.plan) as string[]).includes("reports.advanced"))
      throw planLocked("reports.advanced");
    if (!v.full && (!input.committeeId || !v.viewScopes.has(input.committeeId))) throw outOfScope();
    if (input.kind === "audit") requireFull(v);
    return idem(`export:${v.person.id}:${key}`, () => {
      yearFor(campId, input.fiscalYearId);
      const exportId = nextId("fexp");
      db().exports.set(exportId, { campId, polls: 0, format: input.format });
      return { exportId, status: "queued" as const };
    });
  },

  async financeExport(session, campId, exportId) {
    await delay();
    viewerIn(session, campId);
    const job = db().exports.get(exportId);
    if (!job || job.campId !== campId) throw notFound();
    job.polls += 1;
    if (job.polls < 2) return { exportId, status: "running" };
    return {
      exportId,
      status: "ready",
      url: `mock-export:${exportId}.${job.format}`,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    };
  },

  // ---- Currencies, rates, rules ----
  async financeExchangeQuote(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    const base = v.settings.baseCurrency;
    const amount = money(query.amountMinor, query.from);
    if (!Number.isInteger(query.amountMinor)) throw field("amountMinor", "invalid_amount", "Amounts are whole minor units.");
    if (query.from === query.to) return { amount, converted: amount, rate: "1", effectiveOn: query.date };
    // Every rate is quoted against base: from → base → to, as a single fraction.
    let num = BigInt(1);
    let den = BigInt(1);
    let effectiveOn = query.date;
    if (query.from !== base) {
      const r = rateOn(campId, query.from, query.date);
      if (!r) throw rateMissing(query.from, query.date);
      const [n, d] = rateFraction(r.value);
      num *= n;
      den *= d;
      effectiveOn = r.effectiveOn;
    }
    if (query.to !== base) {
      const r = rateOn(campId, query.to, query.date);
      if (!r) throw rateMissing(query.to, query.date);
      const [n, d] = rateFraction(r.value);
      num *= d;
      den *= n;
      if (r.effectiveOn < effectiveOn) effectiveOn = r.effectiveOn;
    }
    const shift = minorDigits(query.to) - minorDigits(query.from);
    let n = BigInt(query.amountMinor) * num;
    let d = den;
    if (shift >= 0) n *= BigInt(10) ** BigInt(shift);
    else d *= BigInt(10) ** BigInt(-shift);
    const negative = n < BigInt(0);
    const abs = negative ? -n : n;
    const q = (abs * BigInt(2) + d) / (d * BigInt(2));
    return { amount, converted: money(Number(negative ? -q : q), query.to), rate: formatRate(num, den), effectiveOn };
  },

  async financeSettings(session, campId) {
    await delay();
    const v = viewerIn(session, campId);
    return settingsOut(campId, v.settings);
  },

  async updateFinanceSettings(session, campId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`settings:${v.person.id}:${key}`, () => {
      const s = v.settings;
      checkVersion(s, version, () => settingsOut(campId, s));
      const before = { enabledCurrencies: [...s.enabledCurrencies], policy: { ...s.policy } };
      if (input.enabledCurrencies) {
        const list = [...new Set(input.enabledCurrencies.map((c) => c.toUpperCase()))];
        if (list.some((c) => !/^[A-Z]{3}$/.test(c)))
          throw field("enabledCurrencies", "invalid_currency", "Use ISO 4217 currency codes such as USD.");
        if (!list.includes(s.baseCurrency))
          throw field("enabledCurrencies", "base_currency_required", `${s.baseCurrency} is the base currency and can't be turned off.`);
        const removed = s.enabledCurrencies.filter((c) => !list.includes(c));
        const inUse = currenciesInUse(campId).filter((c) => removed.includes(c));
        if (inUse.length)
          throw problem(409, "currency_in_use", "Currency in use", `${inUse.join(", ")} is used by open requests or unpaid expenses.`, {
            current: { currencies: inUse },
          });
        s.enabledCurrencies = list;
      }
      if (input.policy) s.policy = { ...s.policy, ...input.policy };
      s.version += 1;
      writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
        action: "settings.updated",
        entityType: "settings",
        entityId: "settings",
        before,
        after: { enabledCurrencies: s.enabledCurrencies, policy: s.policy },
      });
      return settingsOut(campId, s);
    });
  },

  async financeExchangeRates(session, campId, query) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    const all = db().rates.filter((r) => r.campId === campId);
    const used = usedRateIds(campId);
    const rows = all
      .filter((r) => !query.currency || r.currency === query.currency)
      .sort((a, b) => b.effectiveOn.localeCompare(a.effectiveOn))
      .map((r) => {
        const newer = all
          .filter((x) => x.currency === r.currency && x.effectiveOn > r.effectiveOn)
          .sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn))[0];
        return {
          id: r.id,
          currency: r.currency,
          baseCurrency: v.settings.baseCurrency,
          rate: r.rate,
          effectiveOn: r.effectiveOn,
          ...(r.source ? { source: r.source } : {}),
          addedBy: personRef(r.addedBy),
          addedAt: r.addedAt,
          used: used.has(r.id),
          ...(newer ? { supersededBy: newer.id } : {}),
        };
      });
    return paginate(rows, query.cursor, query.limit ?? 50);
  },

  async createFinanceExchangeRate(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`rate:${v.person.id}:${key}`, () => {
      const currency = input.currency.toUpperCase();
      if (currency === v.settings.baseCurrency || !v.settings.enabledCurrencies.includes(currency))
        throw field("currency", "invalid_currency", "Choose an enabled currency other than the base currency.");
      if (!RATE_PATTERN.test(input.rate))
        throw field("rate", "invalid_rate", "Enter a positive rate with up to 8 decimal places, for example 3.6725.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveOn)) throw field("effectiveOn", "invalid", "Enter the date the rate applies from.");
      const same = db().rates.find((r) => r.campId === campId && r.currency === currency && r.effectiveOn === input.effectiveOn);
      if (same && usedRateIds(campId).has(same.id))
        throw problem(
          409,
          "duplicate",
          "Rate already used",
          "A rate for this date is already used by recorded amounts. Choose another date.",
        );
      if (same) db().rates.splice(db().rates.indexOf(same), 1);
      const r = {
        id: nextId("fxr"),
        campId,
        currency,
        rate: input.rate,
        effectiveOn: input.effectiveOn,
        ...(input.source ? { source: input.source } : {}),
        addedBy: v.person.id,
        addedAt: nowIso(),
      };
      db().rates.push(r);
      writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
        action: "rate.added",
        entityType: "settings",
        entityId: r.id,
        entityReference: `${currency} ${r.rate}`,
      });
      return {
        id: r.id,
        currency,
        baseCurrency: v.settings.baseCurrency,
        rate: r.rate,
        effectiveOn: r.effectiveOn,
        ...(r.source ? { source: r.source } : {}),
        addedBy: personRef(r.addedBy),
        addedAt: r.addedAt,
        used: false,
      };
    });
  },

  async financeApprovalRules(session, campId) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    return { items: activeRules(campId).map(ruleOut), gaps: ruleGaps(campId) };
  },

  async createFinanceApprovalRule(session, campId, input, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`rule:${v.person.id}:${key}`, () => {
      validateRule(campId, input);
      const clash = activeRules(campId).find((r) => overlaps(input, r));
      if (clash)
        throw problem(
          409,
          "rule_overlap",
          "Overlapping rule",
          `This band overlaps "${clash.name}" for the same committees and request type.`,
          { current: ruleOut(clash) },
        );
      const rule: StoredRule = {
        id: nextId("frl"),
        campId,
        name: input.name.trim(),
        position: activeRules(campId).length + 1,
        appliesTo: input.appliesTo,
        committeeIds: input.committeeIds,
        minAmount: input.minAmount,
        ...(input.maxAmount ? { maxAmount: input.maxAmount } : {}),
        steps: input.steps,
        version: 1,
        archived: false,
      };
      db().rules.push(rule);
      writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
        action: "rule.created",
        entityType: "rule",
        entityId: rule.id,
        entityReference: rule.name,
      });
      return ruleOut(rule);
    });
  },

  async updateFinanceApprovalRule(session, campId, ruleId, input, version, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    return idem(`rule-edit:${v.person.id}:${key}`, () => {
      const rule = db().rules.find((r) => r.id === ruleId && r.campId === campId && !r.archived);
      if (!rule) throw notFound();
      checkVersion(rule, version, () => ruleOut(rule));
      const next = { ...rule, ...input, ...(input.name ? { name: input.name.trim() } : {}) };
      if ("maxAmount" in input && !input.maxAmount) delete next.maxAmount;
      validateRule(campId, next);
      const clash = activeRules(campId).find((r) => r.id !== rule.id && overlaps(next, r));
      if (clash)
        throw problem(
          409,
          "rule_overlap",
          "Overlapping rule",
          `This band overlaps "${clash.name}" for the same committees and request type.`,
          { current: ruleOut(clash) },
        );
      const before = ruleOut(rule);
      Object.assign(rule, next);
      if (!next.maxAmount) delete rule.maxAmount;
      if (input.position !== undefined) {
        const others = activeRules(campId).filter((r) => r.id !== rule.id);
        const at = Math.min(Math.max(input.position, 1), others.length + 1) - 1;
        others.splice(at, 0, rule);
        others.forEach((r, i) => (r.position = i + 1));
      }
      rule.version += 1;
      writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
        action: "rule.updated",
        entityType: "rule",
        entityId: rule.id,
        entityReference: rule.name,
        before,
        after: ruleOut(rule),
      });
      return ruleOut(rule);
    });
  },

  async deleteFinanceApprovalRule(session, campId, ruleId, key) {
    await delay();
    const v = viewerIn(session, campId);
    requireFull(v);
    requireKey(key);
    const rule = db().rules.find((r) => r.id === ruleId && r.campId === campId && !r.archived);
    if (!rule) throw notFound();
    rule.archived = true;
    activeRules(campId).forEach((r, i) => (r.position = i + 1));
    writeAudit(campId, openYear(campId)?.id ?? "", v.person.id, {
      action: "rule.archived",
      entityType: "rule",
      entityId: rule.id,
      entityReference: rule.name,
    });
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Settings helpers

function usedRateIds(campId: string): Set<string> {
  const ids = new Set<string>();
  for (const e of db().expenses.filter((x) => x.campId === campId)) {
    if (e.rate) ids.add(e.rate.rateId);
    for (const p of e.payments) if (p.rate) ids.add(p.rate.rateId);
    for (const r of e.refunds) if (r.rate) ids.add(r.rate.rateId);
  }
  for (const r of db().requests.filter((x) => x.campId === campId)) if (r.rate) ids.add(r.rate.rateId);
  return ids;
}

function currenciesInUse(campId: string): string[] {
  const set = new Set<string>();
  for (const r of db().requests) if (r.campId === campId && UNDECIDED.includes(r.status)) set.add(r.currency);
  for (const e of db().expenses) if (e.campId === campId && expenseFigures(e).outstanding > 0) set.add(e.currency);
  set.delete(settingsOf(campId).baseCurrency);
  return [...set].sort();
}

function settingsOut(campId: string, s: ReturnType<typeof settingsOf>) {
  return {
    baseCurrency: s.baseCurrency,
    enabledCurrencies: s.enabledCurrencies,
    currenciesInUse: currenciesInUse(campId),
    policy: s.policy,
    version: s.version,
  };
}
