// CampConnect integration contract (M3 Batch 4; docs/api-contract.md § CampConnect integration). Household-scoped:
// 404 to non-members. Connecting, changing what's shared and disconnecting need the owner (members.manage) who is also
// an active resident of that camp (403 otherwise). The coordination view needs staff.manage and a connection.
import type { Session } from "../../contract";
import type { CampLink, CampShareKey, Coordination } from "./types";

export interface CampLinkApi {
  // GET /households/{id}/campconnect
  campLink(session: Session, householdId: string): Promise<CampLink>;
  // POST /households/{id}/campconnect { campId, shares } (409 already_connected)
  connectCamp(session: Session, householdId: string, campId: string, shares: CampShareKey[], key: string): Promise<CampLink>;
  // PUT /households/{id}/campconnect/shares { shares } (If-Match)
  setCampShares(session: Session, householdId: string, shares: CampShareKey[], version: number): Promise<CampLink>;
  // DELETE /households/{id}/campconnect (If-Match): the camp stops receiving anything at once
  disconnectCamp(session: Session, householdId: string, version: number): Promise<CampLink>;
  // GET /households/{id}/campconnect/coordination?from=YYYY-MM-DD (14 days)
  campCoordination(session: Session, householdId: string, from: string): Promise<Coordination>;
}
