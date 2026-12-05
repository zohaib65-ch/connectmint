import { z } from "zod";
import { minorDigits, type Money } from "@/lib/format/money";

// Finance form schemas (react-hook-form + zod). Money is typed as text and parsed into integer minor units with
// string arithmetic only (business rule 2): 0 digits for JPY, 2 for AED, 3 for KWD. No floats anywhere.

/**
 * Parses "1,250.50" into minor units for `currency`, or null when invalid (letters, too many decimals, negative,
 * more than 13 whole digits). Pure string arithmetic.
 */
export function toMinorUnits(text: string, currency: string): number | null {
  const cleaned = text.replace(/[\s,]/g, "");
  if (!/^\d{1,13}(\.\d+)?$/.test(cleaned)) return null;
  const digits = minorDigits(currency);
  const [whole = "0", fraction = ""] = cleaned.split(".");
  if (fraction.length > digits) return null;
  const minor = `${whole}${fraction.padEnd(digits, "0")}`.replace(/^0+(?=\d)/, "");
  const value = Number.parseInt(minor, 10);
  return Number.isSafeInteger(value) ? value : null;
}

/** Minor units back to the plain text a MoneyField shows while editing ("1250.50"), without grouping. */
export function fromMinorUnits(amountMinor: number, currency: string): string {
  const digits = minorDigits(currency);
  const negative = amountMinor < 0;
  const s = String(Math.abs(amountMinor)).padStart(digits + 1, "0");
  const text = digits ? `${s.slice(0, -digits)}.${s.slice(-digits)}` : s;
  return negative ? `-${text}` : text;
}

/** Builds Money from validated form text. Call only after the schema passed. */
export function toMoney(text: string, currency: string): Money {
  return { amountMinor: toMinorUnits(text, currency) ?? 0, currency };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const reasonField = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `Keep it under ${max} characters.`);

type MoneyRule = { min?: number; max?: number; maxMessage?: string; allowZero?: boolean };

/** Adds a money-text issue at `path` when the text isn't a valid amount for the currency or breaks the bounds. */
function checkMoney(text: string, currency: string, path: (string | number)[], ctx: z.RefinementCtx, rule: MoneyRule = {}) {
  const minor = toMinorUnits(text, currency);
  if (minor === null) {
    const digits = currency ? minorDigits(currency) : 2;
    ctx.addIssue({
      code: "custom",
      path,
      message: digits === 0 ? "Enter a whole amount without decimals." : `Enter an amount with up to ${digits} decimal places.`,
    });
    return null;
  }
  if (minor === 0 && !rule.allowZero) ctx.addIssue({ code: "custom", path, message: "Enter an amount greater than zero." });
  else if (rule.min !== undefined && minor < rule.min) ctx.addIssue({ code: "custom", path, message: "This amount is too small." });
  else if (rule.max !== undefined && minor > rule.max)
    ctx.addIssue({ code: "custom", path, message: rule.maxMessage ?? "This amount is too large." });
  return minor;
}

// ---------------------------------------------------------------------------------------------------------------
// FIN-04 request / reimbursement

const lineItem = z.object({ description: z.string().trim().max(120, "Keep each line under 120 characters."), amount: z.string() });

/**
 * `remainingLimitMinor` (base currency) blocks a COO above their remaining spending limit when the amount is in
 * base currency; for other currencies the API's preview and 403 spending_limit_exceeded decide.
 */
export const requestSchema = (opts: { baseCurrency: string; remainingLimitMinor?: number; receiptsRequired: boolean; today: string }) =>
  z
    .object({
      type: z.enum(["spending", "reimbursement"]),
      committeeId: z.string().min(1, "Choose the committee."),
      allocationId: z.string().min(1, "Choose the budget line."),
      title: z.string().trim().min(3, "Give the request a short title.").max(120, "Keep the title under 120 characters."),
      description: z.string().trim().min(1, "Describe what the money is for.").max(2000, "Keep the description under 2000 characters."),
      amount: z.string(),
      currency: z.string().length(3, "Choose a currency."),
      lineItems: z.array(lineItem).max(20, "Add up to 20 lines."),
      payee: z.string().trim().max(120, "Keep the payee under 120 characters."),
      neededBy: z.string(),
      eventId: z.string(),
      receiptIds: z.array(z.string()).max(10, "Attach up to 10 receipts."),
      submit: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const total = checkMoney(v.amount, v.currency, ["amount"], ctx, {
        ...(v.currency === opts.baseCurrency && opts.remainingLimitMinor !== undefined
          ? { max: opts.remainingLimitMinor, maxMessage: "This is above your remaining spending limit." }
          : {}),
      });
      if (v.lineItems.length) {
        let sum = 0;
        v.lineItems.forEach((l, i) => {
          if (!l.description) ctx.addIssue({ code: "custom", path: ["lineItems", i, "description"], message: "Describe this line." });
          sum += checkMoney(l.amount, v.currency, ["lineItems", i, "amount"], ctx) ?? 0;
        });
        if (total !== null && sum !== total)
          ctx.addIssue({ code: "custom", path: ["lineItems"], message: "The lines must add up to the total amount." });
      }
      if (v.neededBy && (!ISO_DATE.test(v.neededBy) || v.neededBy < opts.today))
        ctx.addIssue({ code: "custom", path: ["neededBy"], message: "Choose today or a later date." });
      if (v.submit && v.type === "reimbursement" && opts.receiptsRequired && v.receiptIds.length === 0)
        ctx.addIssue({ code: "custom", path: ["receiptIds"], message: "Add at least one receipt for a reimbursement." });
    });
export type RequestValues = z.input<ReturnType<typeof requestSchema>>;

// ---------------------------------------------------------------------------------------------------------------
// FIN-03 decision and comments

export const decisionSchema = z
  .object({
    decision: z.enum(["approve", "reject", "request_changes"]),
    comment: z.string().trim().max(2000, "Keep the comment under 2000 characters."),
  })
  .superRefine((v, ctx) => {
    if (v.decision !== "approve" && !v.comment)
      ctx.addIssue({
        code: "custom",
        path: ["comment"],
        message: v.decision === "reject" ? "Give a reason for rejecting." : "Say what needs to change.",
      });
  });
export type DecisionValues = z.input<typeof decisionSchema>;

export const commentSchema = z.object({
  body: z.string().trim().min(1, "Write a comment.").max(2000, "Keep the comment under 2000 characters."),
});
export type CommentValues = z.input<typeof commentSchema>;

// ---------------------------------------------------------------------------------------------------------------
// FIN-05 receipts

export const RECEIPT_ACCEPT = ["application/pdf", "image/jpeg", "image/png", "image/heic"] as const;

/** Spec wording for receipt file problems (FIN-04 request form, FIN-05 upload). */
const receiptFileBase = {
  type: (f: string) => `${f} is not a PDF, JPEG, PNG or HEIC file.`,
  size: (f: string) => `${f} is larger than 10 MB.`,
};
export const RECEIPT_FILE_MESSAGES_REQUEST = { ...receiptFileBase, count: () => "You can attach up to 10 receipts." };
export const RECEIPT_FILE_MESSAGES_UPLOAD = { ...receiptFileBase, count: () => "Upload up to 10 receipts at a time." };
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
export const RECEIPTS_PER_REQUEST = 10;

export const receiptSchema = (opts: { today: string; duplicate: boolean }) =>
  z
    .object({
      vendor: z.string().trim().min(1, "Enter the vendor name.").max(120, "Keep the vendor under 120 characters."),
      receiptDate: z.string().regex(ISO_DATE, "Enter the receipt date."),
      amount: z.string(),
      currency: z.string().length(3, "Choose a currency."),
      taxAmount: z.string(),
      receiptNumber: z.string().trim().max(60, "Keep the receipt number under 60 characters."),
      notes: z.string().trim().max(500, "Keep notes under 500 characters."),
      duplicateReason: z.string().trim().max(500, "Keep the reason under 500 characters."),
    })
    .superRefine((v, ctx) => {
      if (v.receiptDate > opts.today)
        ctx.addIssue({ code: "custom", path: ["receiptDate"], message: "The receipt date can't be in the future." });
      const total = checkMoney(v.amount, v.currency, ["amount"], ctx);
      if (v.taxAmount)
        checkMoney(v.taxAmount, v.currency, ["taxAmount"], ctx, {
          allowZero: true,
          ...(total !== null ? { max: total, maxMessage: "Tax can't be more than the total." } : {}),
        });
      if (opts.duplicate && v.duplicateReason.length < 5)
        ctx.addIssue({
          code: "custom",
          path: ["duplicateReason"],
          message: "Say why this receipt isn't a duplicate (at least 5 characters).",
        });
    });
export type ReceiptValues = z.input<ReturnType<typeof receiptSchema>>;

export const receiptReviewSchema = z
  .object({ outcome: z.enum(["reviewed", "rejected"]), reason: z.string().trim().max(500, "Keep the reason under 500 characters.") })
  .superRefine((v, ctx) => {
    if (v.outcome === "rejected" && !v.reason)
      ctx.addIssue({ code: "custom", path: ["reason"], message: "Say why the receipt is rejected." });
  });
export type ReceiptReviewValues = z.input<typeof receiptReviewSchema>;

// ---------------------------------------------------------------------------------------------------------------
// FIN-06 allocations and rollover (base currency)

export const allocationSchema = (baseCurrency: string) =>
  z
    .object({
      committeeId: z.string().min(1, "Choose the committee."),
      name: z.string().trim().min(1, "Name the budget line.").max(80, "Keep the name under 80 characters."),
      amount: z.string(),
      notes: z.string().trim().max(500, "Keep notes under 500 characters."),
    })
    .superRefine((v, ctx) => {
      checkMoney(v.amount, baseCurrency, ["amount"], ctx, { allowZero: true });
    });
export type AllocationValues = z.input<ReturnType<typeof allocationSchema>>;

/** `maxDecreaseMinor` is the line's available balance (409 below_spent otherwise). */
export const adjustSchema = (baseCurrency: string, maxDecreaseMinor: number) =>
  z
    .object({
      direction: z.enum(["increase", "decrease"]),
      amount: z.string(),
      reason: reasonField(3, 500, "Say why the budget line is changing."),
    })
    .superRefine((v, ctx) => {
      checkMoney(
        v.amount,
        baseCurrency,
        ["amount"],
        ctx,
        v.direction === "decrease"
          ? { max: Math.max(maxDecreaseMinor, 0), maxMessage: "You can't decrease below what's committed and spent." }
          : {},
      );
    });
export type AdjustValues = z.input<ReturnType<typeof adjustSchema>>;

export const transferSchema = (baseCurrency: string, availableByAllocation: Record<string, number>) =>
  z
    .object({
      fromAllocationId: z.string().min(1, "Choose where the money comes from."),
      toAllocationId: z.string().min(1, "Choose where the money goes."),
      amount: z.string(),
      reason: reasonField(3, 500, "Say why the funds are moving."),
    })
    .superRefine((v, ctx) => {
      if (v.fromAllocationId && v.fromAllocationId === v.toAllocationId)
        ctx.addIssue({ code: "custom", path: ["toAllocationId"], message: "Choose two different budget lines." });
      const max = availableByAllocation[v.fromAllocationId];
      checkMoney(
        v.amount,
        baseCurrency,
        ["amount"],
        ctx,
        max !== undefined ? { max: Math.max(max, 0), maxMessage: "That's more than the line has available." } : {},
      );
    });
export type TransferValues = z.input<ReturnType<typeof transferSchema>>;

export const rolloverSchema = (opts: { yearName: string; baseCurrency: string; availableByAllocation: Record<string, number> }) =>
  z
    .object({
      allocations: z.array(
        z.object({
          allocationId: z.string(),
          copy: z.boolean(),
          carryOver: z.enum(["none", "all", "custom"]),
          carryOverAmount: z.string(),
        }),
      ),
      confirmName: z.string(),
    })
    .superRefine((v, ctx) => {
      v.allocations.forEach((a, i) => {
        if (a.carryOver === "custom")
          checkMoney(a.carryOverAmount, opts.baseCurrency, ["allocations", i, "carryOverAmount"], ctx, {
            allowZero: true,
            max: Math.max(opts.availableByAllocation[a.allocationId] ?? 0, 0),
            maxMessage: "Carry over at most the available balance.",
          });
      });
      if (v.confirmName.trim() !== opts.yearName)
        ctx.addIssue({ code: "custom", path: ["confirmName"], message: `Type ${opts.yearName} exactly to confirm.` });
    });
export type RolloverValues = z.input<ReturnType<typeof rolloverSchema>>;

// ---------------------------------------------------------------------------------------------------------------
// FIN-07 / FIN-08 / FIN-09 expenses and money movements (amounts in the expense currency)

export const expenseSchema = (opts: { availableBaseMinor?: number; baseCurrency: string }) =>
  z
    .object({
      allocationId: z.string().min(1, "Choose the budget line."),
      description: z.string().trim().min(1, "Describe the expense.").max(200, "Keep the description under 200 characters."),
      vendor: z.string().trim().min(1, "Enter the vendor.").max(120, "Keep the vendor under 120 characters."),
      amount: z.string(),
      currency: z.string().length(3, "Choose a currency."),
      dueDate: z.string(),
    })
    .superRefine((v, ctx) => {
      checkMoney(v.amount, v.currency, ["amount"], ctx, {
        ...(v.currency === opts.baseCurrency && opts.availableBaseMinor !== undefined
          ? { max: Math.max(opts.availableBaseMinor, 0), maxMessage: "This would overdraw the budget line." }
          : {}),
      });
      if (v.dueDate && !ISO_DATE.test(v.dueDate)) ctx.addIssue({ code: "custom", path: ["dueDate"], message: "Choose a valid date." });
    });
export type ExpenseValues = z.input<ReturnType<typeof expenseSchema>>;

export const paymentSchema = (opts: { currency: string; outstandingMinor: number; today: string }) =>
  z
    .object({
      amount: z.string(),
      paidOn: z.string().regex(ISO_DATE, "Enter the payment date."),
      method: z.enum(["bank_transfer", "card", "cash", "cheque", "other"]),
      reference: z.string().trim().max(80, "Keep the reference under 80 characters."),
      receiptId: z.string(),
    })
    .superRefine((v, ctx) => {
      checkMoney(v.amount, opts.currency, ["amount"], ctx, {
        max: opts.outstandingMinor,
        maxMessage: "A payment can't be more than the outstanding amount.",
      });
      if (v.paidOn > opts.today) ctx.addIssue({ code: "custom", path: ["paidOn"], message: "The payment date can't be in the future." });
    });
export type PaymentValues = z.input<ReturnType<typeof paymentSchema>>;

export const refundSchema = (opts: { currency: string; refundableMinor: number; today: string }) =>
  z
    .object({
      amount: z.string(),
      refundedOn: z.string().regex(ISO_DATE, "Enter the refund date."),
      reason: reasonField(3, 500, "Say why the money came back."),
    })
    .superRefine((v, ctx) => {
      checkMoney(v.amount, opts.currency, ["amount"], ctx, {
        max: opts.refundableMinor,
        maxMessage: "A refund can't be more than paid minus refunded.",
      });
      if (v.refundedOn > opts.today)
        ctx.addIssue({ code: "custom", path: ["refundedOn"], message: "The refund date can't be in the future." });
    });
export type RefundValues = z.input<ReturnType<typeof refundSchema>>;

export const cancelCommitmentSchema = z.object({ reason: reasonField(3, 500, "Say why the commitment is cancelled.") });
export type CancelCommitmentValues = z.input<typeof cancelCommitmentSchema>;

// ---------------------------------------------------------------------------------------------------------------
// FIN-10 reversal, FIN-11 sign-off

export const reversalSchema = z.object({ reason: reasonField(10, 500, "Give a reason of at least 10 characters.") });
export type ReversalValues = z.input<typeof reversalSchema>;

export const signOffSchema = z.object({ note: z.string().trim().max(500, "Keep the note under 500 characters.") });
export type SignOffValues = z.input<typeof signOffSchema>;

// ---------------------------------------------------------------------------------------------------------------
// FIN-12 settings, rates and rules

/** Decimal string, positive, ≤ 8 decimal places (same rule as the API's 422 invalid_rate). */
export const RATE_PATTERN = /^(?!0+(\.0+)?$)\d{1,6}(\.\d{1,8})?$/;

export const rateSchema = z.object({
  currency: z.string().length(3, "Choose a currency."),
  rate: z.string().trim().regex(RATE_PATTERN, "Enter a positive rate with up to 8 decimal places, for example 3.6725."),
  effectiveOn: z.string().regex(ISO_DATE, "Choose the date the rate applies from."),
  source: z.string().trim().max(80, "Keep the source under 80 characters."),
});
export type RateValues = z.input<typeof rateSchema>;

export const settingsSchema = (baseCurrency: string) =>
  z
    .object({
      enabledCurrencies: z.array(z.string().regex(/^[A-Z]{3}$/, "Use ISO 4217 codes such as USD.")),
      prohibitSelfApproval: z.boolean(),
      requireReceiptsForReimbursement: z.boolean(),
    })
    .superRefine((v, ctx) => {
      if (!v.enabledCurrencies.includes(baseCurrency))
        ctx.addIssue({
          code: "custom",
          path: ["enabledCurrencies"],
          message: `${baseCurrency} is the base currency and must stay enabled.`,
        });
    });
export type SettingsValues = z.input<ReturnType<typeof settingsSchema>>;

export const ruleSchema = (baseCurrency: string) =>
  z
    .object({
      name: z.string().trim().min(1, "Name the rule.").max(80, "Keep the name under 80 characters."),
      appliesTo: z.array(z.enum(["spending", "reimbursement"])).min(1, "Choose at least one request type."),
      committeeIds: z.array(z.string()),
      minAmount: z.string(),
      maxAmount: z.string(),
      steps: z
        .array(
          z.object({
            approverRole: z.enum(["committee_treasurer", "committee_chair", "finance_officer", "camp_admin", "coordinator"]),
            required: z.number().int().min(1, "At least 1 approval.").max(3, "At most 3 approvals."),
          }),
        )
        .min(1, "Add at least one step.")
        .max(5, "Add up to 5 steps."),
    })
    .superRefine((v, ctx) => {
      const min = checkMoney(v.minAmount, baseCurrency, ["minAmount"], ctx, { allowZero: true });
      if (v.maxAmount) {
        const max = checkMoney(v.maxAmount, baseCurrency, ["maxAmount"], ctx);
        if (min !== null && max !== null && max <= min)
          ctx.addIssue({ code: "custom", path: ["maxAmount"], message: "The maximum must be above the minimum." });
      }
    });
export type RuleValues = z.input<ReturnType<typeof ruleSchema>>;
