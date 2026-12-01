// Calendar domain contract: the unified calendar (CAL-01) and the Explore tool list (EXP-01).
import type { Session } from "../../contract";
import type { CalendarFeed, CalendarQuery, ExploreFeed } from "./types";

export interface CalendarApi {
  // GET /camps/{campId}/calendar?from&to&kinds&committeeId&mine (max 42 days; 422 range_too_large)
  calendar(session: Session, campId: string, query: CalendarQuery): Promise<CalendarFeed>;
  // GET /camps/{campId}/explore
  explore(session: Session, campId: string): Promise<ExploreFeed>;
}
