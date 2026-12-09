import type { Session } from "../../contract";
import type { BillingInterval, BillingSummary, ChangePreview, Invoice, InvoiceStatus, PlanOption, Subscription } from "./types";
import type { PlanKey } from "@/lib/entitlements/plans";

/** Billing (docs/api-contract.md § Billing). Needs billing.manage. Billing reads and payment stay open while suspended. */
export interface BillingApi {
  // GET /camps/{campId}/billing
  billingSummary(session: Session, campId: string): Promise<BillingSummary>;
  // GET /camps/{campId}/billing/plans
  billingPlans(session: Session, campId: string): Promise<PlanOption[]>;
  // POST /camps/{campId}/billing/preview
  previewPlanChange(session: Session, campId: string, input: { plan: PlanKey; interval: BillingInterval }): Promise<ChangePreview>;
  // POST /camps/{campId}/billing/subscription (409 over_limit; 402 payment_method_required → hosted page)
  changePlan(session: Session, campId: string, input: { plan: PlanKey; interval: BillingInterval }, version: number): Promise<{ subscription: Subscription; redirectUrl?: string }>;
  // DELETE /camps/{campId}/billing/subscription/scheduled-change
  cancelScheduledChange(session: Session, campId: string, version: number): Promise<Subscription>;
  // PATCH /camps/{campId}/billing/subscription { autoRenew }
  setAutoRenew(session: Session, campId: string, autoRenew: boolean, version: number): Promise<Subscription>;
  // POST /camps/{campId}/billing/coupon (422 invalid_coupon | coupon_expired | coupon_not_applicable)
  applyCoupon(session: Session, campId: string, code: string): Promise<Subscription>;
  // DELETE /camps/{campId}/billing/coupon
  removeCoupon(session: Session, campId: string): Promise<Subscription>;
  // GET /camps/{campId}/billing/invoices?status&page
  invoices(session: Session, campId: string, query: { status?: InvoiceStatus; page?: number }): Promise<{ items: Invoice[]; total: number; page: number; pageSize: number }>;
  // POST /camps/{campId}/billing/portal → the provider's hosted page (payment method, checkout)
  billingPortal(session: Session, campId: string, input: { purpose: "payment_method" | "checkout"; returnUrl: string }): Promise<{ url: string }>;
  // POST /camps/{campId}/billing/portal/complete (mock only: the provider's webhook in real mode)
  completePortal(session: Session, campId: string, sessionId: string, outcome: "success" | "cancel"): Promise<Subscription>;
  // POST /camps/{campId}/billing/retry (402 payment_failed)
  retryPayment(session: Session, campId: string): Promise<Subscription>;
}
