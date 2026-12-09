// Billing (BIL-01…03). Payment details are only ever entered on the provider's hosted pages.

import type { Money } from "../../types";
import type { FeatureKey, PlanKey } from "@/lib/entitlements/plans";

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "grace" | "suspended" | "cancelled";
export type BillingInterval = "monthly" | "annual";

export type Subscription = {
  plan: PlanKey;
  status: SubscriptionStatus;
  interval: BillingInterval;
  price: Money;
  renewsOn?: string;
  trialEndsOn?: string;
  graceEndsAt?: string;
  autoRenew: boolean;
  coupon?: { code: string; percentOff: number; endsOn?: string };
  paymentMethod?: { brand: string; last4: string; expMonth: number; expYear: number };
  scheduledChange?: { plan: PlanKey; interval: BillingInterval; effectiveOn: string };
  entitlements: { key: FeatureKey; label: string; included: boolean; plan: PlanKey; override?: boolean }[];
  version: number;
};

export type UsageItem = { key: "residents" | "storage" | "ai" | "admins"; label: string; used: number; limit: number | null; unit: string };
export type BillingSummary = { subscription: Subscription; usage: UsageItem[]; nextInvoice?: Money; recentInvoices: Invoice[] };

export type PlanOption = {
  key: PlanKey;
  monthly: Money;
  annual: Money;
  summary: string;
  limits: { residents: number | null; storageGb: number; aiQuestions: number; admins: number };
  features: FeatureKey[];
  current: boolean;
};

export type ChangePreview = {
  plan: PlanKey;
  interval: BillingInterval;
  direction: "upgrade" | "downgrade" | "interval";
  effective: "now" | "period_end";
  effectiveOn: string;
  dueNow: Money;
  nextInvoice: Money;
  gained: { key: FeatureKey; label: string }[];
  lost: { key: FeatureKey; label: string }[];
  overLimits: { label: string; used: number; limit: number; unit: string }[];
  blocked?: string;
  needsPaymentMethod: boolean;
};

export type InvoiceStatus = "paid" | "open" | "failed" | "void";
export type Invoice = { id: string; number: string; issuedOn: string; periodFrom: string; periodTo: string; amount: Money; status: InvoiceStatus; pdfUrl: string; description: string };
