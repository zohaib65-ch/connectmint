// Finance seed (FIN-01..FIN-12 mock scenarios in docs/screens.md § Finance). Dates are day offsets from "now" so the
// demo always looks current. Alder Grove (AED) carries the full set; Elm Crossing (Premium) has monthly trend data.
// Committee ids come from the committees seed; event ids from the events seed.

import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";
import { minorDigits } from "@/lib/format/money";
import { people } from "./people";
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

const DAY = 86_400_000;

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

// ---------------------------------------------------------------------------------------------------------------
// Money helpers shared by seed and mock (string/BigInt arithmetic only; no floats)

/** Converts minor units with a decimal-string rate (1 unit of `from` = rate units of `to`), rounding half up. */
export function convertMinor(amountMinor: number, from: string, to: string, rate: string): number {
  if (from === to) return amountMinor;
  const [whole = "0", frac = ""] = rate.split(".");
  const num = BigInt(`${whole}${frac}`);
  const scale = BigInt(10) ** BigInt(frac.length);
  const shift = minorDigits(to) - minorDigits(from);
  let n = BigInt(amountMinor) * num;
  let d = scale;
  if (shift >= 0) n *= BigInt(10) ** BigInt(shift);
  else d *= BigInt(10) ** BigInt(-shift);
  const neg = n < BigInt(0);
  const abs = neg ? -n : n;
  const q = (abs * BigInt(2) + d) / (d * BigInt(2));
  return Number(neg ? -q : q);
}

/** A valid rate string: positive decimal with at most 8 decimal places. */
export const RATE_PATTERN = /^(?!0+(\.0+)?$)\d{1,6}(\.\d{1,8})?$/;

// ---------------------------------------------------------------------------------------------------------------
// Builders

const who = (id: string): PersonRef => ({ id, name: people.find((p) => p.id === id)?.name ?? "Former member" });

export function fiscalYearsFor(campId: string, now: number, tz: string, baseCurrency: string): StoredYear[] {
  const anchor = localDateInZone(new Date(now - 240 * DAY), tz);
  const [y, m] = anchor.split("-").map(Number) as [number, number];
  const mk = (startYear: number, status: FiscalYear["status"], version: number): StoredYear => {
    const startDate = `${startYear}-${String(m).padStart(2, "0")}-01`;
    const endDate = addDaysToLocalDate(`${startYear + 1}-${String(m).padStart(2, "0")}-01`, -1);
    const endYear = Number(endDate.slice(0, 4));
    const name = endYear === startYear ? `FY ${startYear}` : `FY ${startYear}-${String(endYear).slice(2)}`;
    return { id: `fy_${campId.replace("camp_", "")}_${startYear}`, campId, name, startDate, endDate, status, baseCurrency, version };
  };
  return [mk(y, "open", 4), mk(y - 1, "closing", 7), mk(y - 2, "closed", 9)];
}

const step = (index: number, approverRole: RouteStep["approverRole"], status: RouteStep["status"], approvals: RouteStep["approvals"] = [], required = 1): RouteStep => ({
  index,
  approverRole,
  required,
  status,
  approvals,
});

export type FinanceSeed = {
  years: StoredYear[];
  allocations: StoredAllocation[];
  requests: StoredRequest[];
  receipts: StoredReceipt[];
  expenses: StoredExpense[];
  audit: StoredAudit[];
  comments: StoredComment[];
  rates: StoredRate[];
  settings: StoredSettings[];
  rules: StoredRule[];
  delegations: StoredDelegation[];
  signOffs: StoredSignOff[];
};

export function buildFinanceSeed(now: number): FinanceSeed {
  const s: FinanceSeed = {
    years: [],
    allocations: [],
    requests: [],
    receipts: [],
    expenses: [],
    audit: [],
    comments: [],
    rates: [],
    settings: [],
    rules: [],
    delegations: [],
    signOffs: [],
  };
  seedAlder(s, now);
  seedElm(s, now);
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// Alder Grove (Plus, AED)

function seedAlder(s: FinanceSeed, now: number) {
  const campId = "camp_alder";
  const tz = "Asia/Dubai";
  const BASE = "AED";
  const iso = (daysAgo: number, hour = 10) => new Date(now - daysAgo * DAY + (hour - 10) * 3_600_000).toISOString();
  const day = (daysAgo: number) => localDateInZone(new Date(now - daysAgo * DAY), tz);
  const [open, closing, closed] = fiscalYearsFor(campId, now, tz, BASE) as [StoredYear, StoredYear, StoredYear];
  s.years.push(open, closing, closed);

  // ---- Settings, rates, rules, delegation ----
  s.settings.push({
    campId,
    baseCurrency: BASE,
    enabledCurrencies: ["AED", "USD", "EUR"],
    policy: { prohibitSelfApproval: true, requireReceiptsForReimbursement: true },
    version: 3,
  });
  // USD rates on three dates: the first two are used by the stage-lighting expense; EUR has none (409 rate_missing).
  s.rates.push(
    { id: "fxr_usd_1", campId, currency: "USD", rate: "3.6725", effectiveOn: day(120), source: "Central bank", addedBy: "u_fatima", addedAt: iso(120) },
    { id: "fxr_usd_2", campId, currency: "USD", rate: "3.6800", effectiveOn: day(45), source: "Bank statement", addedBy: "u_fatima", addedAt: iso(45) },
    { id: "fxr_usd_3", campId, currency: "USD", rate: "3.6710", effectiveOn: day(3), source: "Central bank", addedBy: "u_hiba", addedAt: iso(3) },
  );
  const r1: RateRef = { rateId: "fxr_usd_1", value: "3.6725", effectiveOn: day(120) };
  const r2: RateRef = { rateId: "fxr_usd_2", value: "3.6800", effectiveOn: day(45) };
  const aed = (amountMinor: number) => ({ amountMinor, currency: BASE });
  s.rules.push(
    {
      id: "frl_small",
      campId,
      name: "Small spend",
      position: 1,
      appliesTo: ["spending", "reimbursement"],
      committeeIds: [],
      minAmount: aed(0),
      maxAmount: aed(100_000),
      steps: [{ approverRole: "committee_treasurer", required: 1 }],
      version: 2,
      archived: false,
    },
    {
      id: "frl_standard",
      campId,
      name: "Standard",
      position: 2,
      appliesTo: ["spending", "reimbursement"],
      committeeIds: [],
      minAmount: aed(100_000),
      maxAmount: aed(1_000_000),
      steps: [
        { approverRole: "committee_chair", required: 1 },
        { approverRole: "finance_officer", required: 1 },
      ],
      version: 1,
      archived: false,
    },
    {
      id: "frl_large",
      campId,
      name: "Large spend",
      position: 3,
      appliesTo: ["spending", "reimbursement"],
      // Every budgeted committee except Children's: the gap above 10,000.00 falls back to a finance officer.
      committeeIds: ["cmt_social", "cmt_environment"],
      minAmount: aed(1_000_000),
      steps: [
        { approverRole: "committee_chair", required: 1 },
        { approverRole: "finance_officer", required: 1 },
        { approverRole: "camp_admin", required: 1 },
      ],
      version: 1,
      archived: false,
    },
  );
  s.delegations.push({
    id: "dlg_samir_social",
    campId,
    personId: "u_samir",
    limitMinor: 200_000,
    periodStart: open.startDate,
    periodEnd: open.endDate,
    committeeIds: ["cmt_social"],
    canApprove: true,
    revoked: false,
  });

  // ---- Allocations (open year: six lines across three committees; one over budget, one low) ----
  const alloc = (id: string, fy: StoredYear, committeeId: string, name: string, category: string, allocatedMinor: number, notes?: string) => {
    s.allocations.push({ id, campId, fiscalYearId: fy.id, committeeId, name, category, allocatedMinor, notes, version: 2, createdAt: iso(230) });
  };
  alloc("alc_social_events", open, "cmt_social", "Camp events", "Events", 2_000_000, "Spring fair, lantern walk, talent show");
  alloc("alc_social_ops", open, "cmt_social", "Film nights and supplies", "Supplies", 700_000);
  alloc("alc_children_clubs", open, "cmt_children", "Holiday clubs", "Activities", 600_000);
  alloc("alc_children_sports", open, "cmt_children", "Sports day", "Events", 550_000);
  alloc("alc_env_cleanups", open, "cmt_environment", "Clean-ups", "Events", 300_000);
  alloc("alc_env_garden", open, "cmt_environment", "Community garden", "Supplies", 450_000);
  // Closing year (read-only alerts) and closed year (no expenses: FIN-07 empty state).
  alloc("alc_social_events_prev", closing, "cmt_social", "Camp events", "Events", 1_500_000);
  alloc("alc_children_clubs_prev", closing, "cmt_children", "Holiday clubs", "Activities", 500_000);
  alloc("alc_social_events_old", closed, "cmt_social", "Camp events", "Events", 1_200_000);
  alloc("alc_children_clubs_old", closed, "cmt_children", "Holiday clubs", "Activities", 400_000);

  // ---- Expenses ----
  let pay = 0;
  const payment = (amountMinor: number, daysAgo: number, by: string, extra: Partial<StoredPayment> = {}): StoredPayment => ({
    id: `fpay_${++pay}`,
    amountMinor,
    baseMinor: extra.rate ? convertMinor(amountMinor, "USD", BASE, extra.rate.value) : amountMinor,
    paidOn: day(daysAgo),
    method: "bank_transfer",
    recordedBy: by,
    recordedAt: iso(daysAgo, 14),
    reversed: false,
    ...extra,
  });
  const expense = (
    e: Pick<StoredExpense, "id" | "reference" | "description" | "committeeId" | "allocationId" | "source" | "vendor" | "committedMinor"> &
      Partial<StoredExpense> & { daysAgo: number },
  ) => {
    const { daysAgo, ...rest } = e;
    const currency = rest.currency ?? BASE;
    s.expenses.push({
      campId,
      fiscalYearId: open.id,
      currency,
      commitBaseMinor: rest.rate ? convertMinor(rest.committedMinor, currency, BASE, rest.rate.value) : rest.committedMinor,
      payments: [],
      refunds: [],
      version: 1 + (rest.payments?.length ?? 0) + (rest.refunds?.length ?? 0) + (rest.cancellation ? 1 : 0),
      createdAt: iso(daysAgo),
      ...rest,
    });
  };

  expense({
    id: "exp_2001",
    reference: "EX-2001",
    description: "Spring fair: stalls, sound system and decorations",
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    source: { type: "event", id: "evt_spring_fair" },
    vendor: "Gulf Stage & Sound",
    committedMinor: 600_000,
    dueDate: day(-10),
    daysAgo: 10,
  });
  expense({
    id: "exp_2002",
    reference: "EX-2002",
    description: "Lantern walk: lantern kits",
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    source: { type: "event", id: "evt_lantern" },
    vendor: "Paper Lantern Co.",
    committedMinor: 120_000,
    payments: [payment(90_000, 18, "u_fatima", { receiptId: "rcp_3006", reference: "TRF-88120" })],
    daysAgo: 35,
  });
  expense({
    id: "exp_2003",
    reference: "EX-2003",
    description: "Talent show: stage lighting and prizes",
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    source: { type: "event", id: "evt_talent" },
    vendor: "Spotlight Rentals",
    committedMinor: 250_000,
    payments: [payment(250_000, 25, "u_hiba", { receiptId: "rcp_3004", reference: "TRF-87410" })],
    daysAgo: 45,
  });
  expense({
    id: "exp_2004",
    reference: "EX-2004",
    description: "Beach clean-up: bus hire and supplies",
    committeeId: "cmt_environment",
    allocationId: "alc_env_cleanups",
    source: { type: "event", id: "evt_cleanup" },
    vendor: "Desert Coaches",
    committedMinor: 180_000,
    payments: [payment(180_000, 5, "u_hiba", { receiptId: "rcp_3005", reference: "TRF-89002" })],
    daysAgo: 20,
  });
  expense({
    id: "exp_2005",
    reference: "EX-2005",
    description: "Outdoor projector screen",
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    source: { type: "request", id: "req_1051" },
    vendor: "Sharaf Electronics",
    committedMinor: 80_000,
    payments: [payment(50_000, 12, "u_fatima", { method: "card", reference: "Card 1142" })],
    daysAgo: 16,
  });
  expense({
    id: "exp_2006",
    reference: "EX-2006",
    description: "Reimbursement: beach clean-up water and gloves",
    committeeId: "cmt_environment",
    allocationId: "alc_env_cleanups",
    source: { type: "request", id: "req_1046" },
    vendor: "Zara Saadi",
    committedMinor: 42_000,
    daysAgo: 4,
  });
  expense({
    id: "exp_2007",
    reference: "EX-2007",
    description: "Stage lighting rental (US supplier)",
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    source: { type: "request", id: "req_1040" },
    vendor: "BrightRig Inc.",
    currency: "USD",
    committedMinor: 100_000,
    rate: r1,
    payments: [
      payment(40_000, 50, "u_fatima", { rate: r1, reference: "SWIFT-55102", reversed: true, reversalEntryId: "aud_4005" }),
      payment(60_000, 35, "u_hiba", { rate: r2, reference: "SWIFT-55388", receiptId: "rcp_3007" }),
    ],
    refunds: [
      {
        id: "fref_1",
        amountMinor: 10_000,
        baseMinor: convertMinor(10_000, "USD", BASE, r2.value),
        rate: r2,
        refundedOn: day(20),
        reason: "One light returned unused",
        recordedBy: "u_hiba",
        recordedAt: iso(20, 15),
        reversed: false,
      },
    ],
    daysAgo: 60,
  });
  expense({
    id: "exp_2008",
    reference: "EX-2008",
    description: "Reimbursement: film night snacks",
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    source: { type: "request", id: "req_1047" },
    vendor: "Fatima Al Mansoori",
    committedMinor: 31_000,
    daysAgo: 6,
  });
  expense({
    id: "exp_2009",
    reference: "EX-2009",
    description: "Reimbursement: welcome packs printing",
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    source: { type: "request", id: "req_1048" },
    vendor: "Olu Adeyemi",
    committedMinor: 27_500,
    payments: [payment(27_500, 21, "u_fatima", { receiptId: "rcp_3013" })],
    daysAgo: 28,
  });
  expense({
    id: "exp_2010",
    reference: "EX-2010",
    description: "Craft supplies bulk order",
    committeeId: "cmt_children",
    allocationId: "alc_children_clubs",
    source: { type: "direct" },
    vendor: "Dragon Mart Crafts",
    committedMinor: 400_000,
    payments: [payment(400_000, 70, "u_daniel", { receiptId: "rcp_3009" })],
    daysAgo: 80,
  });
  expense({
    id: "exp_2011",
    reference: "EX-2011",
    description: "Holiday club coaches (winter break)",
    committeeId: "cmt_children",
    allocationId: "alc_children_clubs",
    source: { type: "direct" },
    vendor: "Little Champs Coaching",
    committedMinor: 250_000,
    dueDate: day(-20),
    daysAgo: 9,
  });
  expense({
    id: "exp_2012",
    reference: "EX-2012",
    description: "Bouncy castle hire",
    committeeId: "cmt_children",
    allocationId: "alc_children_sports",
    source: { type: "direct" },
    vendor: "Jump Arabia",
    committedMinor: 150_000,
    payments: [payment(50_000, 40, "u_fatima", { reference: "Deposit" })],
    cancellation: { by: "u_hiba", reason: "Supplier double-booked the date; deposit kept as credit", at: iso(30), releasedMinor: 100_000 },
    daysAgo: 42,
  });
  expense({
    id: "exp_2013",
    reference: "EX-2013",
    description: "Litter pickers and bags",
    committeeId: "cmt_environment",
    allocationId: "alc_env_cleanups",
    source: { type: "direct" },
    vendor: "Ace Hardware",
    committedMinor: 58_000,
    daysAgo: 2,
  });
  expense({
    id: "exp_2014",
    reference: "EX-2014",
    description: "Raised bed timber and soil",
    committeeId: "cmt_environment",
    allocationId: "alc_env_garden",
    source: { type: "direct" },
    vendor: "Garden Centre Dubai",
    committedMinor: 420_000,
    payments: [payment(420_000, 55, "u_fatima")],
    daysAgo: 65,
  });
  // Closing year: settled history.
  expense({
    id: "exp_1901",
    reference: "EX-1901",
    description: "Spring fair (last year)",
    committeeId: "cmt_social",
    allocationId: "alc_social_events_prev",
    source: { type: "direct" },
    vendor: "Gulf Stage & Sound",
    committedMinor: 520_000,
    payments: [payment(520_000, 330, "u_fatima")],
    fiscalYearId: closing.id,
    daysAgo: 360,
  });

  // ---- Requests ----
  const req = (r: Omit<StoredRequest, "campId" | "fiscalYearId" | "currency" | "lineItems" | "version" | "createdAt"> & Partial<StoredRequest>) => {
    s.requests.push({
      campId,
      fiscalYearId: open.id,
      currency: BASE,
      lineItems: [],
      version: 2,
      createdAt: r.submittedAt ?? iso(1),
      ...r,
    });
  };
  const approval = (id: string, daysAgo: number, comment?: string) => ({
    by: who(id),
    decision: "approve" as const,
    at: iso(daysAgo, 11),
    ...(comment ? { comment } : {}),
  });

  req({
    id: "req_1040",
    reference: "FR-1040",
    type: "spending",
    status: "approved",
    title: "Stage lighting rental",
    description: "Rig and four moving heads for the spring season, from a US rental house.",
    amountMinor: 100_000,
    currency: "USD",
    rate: r1,
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    payee: "BrightRig Inc.",
    submittedBy: "u_daniel",
    submittedAt: iso(64),
    route: [step(0, "committee_chair", "approved", [approval("u_grace", 63)]), step(1, "finance_officer", "approved", [approval("u_fatima", 60)])],
    expenseId: "exp_2007",
  });
  req({
    id: "req_1041",
    reference: "FR-1041",
    type: "reimbursement",
    status: "submitted",
    title: "Spring fair decorations",
    description: "Bunting, balloons and table covers bought for the spring fair.",
    amountMinor: 124_050,
    lineItems: [
      { id: "li_1", description: "Bunting and balloons", amount: aed(82_050) },
      { id: "li_2", description: "Table covers", amount: aed(42_000) },
    ],
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    payee: "Olu Adeyemi",
    eventId: "evt_spring_fair",
    submittedBy: "u_olu",
    submittedAt: iso(3),
    route: [step(0, "committee_chair", "current"), step(1, "finance_officer", "pending")],
    version: 1,
  });
  req({
    id: "req_1042",
    reference: "FR-1042",
    type: "reimbursement",
    status: "in_review",
    title: "Film night projector bulb and snacks",
    description: "Replacement projector bulb plus popcorn and drinks for October's film night.",
    amountMinor: 112_000,
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    payee: "Fatima Al Mansoori",
    submittedBy: "u_fatima",
    submittedAt: iso(5),
    route: [step(0, "committee_chair", "approved", [approval("u_daniel", 4)]), step(1, "finance_officer", "current")],
    version: 3,
  });
  req({
    id: "req_1043",
    reference: "FR-1043",
    type: "spending",
    status: "submitted",
    title: "Holiday club supplies",
    description: "Art materials, snacks and printed activity packs for the winter holiday club.",
    amountMinor: 480_000,
    committeeId: "cmt_children",
    allocationId: "alc_children_clubs",
    payee: "Dragon Mart Crafts",
    neededBy: day(-14),
    submittedBy: "u_grace",
    submittedAt: iso(9),
    route: [step(0, "committee_chair", "current"), step(1, "finance_officer", "pending")],
    version: 1,
  });
  req({
    id: "req_1044",
    reference: "FR-1044",
    type: "spending",
    status: "submitted",
    title: "Lantern walk extras",
    description: "Extra lantern kits, LED candles and marshals' vests for a second lantern walk.",
    amountMinor: 320_000,
    committeeId: "cmt_social",
    allocationId: "alc_social_events",
    eventId: "evt_lantern",
    payee: "Paper Lantern Co.",
    submittedBy: "u_daniel",
    submittedAt: iso(6),
    // Routed before the rule change: a delegated coordinator decides first (above Samir's approval limit).
    route: [step(0, "coordinator", "current"), step(1, "finance_officer", "pending")],
    version: 1,
  });
  req({
    id: "req_1045",
    reference: "FR-1045",
    type: "spending",
    status: "changes_requested",
    title: "Sports day medals",
    description: "Medals and ribbons for sports day.",
    amountMinor: 95_000,
    committeeId: "cmt_children",
    allocationId: "alc_children_sports",
    payee: "Trophy World",
    submittedBy: "u_marta",
    submittedAt: iso(8),
    route: [step(0, "committee_treasurer", "changes_requested", [{ by: who("u_lucas"), decision: "request_changes", comment: "Please attach the supplier quote and split medals from ribbons.", at: iso(7) }])],
    latestChangeRequest: { by: who("u_lucas"), comment: "Please attach the supplier quote and split medals from ribbons.", at: iso(7) },
    version: 3,
  });
  req({
    id: "req_1046",
    reference: "FR-1046",
    type: "reimbursement",
    status: "approved",
    title: "Beach clean-up water and gloves",
    description: "Water bottles and gloves bought on the morning of the clean-up.",
    amountMinor: 42_000,
    committeeId: "cmt_environment",
    allocationId: "alc_env_cleanups",
    eventId: "evt_cleanup",
    payee: "Zara Saadi",
    submittedBy: "u_zara",
    submittedAt: iso(6),
    route: [step(0, "committee_treasurer", "approved", [approval("u_hiba", 4, "Approved as finance officer; the submitter is the treasurer.")])],
    expenseId: "exp_2006",
    version: 4,
  });
  req({
    id: "req_1047",
    reference: "FR-1047",
    type: "reimbursement",
    status: "approved",
    title: "Film night snacks (September)",
    description: "Popcorn, juice and paper cups.",
    amountMinor: 31_000,
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    payee: "Fatima Al Mansoori",
    submittedBy: "u_fatima",
    submittedAt: iso(9),
    route: [step(0, "committee_treasurer", "approved", [approval("u_daniel", 6)])],
    expenseId: "exp_2008",
    version: 4,
  });
  req({
    id: "req_1048",
    reference: "FR-1048",
    type: "reimbursement",
    status: "approved",
    title: "Welcome packs printing",
    description: "Printing of 40 welcome packs for new households.",
    amountMinor: 27_500,
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    payee: "Olu Adeyemi",
    submittedBy: "u_olu",
    submittedAt: iso(30),
    route: [step(0, "committee_treasurer", "approved", [approval("u_fatima", 28)])],
    expenseId: "exp_2009",
    version: 5,
  });
  req({
    id: "req_1049",
    reference: "FR-1049",
    type: "reimbursement",
    status: "rejected",
    title: "Taxi to supplier",
    description: "Taxi fare to collect sports cones.",
    amountMinor: 15_000,
    committeeId: "cmt_children",
    allocationId: "alc_children_sports",
    payee: "Lucas Fernandes",
    submittedBy: "u_lucas",
    submittedAt: iso(15),
    route: [step(0, "committee_chair", "rejected", [{ by: who("u_marta"), decision: "reject", comment: "The receipt is unreadable and the supplier delivers for free.", at: iso(13) }])],
    version: 3,
  });
  req({
    id: "req_1050",
    reference: "FR-1050",
    type: "spending",
    status: "draft",
    title: "Film night licence (December)",
    description: "Public screening licence for the December film night.",
    amountMinor: 30_000,
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    submittedBy: "u_samir",
    route: [],
    createdAt: iso(1),
    version: 1,
  });
  req({
    id: "req_1051",
    reference: "FR-1051",
    type: "spending",
    status: "approved",
    title: "Outdoor projector screen",
    description: "Inflatable 4 m screen for outdoor film nights.",
    amountMinor: 80_000,
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    payee: "Sharaf Electronics",
    submittedBy: "u_samir",
    submittedAt: iso(18),
    route: [step(0, "committee_treasurer", "approved", [approval("u_fatima", 16)])],
    expenseId: "exp_2005",
    version: 4,
  });
  req({
    id: "req_1052",
    reference: "FR-1052",
    type: "spending",
    status: "submitted",
    title: "Film night licence (November)",
    description: "Public screening licence for November's film night.",
    amountMinor: 45_000,
    committeeId: "cmt_social",
    allocationId: "alc_social_ops",
    submittedBy: "u_samir",
    submittedAt: iso(2),
    route: [step(0, "committee_treasurer", "current")],
    version: 1,
  });
  req({
    id: "req_1053",
    reference: "FR-1053",
    type: "reimbursement",
    status: "withdrawn",
    title: "Library corner cushions",
    description: "Withdrawn: bought by the Youth subcommittee instead.",
    amountMinor: 9_000,
    committeeId: "cmt_children",
    allocationId: "alc_children_clubs",
    submittedBy: "u_grace",
    submittedAt: iso(20),
    route: [step(0, "committee_treasurer", "pending")],
    version: 3,
  });
  req({
    id: "req_1054",
    reference: "FR-1054",
    type: "spending",
    status: "submitted",
    title: "Seed packets from a US grower",
    description: "Heirloom seed packets for the community garden, priced in US dollars.",
    amountMinor: 25_000,
    currency: "USD",
    committeeId: "cmt_environment",
    allocationId: "alc_env_garden",
    payee: "Heritage Seeds LLC",
    submittedBy: "u_zara",
    submittedAt: iso(1),
    route: [step(0, "committee_chair", "current")],
    version: 1,
  });

  // ---- Receipts ----
  const receipt = (r: Omit<StoredReceipt, "campId" | "currency" | "version" | "url" | "contentType"> & Partial<StoredReceipt>) => {
    const contentType = r.contentType ?? (r.fileName.endsWith(".pdf") ? "application/pdf" : "image/jpeg");
    s.receipts.push({ campId, currency: BASE, version: 1, url: `/mock/receipts/${r.id}`, contentType, ...r });
  };
  const link = (n: number, targetType: "request" | "expense", targetId: string) => ({ id: `rln_${n}`, targetType, targetId });
  receipt({
    id: "rcp_3001",
    fileName: "fair-decorations-1.jpg",
    sha256: "sha_fair_1",
    vendor: "Party Land",
    receiptDate: day(5),
    amountMinor: 82_050,
    taxAmountMinor: 3_907,
    receiptNumber: "PL-55201",
    status: "needs_review",
    uploadedBy: "u_olu",
    uploadedAt: iso(3),
    links: [link(1, "request", "req_1041")],
  });
  receipt({
    id: "rcp_3002",
    fileName: "fair-decorations-2.jpg",
    sha256: "sha_dragon_420",
    vendor: "Dragon Mart Crafts",
    receiptDate: day(82),
    amountMinor: 42_000,
    status: "needs_review",
    uploadedBy: "u_olu",
    uploadedAt: iso(3),
    duplicate: { ofReceiptId: "rcp_3009", matchedOn: "file", reason: "The shop gave one printed receipt for two separate purchases." },
    duplicateReason: "The shop gave one printed receipt for two separate purchases.",
    links: [link(2, "request", "req_1041")],
  });
  receipt({
    id: "rcp_3003",
    fileName: "projector-bulb.pdf",
    sha256: "sha_bulb",
    vendor: "Sharaf Electronics",
    receiptDate: day(6),
    amountMinor: 112_000,
    receiptNumber: "SE-77810",
    status: "needs_review",
    uploadedBy: "u_fatima",
    uploadedAt: iso(5),
    links: [link(3, "request", "req_1042")],
  });
  receipt({
    id: "rcp_3004",
    fileName: "talent-show-lighting.pdf",
    sha256: "sha_talent",
    vendor: "Spotlight Rentals",
    receiptDate: day(26),
    amountMinor: 250_000,
    taxAmountMinor: 11_905,
    status: "reviewed",
    uploadedBy: "u_daniel",
    uploadedAt: iso(26),
    review: { outcome: "reviewed", by: "u_hiba", at: iso(24) },
    links: [link(4, "expense", "exp_2003")],
  });
  receipt({
    id: "rcp_3005",
    fileName: "coach-hire-invoice.pdf",
    sha256: "sha_coach",
    vendor: "Desert Coaches",
    receiptDate: day(6),
    amountMinor: 180_000,
    status: "reviewed",
    uploadedBy: "u_zara",
    uploadedAt: iso(6),
    review: { outcome: "reviewed", by: "u_hiba", at: iso(5) },
    links: [link(5, "expense", "exp_2004")],
  });
  receipt({
    id: "rcp_3006",
    fileName: "lantern-kits-invoice.pdf",
    sha256: "sha_lantern",
    vendor: "Paper Lantern Co.",
    receiptDate: day(19),
    amountMinor: 90_000,
    status: "needs_review",
    uploadedBy: "u_daniel",
    uploadedAt: iso(19),
    links: [link(6, "expense", "exp_2002")],
  });
  receipt({
    id: "rcp_3007",
    fileName: "brightrig-invoice.pdf",
    sha256: "sha_brightrig",
    vendor: "BrightRig Inc.",
    receiptDate: day(36),
    amountMinor: 60_000,
    currency: "USD",
    status: "reviewed",
    uploadedBy: "u_daniel",
    uploadedAt: iso(36),
    review: { outcome: "reviewed", by: "u_fatima", at: iso(34) },
    links: [link(7, "expense", "exp_2007")],
  });
  receipt({
    id: "rcp_3008",
    fileName: "taxi.jpg",
    sha256: "sha_taxi",
    vendor: "Dubai Taxi",
    receiptDate: day(16),
    amountMinor: 15_000,
    status: "rejected",
    uploadedBy: "u_lucas",
    uploadedAt: iso(15),
    review: { outcome: "rejected", by: "u_fatima", at: iso(13), reason: "The photo is too blurry to read the total." },
    links: [link(8, "request", "req_1049")],
  });
  receipt({
    id: "rcp_3009",
    fileName: "craft-supplies.jpg",
    sha256: "sha_dragon_420",
    vendor: "Dragon Mart Crafts",
    receiptDate: day(82),
    amountMinor: 42_000,
    notes: "First of several receipts for the bulk order.",
    status: "reviewed",
    uploadedBy: "u_marta",
    uploadedAt: iso(78),
    review: { outcome: "reviewed", by: "u_fatima", at: iso(72) },
    links: [link(9, "expense", "exp_2010")],
  });
  receipt({
    id: "rcp_3010",
    fileName: "hardware-store.png",
    contentType: "image/png",
    sha256: "sha_hardware",
    vendor: "Ace Hardware",
    receiptDate: day(2),
    amountMinor: 6_500,
    status: "needs_review",
    uploadedBy: "u_olu",
    uploadedAt: iso(2),
    links: [],
  });
  receipt({
    id: "rcp_3011",
    fileName: "water-and-gloves.jpg",
    sha256: "sha_water",
    vendor: "Carrefour",
    receiptDate: day(6),
    amountMinor: 42_000,
    status: "reviewed",
    uploadedBy: "u_zara",
    uploadedAt: iso(6),
    review: { outcome: "reviewed", by: "u_hiba", at: iso(4) },
    links: [link(11, "request", "req_1046"), link(12, "expense", "exp_2006")],
  });
  receipt({
    id: "rcp_3012",
    fileName: "film-night-snacks.jpg",
    sha256: "sha_snacks",
    vendor: "Spinneys",
    receiptDate: day(10),
    amountMinor: 31_000,
    status: "reviewed",
    uploadedBy: "u_fatima",
    uploadedAt: iso(9),
    review: { outcome: "reviewed", by: "u_hiba", at: iso(7) },
    links: [link(13, "request", "req_1047"), link(14, "expense", "exp_2008")],
  });
  receipt({
    id: "rcp_3013",
    fileName: "welcome-packs.pdf",
    sha256: "sha_welcome",
    vendor: "Print Hub",
    receiptDate: day(31),
    amountMinor: 27_500,
    status: "reviewed",
    uploadedBy: "u_olu",
    uploadedAt: iso(30),
    review: { outcome: "reviewed", by: "u_fatima", at: iso(28) },
    links: [link(15, "request", "req_1048"), link(16, "expense", "exp_2009")],
  });

  // ---- Comments ----
  s.comments.push(
    { id: "fcm_1", campId, requestId: "req_1041", authorId: "u_olu", body: "Second receipt is from the same shop as the craft order; explained in the receipt.", createdAt: iso(3, 12) },
    { id: "fcm_2", campId, requestId: "req_1045", authorId: "u_lucas", body: "Happy to approve once the quote is attached.", createdAt: iso(7, 12) },
    { id: "fcm_3", campId, requestId: "req_1045", authorId: "u_marta", body: "Asking Trophy World for an itemised quote today.", createdAt: iso(6, 9) },
    { id: "fcm_4", campId, requestId: "req_1042", authorId: "u_daniel", body: "Approved for the committee. Needs a second finance officer because Fatima submitted it.", createdAt: iso(4, 12) },
  );

  // ---- Audit (newest last; ids are stable for demo links) ----
  let a = 4000;
  const audit = (e: Omit<StoredAudit, "id" | "campId" | "fiscalYearId" | "requestId" | "meta"> & Partial<StoredAudit>) => {
    const id = e.id ?? `aud_${++a}`;
    s.audit.push({ campId, fiscalYearId: open.id, requestId: `req_seed_${id}`, meta: {}, ...e, id });
    return id;
  };
  audit({
    id: "aud_4001",
    occurredAt: iso(100),
    actorId: "u_fatima",
    action: "allocation.adjusted",
    entityType: "allocation",
    entityId: "alc_social_events",
    entityReference: "Camp events",
    amountChange: aed(200_000),
    before: { allocated: aed(1_800_000) },
    after: { allocated: aed(2_000_000) },
    reason: "Spring fair sponsorship received from the developer.",
    meta: { allocationId: "alc_social_events", baseMinor: 200_000 },
  });
  audit({
    id: "aud_4002",
    occurredAt: iso(90),
    actorId: "u_hiba",
    action: "allocation.transferred",
    entityType: "transfer",
    entityId: "trf_1",
    entityReference: "Sports day → Community garden",
    amountChange: aed(50_000),
    before: { from: aed(600_000), to: aed(400_000) },
    after: { from: aed(550_000), to: aed(450_000) },
    reason: "Garden timber came in over the estimate.",
    meta: { fromAllocationId: "alc_children_sports", toAllocationId: "alc_env_garden", baseMinor: 50_000 },
  });
  audit({
    id: "aud_4003",
    occurredAt: iso(60),
    actorId: "u_fatima",
    action: "request.approved",
    entityType: "request",
    entityId: "req_1040",
    entityReference: "FR-1040",
    amountChange: { amountMinor: 100_000, currency: "USD" },
    after: { status: "approved", committed: aed(convertMinor(100_000, "USD", BASE, r1.value)) },
    meta: { expenseId: "exp_2007" },
  });
  audit({
    id: "aud_4004",
    occurredAt: iso(50, 14),
    actorId: "u_fatima",
    action: "payment.recorded",
    entityType: "payment",
    entityId: "fpay_5",
    entityReference: "EX-2007",
    amountChange: { amountMinor: 40_000, currency: "USD" },
    after: { paid: { amountMinor: 40_000, currency: "USD" } },
    reversedBy: { entryId: "aud_4005", at: iso(48) },
    meta: { expenseId: "exp_2007", paymentId: "fpay_5" },
  });
  audit({
    id: "aud_4005",
    occurredAt: iso(48),
    actorId: "u_hiba",
    action: "entry.reversed",
    entityType: "payment",
    entityId: "fpay_5",
    entityReference: "EX-2007",
    amountChange: { amountMinor: -40_000, currency: "USD" },
    before: { paid: { amountMinor: 40_000, currency: "USD" } },
    after: { paid: { amountMinor: 0, currency: "USD" } },
    reason: "Recorded against the wrong supplier invoice; the bank returned the transfer.",
    reversalOf: "aud_4004",
    meta: { expenseId: "exp_2007", paymentId: "fpay_5" },
  });
  audit({
    id: "aud_4006",
    occurredAt: iso(35, 14),
    actorId: "u_hiba",
    action: "payment.recorded",
    entityType: "payment",
    entityId: "fpay_6",
    entityReference: "EX-2007",
    amountChange: { amountMinor: 60_000, currency: "USD" },
    meta: { expenseId: "exp_2007", paymentId: "fpay_6" },
  });
  audit({
    id: "aud_4007",
    occurredAt: iso(20, 15),
    actorId: "u_hiba",
    action: "refund.recorded",
    entityType: "refund",
    entityId: "fref_1",
    entityReference: "EX-2007",
    amountChange: { amountMinor: 10_000, currency: "USD" },
    reason: "One light returned unused",
    meta: { expenseId: "exp_2007", refundId: "fref_1" },
  });
  audit({
    id: "aud_4008",
    occurredAt: iso(30),
    actorId: "u_hiba",
    action: "commitment.cancelled",
    entityType: "cancellation",
    entityId: "exp_2012",
    entityReference: "EX-2012",
    amountChange: aed(-100_000),
    reason: "Supplier double-booked the date; deposit kept as credit",
    meta: { expenseId: "exp_2012" },
  });
  audit({
    id: "aud_4009",
    occurredAt: iso(12, 14),
    actorId: "u_fatima",
    action: "payment.recorded",
    entityType: "payment",
    entityId: "fpay_4",
    entityReference: "EX-2005",
    amountChange: aed(50_000),
    meta: { expenseId: "exp_2005", paymentId: "fpay_4" },
  });
  audit({
    id: "aud_4010",
    occurredAt: iso(18, 14),
    actorId: "u_fatima",
    action: "payment.recorded",
    entityType: "payment",
    entityId: "fpay_1",
    entityReference: "EX-2002",
    amountChange: aed(90_000),
    meta: { expenseId: "exp_2002", paymentId: "fpay_1" },
  });
  audit({
    id: "aud_4011",
    occurredAt: iso(5, 14),
    actorId: "u_hiba",
    action: "payment.recorded",
    entityType: "payment",
    entityId: "fpay_3",
    entityReference: "EX-2004",
    amountChange: aed(180_000),
    meta: { expenseId: "exp_2004", paymentId: "fpay_3" },
  });
  audit({
    id: "aud_4012",
    occurredAt: iso(13),
    actorId: "u_marta",
    action: "request.rejected",
    entityType: "request",
    entityId: "req_1049",
    entityReference: "FR-1049",
    reason: "The receipt is unreadable and the supplier delivers for free.",
  });
  audit({
    id: "aud_4013",
    occurredAt: iso(110),
    actorId: "u_aiko",
    action: "settings.updated",
    entityType: "settings",
    entityId: "settings",
    before: { enabledCurrencies: ["AED", "USD"] },
    after: { enabledCurrencies: ["AED", "USD", "EUR"] },
  });
  audit({
    id: "aud_4014",
    occurredAt: iso(3),
    actorId: "u_fatima",
    action: "signoff.recorded",
    entityType: "reconciliation",
    entityId: "evt_talent",
    entityReference: "Talent show",
    after: { scope: "event", scopeId: "evt_talent" },
  });
  audit({
    id: "aud_4015",
    occurredAt: iso(200),
    actorId: "u_fatima",
    action: "rollover.completed",
    entityType: "rollover",
    entityId: closing.id,
    entityReference: `${closing.name} → ${open.name}`,
    fiscalYearId: closing.id,
  });
  s.signOffs.push({ key: `${open.id}:event:evt_talent`, campId, by: "u_fatima", at: iso(3), note: "Prizes and lighting paid in full." });
}

// ---------------------------------------------------------------------------------------------------------------
// Elm Crossing (Premium, AED): one committee with monthly actuals for the trends chart.

function seedElm(s: FinanceSeed, now: number) {
  const campId = "camp_elm";
  const tz = "Asia/Dubai";
  const iso = (daysAgo: number) => new Date(now - daysAgo * DAY).toISOString();
  const day = (daysAgo: number) => localDateInZone(new Date(now - daysAgo * DAY), tz);
  const [open, closing, closed] = fiscalYearsFor(campId, now, tz, "AED") as [StoredYear, StoredYear, StoredYear];
  s.years.push(open, closing, closed);
  s.settings.push({
    campId,
    baseCurrency: "AED",
    enabledCurrencies: ["AED"],
    policy: { prohibitSelfApproval: true, requireReceiptsForReimbursement: true },
    version: 1,
  });
  s.rules.push({
    id: "frl_elm_all",
    campId,
    name: "All requests",
    position: 1,
    appliesTo: ["spending", "reimbursement"],
    committeeIds: [],
    minAmount: { amountMinor: 0, currency: "AED" },
    steps: [{ approverRole: "committee_chair", required: 1 }],
    version: 1,
    archived: false,
  });
  s.allocations.push(
    { id: "alc_elm_family", campId, fiscalYearId: open.id, committeeId: "cmt_elm_social", name: "Family days", category: "Events", allocatedMinor: 1_000_000, version: 1, createdAt: iso(230) },
    { id: "alc_elm_supplies", campId, fiscalYearId: open.id, committeeId: "cmt_elm_social", name: "Supplies", category: "Supplies", allocatedMinor: 500_000, version: 1, createdAt: iso(230) },
  );
  const months = [200, 170, 140, 110, 80, 50, 20];
  months.forEach((daysAgo, i) => {
    const amount = 60_000 + i * 15_000;
    s.expenses.push({
      id: `exp_elm_${i + 1}`,
      campId,
      fiscalYearId: open.id,
      reference: `EX-E${100 + i}`,
      description: `Family day ${i + 1}`,
      committeeId: "cmt_elm_social",
      allocationId: i % 2 ? "alc_elm_supplies" : "alc_elm_family",
      source: { type: "direct" },
      vendor: "Elm Events Co.",
      currency: "AED",
      committedMinor: amount,
      commitBaseMinor: amount,
      payments: [
        {
          id: `fpay_elm_${i + 1}`,
          amountMinor: amount,
          baseMinor: amount,
          paidOn: day(daysAgo),
          method: "bank_transfer",
          recordedBy: "u_chidi",
          recordedAt: iso(daysAgo),
          reversed: false,
        },
      ],
      refunds: [],
      version: 2,
      createdAt: iso(daysAgo + 5),
    });
  });
}
