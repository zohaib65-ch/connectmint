// Finance seed (FIN-01..FIN-12 mock scenarios in docs/screens.md § Finance). Dates are day offsets from "now" so the
// demo always looks current. Stephanie (AED) carries the full set; Elm Crossing (Premium) has monthly trend data.
// Committee ids come from the committees seed; event ids from the events seed.

import type {
  ApprovalRule,
  AuditEntityType,
  DuplicateFlag,
  ExpenseSourceType,
  FinancePolicy,
  FiscalYear,
  LineItem,
  PaymentMethod,
  PersonRef,
  ReceiptStatus,
  RequestStatus,
  RequestType,
  RouteStep,
} from "@/lib/api/domains/finance/types";
// ---------------------------------------------------------------------------------------------------------------
// Stored shapes (server-side records; the mock projects them into the contract types)

export type RateRef = { rateId: string; value: string; effectiveOn: string };

export type StoredYear = FiscalYear & { campId: string };

export type StoredAllocation = {
  id: string;
  campId: string;
  fiscalYearId: string;
  committeeId: string;
  name: string;
  category: string;
  notes?: string;
  /** Base currency minor units. */
  allocatedMinor: number;
  version: number;
  createdAt: string;
};

/** Stored request status; "partially_paid" and "paid" are derived from the linked expense at read time. */
export type StoredRequestStatus = Exclude<RequestStatus, "partially_paid" | "paid">;

export type StoredRequest = {
  id: string;
  campId: string;
  fiscalYearId: string;
  reference: string;
  type: RequestType;
  status: StoredRequestStatus;
  title: string;
  description: string;
  amountMinor: number;
  currency: string;
  rate?: RateRef;
  lineItems: LineItem[];
  committeeId: string;
  allocationId: string;
  payee?: string;
  neededBy?: string;
  eventId?: string;
  submittedBy: string;
  submittedAt?: string;
  createdAt: string;
  route: RouteStep[];
  expenseId?: string;
  latestChangeRequest?: { by: PersonRef; comment: string; at: string };
  version: number;
};

export type StoredReceipt = {
  id: string;
  campId: string;
  fileName: string;
  contentType: string;
  sha256: string;
  uploadId?: string;
  url: string;
  vendor: string;
  receiptDate: string;
  amountMinor: number;
  currency: string;
  taxAmountMinor?: number;
  receiptNumber?: string;
  notes?: string;
  status: ReceiptStatus;
  uploadedBy: string;
  uploadedAt: string;
  duplicate?: DuplicateFlag;
  duplicateReason?: string;
  review?: { outcome: "reviewed" | "rejected"; by: string; at: string; reason?: string };
  links: { id: string; targetType: "request" | "expense"; targetId: string }[];
  version: number;
};

export type StoredPayment = {
  id: string;
  amountMinor: number;
  baseMinor: number;
  rate?: RateRef;
  paidOn: string;
  method: PaymentMethod;
  reference?: string;
  receiptId?: string;
  recordedBy: string;
  recordedAt: string;
  reversed: boolean;
  reversalEntryId?: string;
};

export type StoredRefund = {
  id: string;
  amountMinor: number;
  baseMinor: number;
  rate?: RateRef;
  refundedOn: string;
  reason: string;
  recordedBy: string;
  recordedAt: string;
  reversed: boolean;
  reversalEntryId?: string;
};

export type StoredExpense = {
  id: string;
  campId: string;
  fiscalYearId: string;
  reference: string;
  description: string;
  committeeId: string;
  allocationId: string;
  source: { type: ExpenseSourceType; id?: string };
  vendor: string;
  dueDate?: string;
  currency: string;
  committedMinor: number;
  /** Base equivalent of the commitment at the approval-date rate. */
  commitBaseMinor: number;
  rate?: RateRef;
  payments: StoredPayment[];
  refunds: StoredRefund[];
  cancellation?: { by: string; reason: string; at: string; releasedMinor: number };
  version: number;
  createdAt: string;
};

/** What a reversal needs to compensate an entry (never sent to the UI). */
export type AuditMeta = {
  allocationId?: string;
  fromAllocationId?: string;
  toAllocationId?: string;
  expenseId?: string;
  paymentId?: string;
  refundId?: string;
  /** Base minor units moved by the entry (adjustments and transfers). */
  baseMinor?: number;
};

export type StoredAudit = {
  id: string;
  campId: string;
  fiscalYearId: string;
  occurredAt: string;
  actorId: string;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  entityReference?: string;
  amountChange?: { amountMinor: number; currency: string };
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  requestId: string;
  reversedBy?: { entryId: string; at: string };
  reversalOf?: string;
  meta: AuditMeta;
};

export type StoredComment = { id: string; campId: string; requestId: string; authorId: string; body: string; createdAt: string };

export type StoredRate = {
  id: string;
  campId: string;
  currency: string;
  rate: string;
  effectiveOn: string;
  source?: string;
  addedBy: string;
  addedAt: string;
};

export type StoredSettings = { campId: string; baseCurrency: string; enabledCurrencies: string[]; policy: FinancePolicy; version: number };

export type StoredRule = ApprovalRule & { campId: string; archived: boolean };

/** A coordinator delegation's finance part (ADM-15): spending limit, period and whether it can approve. */
export type StoredDelegation = {
  id: string;
  campId: string;
  personId: string;
  limitMinor: number;
  periodStart: string;
  periodEnd: string;
  committeeIds: string[];
  canApprove: boolean;
  revoked: boolean;
};

export type StoredSignOff = { key: string; campId: string; by: string; at: string; note?: string };
