import type { Session } from "../../contract";
import type { Interest } from "./types";

export interface InterestsApi {
  // GET /camps/{campId}/interests
  interestCatalog(session: Session, campId: string): Promise<Interest[]>;
  // GET/PUT /camps/{campId}/me/interests (422 unknown_interest when the camp removed one; 422 too_many over 30)
  myInterests(session: Session, campId: string): Promise<string[]>;
  updateMyInterests(session: Session, campId: string, ids: string[]): Promise<string[]>;
}
