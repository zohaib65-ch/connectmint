import type { Session } from "../../contract";
import type { FeatureKey } from "@/lib/entitlements/plans";
import type { Paged, PlatformAuditEntry, PlatformInvoice, PlatformOverview, PlatformPlan, SupportTicket, Tenant, TenantDetail, TenantQuery, TicketStatus } from "./types";

/** Platform console (docs/api-contract.md § Platform). Needs platform.access; anyone else gets 404. */
export interface PlatformApi {
  platformOverview(session: Session): Promise<PlatformOverview>;
  platformTenants(session: Session, query: TenantQuery): Promise<Paged<Tenant>>;
  platformTenant(session: Session, tenantId: string): Promise<TenantDetail>;
  // POST /platform/tenants/{id}/status { action: suspend | restore | extend_grace, reason, days? }
  setTenantStatus(session: Session, tenantId: string, input: { action: "suspend" | "restore" | "extend_grace"; reason: string; days?: number }, version: number): Promise<TenantDetail>;
  // PUT /platform/tenants/{id}/entitlements/{feature} (null removes the override)
  setEntitlementOverride(session: Session, tenantId: string, feature: FeatureKey, input: { enabled: boolean; reason: string; expiresOn?: string } | null): Promise<TenantDetail>;
  platformPlans(session: Session): Promise<PlatformPlan[]>;
  platformInvoices(session: Session, query: { status?: string; q?: string; page?: number }): Promise<Paged<PlatformInvoice>>;
  supportTickets(session: Session, query: { status?: TicketStatus; q?: string; page?: number }): Promise<Paged<SupportTicket>>;
  supportTicket(session: Session, ticketId: string): Promise<SupportTicket>;
  updateSupportTicket(session: Session, ticketId: string, input: { status?: TicketStatus; assignToMe?: boolean; reply?: string; internal?: boolean }): Promise<SupportTicket>;
  platformAudit(session: Session, query: { page?: number }): Promise<Paged<PlatformAuditEntry>>;
}
