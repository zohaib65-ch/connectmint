// Connect Marketplace and integration grants contract (M4 Batch 5; docs/api-contract.md § Connect Marketplace).
// Every call names the caller's side: `{ suite, tenantId }` (a camp, a household, a business or the platform). Data
// crosses tenants only inside a request or grant: 404 for anything the side can't see, 403 for a role that can't act,
// 409 grant_revoked once exchange has stopped, 422 consent_required without consent.
import type { Session } from "../../contract";
import type {
  AssignOptions,
  ConnectSide,
  GrantsView,
  MarketplaceResults,
  MarketProfile,
  MarketProfileInput,
  ModerationAction,
  ModerationView,
  ProviderDetail,
  RequestAction,
  RequestInput,
  RequestStatus,
  RequestSummary,
  ServiceRequest,
  StepInput,
  TransportView,
} from "./types";

export interface ConnectApi {
  // GET /connect/{suite}/{tenantId}/marketplace?q&category&area&verified
  connectMarketplace(session: Session, side: ConnectSide, q: { q?: string; category?: string; area?: string; verified?: boolean }): Promise<MarketplaceResults>;
  // GET /connect/{suite}/{tenantId}/marketplace/{slug}
  connectProvider(session: Session, side: ConnectSide, slug: string): Promise<ProviderDetail>;
  // POST /connect/{suite}/{tenantId}/marketplace/{slug}/reports { reason }
  reportConnectProvider(session: Session, side: ConnectSide, slug: string, reason: string): Promise<{ reported: true }>;
  // GET /connect/{suite}/{tenantId}/requests?status
  connectRequests(session: Session, side: ConnectSide, q: { status?: RequestStatus | "open" }): Promise<{ items: RequestSummary[]; openCount: number }>;
  // GET /connect/{suite}/{tenantId}/requests/{id}
  connectRequest(session: Session, side: ConnectSide, requestId: string): Promise<{ request: ServiceRequest; assign: AssignOptions | null }>;
  // POST /connect/{suite}/{tenantId}/requests (Idempotency-Key; 422 consent_required)
  createConnectRequest(session: Session, side: ConnectSide, input: RequestInput, key: string): Promise<ServiceRequest>;
  // POST /connect/{suite}/{tenantId}/requests/{id}/{action} (If-Match, Idempotency-Key)
  connectRequestStep(session: Session, side: ConnectSide, requestId: string, action: RequestAction, input: StepInput, version: number, key: string): Promise<ServiceRequest>;
  // GET /connect/{suite}/{tenantId}/grants
  connectGrants(session: Session, side: ConnectSide): Promise<GrantsView>;
  // POST /connect/{suite}/{tenantId}/grants/{id}/revoke { reason } (If-Match)
  revokeConnectGrant(session: Session, side: ConnectSide, grantId: string, reason: string, version: number): Promise<GrantsView>;
  // GET /connect/{suite}/{tenantId}/moderation (camp admins: their camp; platform: everything)
  connectModeration(session: Session, side: ConnectSide): Promise<ModerationView>;
  // POST /connect/{suite}/{tenantId}/moderation/{providerId}/{action} { audience } (If-Match)
  moderateConnectListing(session: Session, side: ConnectSide, providerId: string, audience: string, action: ModerationAction, version: number): Promise<ModerationView>;
  // GET /businesses/{id}/marketplace-profile
  connectProfile(session: Session, businessId: string): Promise<MarketProfile>;
  // PUT /businesses/{id}/marketplace-profile (If-Match)
  updateConnectProfile(session: Session, businessId: string, input: MarketProfileInput, version: number): Promise<MarketProfile>;
  // POST /businesses/{id}/marketplace-profile/verification
  requestConnectVerification(session: Session, businessId: string): Promise<MarketProfile>;
  // GET /connect/{suite}/{tenantId}/transport (camp bus coordinators and admins; transport providers)
  connectTransport(session: Session, side: ConnectSide): Promise<TransportView>;
  // POST /camps/{campId}/transport-links { routeId, providerSlug, consent } (Idempotency-Key)
  linkConnectTransport(session: Session, campId: string, input: { routeId: string; providerSlug: string; consent: boolean }, key: string): Promise<TransportView>;
  // PUT /businesses/{id}/transport-links/{linkId}/assignment { driverId, vehicleId } (If-Match)
  assignConnectTransport(session: Session, businessId: string, linkId: string, input: { driverId: string; vehicleId: string }, version: number): Promise<TransportView>;
  // POST /businesses/{id}/vehicles/{vehicleId}/maintenance { kind, note, nextService, status } (If-Match)
  logConnectMaintenance(session: Session, businessId: string, vehicleId: string, input: { kind: string; note: string; nextService: string; status: "ok" | "due" | "off_road" }, version: number): Promise<TransportView>;
}
