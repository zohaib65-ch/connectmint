// Coordinator delegations (ADM-13…15, COO-01/02). A delegation grants *function* keys from its area's allowed set
// (docs/screens.md, Coordinator rule 1). Each function key unlocks the grant keys the existing screens check, so a
// Bus Duty coordinator's "Approve requests" opens BUS-15 through `bus.approve`.

export type DelegationAreaKey =
  | "social"
  | "children"
  | "youth_children"
  | "welcome"
  | "bus"
  | "facilities"
  | "community_events"
  | "volunteer"
  | "custom";

export type FunctionKey =
  | "members.manage"
  | "event.create"
  | "event.publish"
  | "calendar.manage"
  | "requests.approve"
  | "notices.send"
  | "shifts.configure"
  | "documents.manage"
  | "assistants.assign"
  | "reports.view"
  | "finance.request";

export const functionKeys: FunctionKey[] = [
  "members.manage",
  "event.create",
  "event.publish",
  "calendar.manage",
  "requests.approve",
  "notices.send",
  "shifts.configure",
  "documents.manage",
  "assistants.assign",
  "reports.view",
  "finance.request",
];

export const functionLabels: Record<FunctionKey, { label: string; description: string }> = {
  "members.manage": { label: "Manage members", description: "Invite people and handle join requests for the area." },
  "event.create": { label: "Create events", description: "Draft events for the area or its committee." },
  "event.publish": { label: "Publish events", description: "Publish events without waiting for approval." },
  "calendar.manage": { label: "Manage calendar", description: "Keep the area's calendar up to date." },
  "requests.approve": { label: "Approve requests", description: "Decide the area's approval queue." },
  "notices.send": { label: "Send notices", description: "Send notices to the area's audience." },
  "shifts.configure": { label: "Configure shifts", description: "Set up rosters, shifts and volunteer programmes." },
  "documents.manage": { label: "Manage documents", description: "Add and update the area's documents." },
  "assistants.assign": { label: "Assign assistants", description: "Appoint assistants with keys you hold yourself." },
  "reports.view": { label: "View reports", description: "See the area's reports and figures." },
  "finance.request": { label: "Spending", description: "Raise spending requests up to the delegation's limit." },
};

export type DelegationAreaDef = {
  key: DelegationAreaKey;
  label: string;
  description: string;
  keys: FunctionKey[];
  /** Linked committee required (Social, Children's, Youth and Children's, Welcome Wagon). */
  requiresCommittee: boolean;
  /** Module the area's tools live in; a plan-locked module renders an inline PlanGate on COO-02. */
  module?: "bus" | "facilities" | "finance";
};

export const delegationAreas: DelegationAreaDef[] = [
  {
    key: "social",
    label: "Social",
    description: "Community events, the social calendar and the Social committee.",
    keys: ["members.manage", "event.create", "event.publish", "calendar.manage", "requests.approve", "notices.send", "documents.manage", "assistants.assign", "reports.view", "finance.request"],
    requiresCommittee: true,
  },
  {
    key: "children",
    label: "Children's",
    description: "Children's activities and the Children's committee. No household or child records.",
    keys: ["members.manage", "event.create", "calendar.manage", "notices.send", "documents.manage", "reports.view"],
    requiresCommittee: true,
  },
  {
    key: "youth_children",
    label: "Youth and Children's",
    description: "The Youth subcommittee and its activities, under Children's.",
    keys: ["members.manage", "event.create", "calendar.manage", "notices.send", "documents.manage"],
    requiresCommittee: true,
  },
  {
    key: "welcome",
    label: "Welcome Wagon",
    description: "Welcoming new households and the Welcome committee.",
    keys: ["members.manage", "event.create", "notices.send", "documents.manage", "reports.view"],
    requiresCommittee: true,
  },
  {
    key: "bus",
    label: "Bus Duty",
    description: "The school bus programme: roster, approvals, shifts and notices.",
    keys: ["requests.approve", "notices.send", "shifts.configure", "assistants.assign", "reports.view", "finance.request"],
    requiresCommittee: false,
    module: "bus",
  },
  {
    key: "facilities",
    label: "Facilities",
    description: "Facility bookings and the facilities calendar.",
    keys: ["calendar.manage", "requests.approve", "notices.send", "documents.manage", "reports.view"],
    requiresCommittee: false,
    module: "facilities",
  },
  {
    key: "community_events",
    label: "Community events",
    description: "Camp-wide events that aren't tied to one committee.",
    keys: ["event.create", "event.publish", "calendar.manage", "notices.send", "reports.view", "finance.request"],
    requiresCommittee: false,
  },
  {
    key: "volunteer",
    label: "Volunteer programs",
    description: "Volunteer shifts and programmes across the camp.",
    keys: ["shifts.configure", "notices.send", "reports.view"],
    requiresCommittee: false,
  },
  {
    key: "custom",
    label: "Custom",
    description: "Name your own area and pick from the general tools.",
    keys: ["members.manage", "event.create", "calendar.manage", "notices.send", "documents.manage", "reports.view"],
    requiresCommittee: false,
  },
];

export const areaByKey = (key: string) => delegationAreas.find((a) => a.key === key);

/** Grant keys a set of function keys unlocks in an area (what deriveAccess adds for an active delegation). */
export function grantKeysFor(area: DelegationAreaKey, keys: readonly FunctionKey[]): string[] {
  const out = new Set<string>(["coordinator.access"]);
  for (const k of keys) {
    if (area === "bus") {
      out.add("bus.coordinate");
      if (k === "requests.approve") out.add("bus.approve");
      else if (k === "shifts.configure") ["bus.shift.assign", "bus.term.manage"].forEach((x) => out.add(x));
      else out.add(k);
    } else if (area === "facilities" && k === "requests.approve") out.add("facility.manage");
    else if ((area === "children" || area === "youth_children") && k === "members.manage") out.add("committee.manage");
    else out.add(k);
  }
  return [...out];
}
