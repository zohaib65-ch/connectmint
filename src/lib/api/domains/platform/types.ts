// Platform console (PLT-01…06). Platform staff only; never mixed into a camp's data.

import type { Money } from "../../types";
import type { FeatureKey, PlanKey } from "@/lib/entitlements/plans";

export type TenantStatus = "trialing" | "active" | "past_due" | "grace" | "suspended" | "cancelled";

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  plan: PlanKey;
  status: TenantStatus;
  interval: "monthly" | "annual";
  residents: number;
  mrr: Money;
  country: string;
  createdAt: string;
  ownerName: string;
  graceEndsAt?: string;
  demo: boolean;
};

export type EntitlementOverride = { feature: FeatureKey; label: string; enabled: boolean; reason: string; expiresAt?: string };
export type TenantDetail = Tenant & {
  features: { key: FeatureKey; label: string; inPlan: boolean; effective: boolean }[];
  overrides: EntitlementOverride[];
  invoices: PlatformInvoice[];
  tickets: SupportTicket[];
  history: PlatformAuditEntry[];
  version: number;
};

export type PlatformOverview = {
  tenants: number;
  byStatus: Record<TenantStatus, number>;
  byPlan: Record<PlanKey, number>;
  mrr: Money;
  failedPayments: number;
  trialsEndingSoon: number;
  openTickets: number;
  mrrTrend: { month: string; mrrMinor: number }[];
  attention: { tenantId: string; name: string; reason: string }[];
};

export type PlatformPlan = { key: PlanKey; monthly: Money; annual: Money; tenants: number; residentsLimit: number | null; storageGb: number; features: FeatureKey[] };

export type PlatformInvoice = { id: string; number: string; tenantId: string; tenantName: string; issuedOn: string; amount: Money; status: "paid" | "open" | "failed" | "void" };

export type TicketStatus = "open" | "pending" | "resolved";
export type SupportTicket = {
  id: string;
  tenantId: string;
  tenantName: string;
  subject: string;
  category: "billing" | "access" | "bug" | "data" | "other";
  priority: "low" | "normal" | "high" | "urgent";
  status: TicketStatus;
  openedAt: string;
  requester: string;
  assignee?: string;
  messages: { by: string; at: string; body: string; internal: boolean }[];
};

export type PlatformAuditEntry = { id: string; at: string; actor: string; action: string; tenantId?: string; tenantName?: string; reason?: string };

export type TenantQuery = { q?: string; status?: TenantStatus; plan?: PlanKey; page?: number };
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };
