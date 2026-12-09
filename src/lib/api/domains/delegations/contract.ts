import type { Session } from "../../contract";
import type {
  AppointInput,
  Delegation,
  DelegationChange,
  DelegationDetail,
  DelegationOptions,
  DelegationPage,
  DelegationQuery,
  MyDelegation,
} from "./types";

/** Delegations (docs/api-contract.md § Delegations). Admin endpoints need admin.access; `me` endpoints need a delegation. */
export interface DelegationsApi {
  // GET /camps/{campId}/delegation-areas
  delegationOptions(session: Session, campId: string): Promise<DelegationOptions>;
  // GET /camps/{campId}/delegations?status&area&q&page
  delegations(session: Session, campId: string, query: DelegationQuery): Promise<DelegationPage>;
  // GET /camps/{campId}/delegations/{id}
  delegation(session: Session, campId: string, delegationId: string): Promise<DelegationDetail>;
  // POST /camps/{campId}/delegations (409 duplicate_delegation, 422 not_eligible, 403 out_of_scope)
  appointDelegation(session: Session, campId: string, input: AppointInput): Promise<Delegation>;
  // POST /camps/{campId}/delegations/{id}/activate
  activateDelegation(session: Session, campId: string, delegationId: string, version: number): Promise<Delegation>;
  // PATCH /camps/{campId}/delegations/{id} (narrow keys, change limit or expiry; 409 limit_below_used)
  updateDelegation(session: Session, campId: string, delegationId: string, change: DelegationChange, version: number): Promise<Delegation>;
  // POST /camps/{campId}/delegations/{id}/transfer
  transferDelegation(
    session: Session,
    campId: string,
    delegationId: string,
    input: { toPersonId: string; reason: string },
    version: number,
  ): Promise<Delegation>;
  // POST /camps/{campId}/delegations/{id}/revoke (also ends its assistants)
  revokeDelegation(session: Session, campId: string, delegationId: string, reason: string, version: number): Promise<Delegation>;
  // GET /camps/{campId}/me/delegations
  myDelegations(session: Session, campId: string): Promise<Delegation[]>;
  // GET /camps/{campId}/me/delegations/{id} (403 delegation_inactive once revoked or expired)
  myDelegation(session: Session, campId: string, delegationId: string): Promise<MyDelegation>;
  // GET /camps/{campId}/me/delegations/{id}/assistant-candidates (403 unless the caller holds it with assistants allowed)
  assistantCandidates(session: Session, campId: string, delegationId: string): Promise<{ id: string; name: string; house?: string }[]>;
}
