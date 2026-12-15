// Authorized CampConnect integration (M3 Batch 4; docs/api-contract.md § CampConnect integration). A camp resident who
// also runs a standalone household connects it to their camp account and approves exactly which calendar information
// the camp may show. Only approved items leave the household; conversations, payroll, staff documents and grocery or
// spending records are never shareable.

/** What the resident can approve. Names and leave need working times first. */
export type CampShareKey = "staff_schedule_times" | "staff_names" | "staff_leave";
export type LinkCamp = { campId: string; name: string; slug: string; houseNumber: string };

export type CampConnection = { camp: LinkCamp; connectedBy: string; connectedOn: string; shares: CampShareKey[]; version: number };

/** One item exactly as the camp receives it (no ids, no household detail beyond what was approved). */
export type SharedCalendarItem = { date: string; start?: string; end?: string; title: string; kind: "staff_shift" | "staff_leave" };

export type CampLink = {
  connection: CampConnection | null;
  /** Camps where the viewer is an active resident (they can connect only to their own camp account). */
  eligibleCamps: LinkCamp[];
  /** Owner who is also a resident of the camp: may connect, change sharing and disconnect. */
  canManage: boolean;
  /** The next 14 days exactly as the camp sees them; empty when nothing is approved. */
  preview: SharedCalendarItem[];
  history: { id: string; at: string; actor: string; action: string }[];
};

export type CommunityEvent = { id: string; title: string; kind: "event" | "meeting" | "school"; start?: string; end?: string; allDay: boolean; venue?: string };
export type CoordinationDay = {
  date: string;
  shifts: { staffId: string; staffName: string; start: string; end: string; onLeave: boolean; clashes: string[] }[];
  events: CommunityEvent[];
};
/** The resident's own planning view: their staff schedules (household-private) beside the camp's community events. */
export type Coordination = { camp: LinkCamp; from: string; to: string; days: CoordinationDay[]; clashCount: number };
