import type { Session } from "../../contract";
import type { ChildrenVisibility, PrivacySettings } from "./types";

export interface PrivacyApi {
  // GET/PUT /camps/{campId}/me/privacy (If-Match; 412 when stale; 403 for roles without a household)
  privacySettings(session: Session, campId: string): Promise<PrivacySettings>;
  updatePrivacySettings(session: Session, campId: string, input: Omit<PrivacySettings, "etag">, ifMatch: string): Promise<PrivacySettings>;
  // GET/PUT /camps/{campId}/me/children-visibility (guardians only; children never cached)
  childrenVisibility(session: Session, campId: string): Promise<ChildrenVisibility>;
  updateChildrenVisibility(
    session: Session,
    campId: string,
    input: { childId: string; showName: boolean; showAge: boolean }[],
    ifMatch: string,
  ): Promise<ChildrenVisibility>;
}
