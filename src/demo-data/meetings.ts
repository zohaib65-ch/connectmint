// Seed for the meetings domain (COM-08 to COM-12). Dates are day offsets from today in the camp's time zone and
// times are camp-local "HH:mm", so the demo always looks current. Committee ids follow the ids agreed with the
// Committees module (cmt_*).

/** Regular meeting schedules shown on COM-08, matching the Committees seed's meetingSchedule. */
export type SeedSchedule = {
  summary: string;
  startTime: string;
  endTime: string;
  place: string;
  title: string;
  /** Next-date rule: a weekday (0 Sunday), optionally only in the first 7 days of a month, or a day of the month. */
  weekday?: number;
  firstWeekOnly?: boolean;
  dayOfMonth?: number;
};

export const schedules: Record<string, SeedSchedule> = {
  cmt_social: {
    summary: "Usually every 2nd Tuesday at 19:30, Community hall",
    weekday: 2,
    startTime: "19:30",
    endTime: "21:00",
    place: "Community hall",
    title: "Monthly meeting",
  },
  cmt_children: {
    summary: "Usually the first Thursday of the month at 18:00, Library room",
    weekday: 4,
    firstWeekOnly: true,
    startTime: "18:00",
    endTime: "18:45",
    place: "Library room",
    title: "Children's committee meeting",
  },
  cmt_environment: {
    summary: "Usually the 5th of each month at 19:00, Garden shed",
    dayOfMonth: 5,
    startTime: "19:00",
    endTime: "20:00",
    place: "Garden shed",
    title: "Environment committee meeting",
  },
};

export type SeedMeeting = {
  id: string;
  committeeId: string;
  title: string;
  day: number;
  start: string;
  end: string;
  place?: string;
  onlineUrl?: string;
  cancelled?: { reason: string; day: number };
  agenda: { id: string; title: string; presenterId?: string; minutes?: number; notes?: string }[];
  /** personId → status; members not listed are unrecorded. */
  attendance: Record<string, "present" | "apologies" | "absent">;
  minutes?: {
    status: "draft" | "approved";
    body: string;
    approvedById?: string;
    approvedDay?: number;
    addenda?: { id: string; body: string; authorId: string; day: number }[];
  };
  /** Mock only: the next minutes save by anyone else finds the minutes approved by this person (409 minutes_approved). */
  concurrentApprovalBy?: string;
  actionItems: { id: string; title: string; assigneeId: string; dueDay?: number; done: boolean }[];
};

export const meetings: SeedMeeting[] = [
  {
    id: "mtg_soc_sep",
    committeeId: "cmt_social",
    title: "Monthly meeting",
    day: -70,
    start: "19:30",
    end: "21:00",
    place: "Community hall",
    agenda: [
      {
        id: "ag_1",
        title: "Summer recap",
        presenterId: "u_daniel",
        minutes: 15,
      },
      {
        id: "ag_2",
        title: "Autumn calendar",
        presenterId: "u_priya",
        minutes: 20,
      },
    ],
    attendance: {
      u_daniel: "present",
      u_grace: "present",
      u_fatima: "apologies",
      u_noor: "present",
      u_priya: "present",
      u_karim: "present",
      u_olu: "present",
    },
    minutes: {
      status: "approved",
      body: "Present: Daniel, Priya, Grace, Karim. Apologies: Fatima.\n\n1. Summer recap. The pool party had about 120 guests. Feedback was positive; shade was the main request.\n\n2. Autumn calendar. Agreed dates for the lantern walk and the movie nights. Priya will share the draft calendar.",
      approvedById: "u_daniel",
      approvedDay: -66,
      addenda: [
        {
          id: "add_1",
          body: "Correction: the pool party had about 140 guests, not 120.",
          authorId: "u_daniel",
          day: -60,
        },
      ],
    },
    actionItems: [
      {
        id: "ai_1",
        title: "Share the draft autumn calendar",
        assigneeId: "u_priya",
        dueDay: -63,
        done: true,
      },
      {
        id: "ai_2",
        title: "Price shade sails for the pool area",
        assigneeId: "u_karim",
        dueDay: -50,
        done: true,
      },
    ],
  },
  {
    id: "mtg_soc_oct",
    committeeId: "cmt_social",
    title: "Monthly meeting",
    day: -42,
    start: "19:30",
    end: "21:00",
    place: "Community hall",
    agenda: [
      {
        id: "ag_3",
        title: "Movie night budget",
        presenterId: "u_daniel",
        minutes: 15,
      },
      {
        id: "ag_4",
        title: "Volunteer rota",
        presenterId: "u_grace",
        minutes: 10,
      },
    ],
    attendance: {
      u_daniel: "present",
      u_grace: "present",
      u_fatima: "present",
      u_noor: "present",
      u_priya: "present",
      u_karim: "absent",
      u_olu: "present",
    },
    minutes: {
      status: "approved",
      body: "Present: Daniel, Priya, Grace, Fatima. Absent: Karim.\n\n1. Movie night budget approved at AED 1,200.\n\n2. Volunteer rota: Grace will post the opportunities on the committee page.",
      approvedById: "u_daniel",
      approvedDay: -39,
    },
    actionItems: [
      {
        id: "ai_3",
        title: "Book the projector for movie nights",
        assigneeId: "u_fatima",
        dueDay: 9,
        done: false,
      },
    ],
  },
  {
    id: "mtg_soc_nov_extra",
    committeeId: "cmt_social",
    title: "Quick check-in",
    day: -21,
    start: "18:00",
    end: "18:30",
    onlineUrl: "https://meet.example.com/social-checkin",
    agenda: [
      {
        id: "ag_5",
        title: "Lantern walk route",
        minutes: 15,
      },
    ],
    attendance: {
      u_daniel: "present",
      u_priya: "present",
      u_grace: "present",
    },
    actionItems: [],
  },
  {
    id: "mtg_soc_nov",
    committeeId: "cmt_social",
    title: "Monthly meeting",
    day: -14,
    start: "19:30",
    end: "21:00",
    place: "Community hall",
    agenda: [
      {
        id: "ag_6",
        title: "Spring fair stalls",
        presenterId: "u_priya",
        minutes: 20,
        notes: "Bring the list from last year.",
      },
      {
        id: "ag_7",
        title: "Lantern walk",
        presenterId: "u_grace",
        minutes: 15,
      },
      {
        id: "ag_8",
        title: "Any other business",
        minutes: 10,
      },
    ],
    attendance: {
      u_daniel: "present",
      u_grace: "present",
      u_fatima: "present",
      u_noor: "present",
      u_priya: "present",
      u_karim: "apologies",
      u_olu: "present",
    },
    minutes: {
      status: "draft",
      body: "Present: Daniel, Priya, Grace, Fatima. Apologies: Karim.\n\n1. Spring fair stalls. Twelve stalls confirmed. Priya will contact food vendors.\n\n2. Lantern walk. Route agreed along the park path. Grace will ask security about lighting.",
    },
    actionItems: [
      {
        id: "ai_4",
        title: "Contact food vendors for the spring fair",
        assigneeId: "u_priya",
        dueDay: 3,
        done: false,
      },
      {
        id: "ai_5",
        title: "Ask security about lighting on the park path",
        assigneeId: "u_grace",
        dueDay: -2,
        done: false,
      },
      {
        id: "ai_6",
        title: "Send the stall map to residents",
        assigneeId: "u_daniel",
        dueDay: 5,
        done: false,
      },
    ],
  },
  {
    id: "mtg_soc_planning",
    committeeId: "cmt_social",
    title: "Spring fair planning",
    day: -7,
    start: "20:00",
    end: "21:00",
    place: "Community hall",
    agenda: [
      {
        id: "ag_9",
        title: "Stall layout",
        presenterId: "u_daniel",
        minutes: 30,
      },
    ],
    attendance: {
      u_daniel: "present",
      u_priya: "present",
      u_fatima: "present",
    },
    minutes: {
      status: "draft",
      body: "Present: Daniel, Priya, Fatima.\n\n1. Stall layout. Food at the north end, crafts near the playground.",
    },
    concurrentApprovalBy: "u_daniel",
    actionItems: [],
  },
  {
    id: "mtg_soc_today",
    committeeId: "cmt_social",
    title: "Lantern walk briefing",
    day: 0,
    start: "19:30",
    end: "20:30",
    place: "Community hall",
    agenda: [
      {
        id: "ag_10",
        title: "Route and marshals",
        presenterId: "u_grace",
        minutes: 20,
      },
      {
        id: "ag_11",
        title: "Safety briefing",
        presenterId: "u_daniel",
        minutes: 15,
      },
    ],
    attendance: {},
    actionItems: [],
  },
  {
    id: "mtg_soc_dec",
    committeeId: "cmt_social",
    title: "Monthly meeting",
    day: 6,
    start: "19:30",
    end: "21:00",
    place: "Community hall",
    agenda: [
      {
        id: "ag_12",
        title: "Spring fair final checks",
        presenterId: "u_priya",
        minutes: 20,
      },
      {
        id: "ag_13",
        title: "New year party ideas",
        minutes: 15,
      },
      {
        id: "ag_14",
        title: "Budget update",
        presenterId: "u_daniel",
        minutes: 10,
      },
    ],
    attendance: {},
    actionItems: [],
  },
  {
    id: "mtg_soc_cancelled",
    committeeId: "cmt_social",
    title: "Volunteer thank-you evening",
    day: 13,
    start: "18:30",
    end: "20:00",
    place: "Pool terrace",
    cancelled: {
      reason: "Venue unavailable.",
      day: -2,
    },
    agenda: [],
    attendance: {},
    actionItems: [],
  },
  {
    id: "mtg_soc_jan",
    committeeId: "cmt_social",
    title: "Monthly meeting",
    day: 34,
    start: "19:30",
    end: "21:00",
    place: "Community hall",
    agenda: [],
    attendance: {},
    actionItems: [],
  },
  {
    id: "mtg_chi_nov",
    committeeId: "cmt_children",
    title: "Children's committee meeting",
    day: -30,
    start: "10:00",
    end: "11:00",
    place: "Library room",
    agenda: [
      {
        id: "ag_20",
        title: "Holiday club",
        presenterId: "u_marta",
        minutes: 20,
      },
    ],
    attendance: {
      u_marta: "present",
      u_grace: "present",
      u_lucas: "present",
      u_karim: "apologies",
    },
    minutes: {
      status: "approved",
      body: "Present: Marta, Grace, Lucas. Apologies: Karim.\n\n1. Holiday club runs for two weeks in December. Grace will draft the activity plan.",
      approvedById: "u_marta",
      approvedDay: -28,
    },
    actionItems: [
      {
        id: "ai_20",
        title: "Draft the holiday club activity plan",
        assigneeId: "u_grace",
        dueDay: 2,
        done: false,
      },
    ],
  },
  {
    id: "mtg_chi_dec",
    committeeId: "cmt_children",
    title: "Children's committee meeting",
    day: -3,
    start: "10:00",
    end: "11:00",
    place: "Library room",
    agenda: [
      {
        id: "ag_21",
        title: "Story hour volunteers",
        presenterId: "u_lucas",
        minutes: 15,
      },
    ],
    attendance: {
      u_marta: "present",
      u_grace: "present",
      u_lucas: "present",
      u_karim: "present",
    },
    minutes: {
      status: "draft",
      body: "Present: everyone.\n\n1. Story hour needs two more readers each week.",
    },
    actionItems: [
      {
        id: "ai_21",
        title: "Post the story hour opportunity",
        assigneeId: "u_lucas",
        dueDay: 1,
        done: false,
      },
    ],
  },
  {
    id: "mtg_chi_jan",
    committeeId: "cmt_children",
    title: "Children's committee meeting",
    day: 10,
    start: "10:00",
    end: "11:00",
    place: "Library room",
    agenda: [
      {
        id: "ag_22",
        title: "Holiday club review",
        minutes: 20,
      },
    ],
    attendance: {},
    actionItems: [],
  },
  {
    id: "mtg_env_kickoff",
    committeeId: "cmt_environment",
    title: "Recycling kick-off",
    day: 5,
    start: "18:00",
    end: "19:00",
    onlineUrl: "https://meet.example.com/env-kickoff",
    agenda: [
      {
        id: "ag_30",
        title: "Bin locations",
        presenterId: "u_fatima",
        minutes: 20,
      },
    ],
    attendance: {},
    actionItems: [],
  },
  {
    id: "mtg_birch_nov",
    committeeId: "cmt_birch_garden",
    title: "Garden club catch-up",
    day: -20,
    start: "09:00",
    end: "10:00",
    place: "Allotments shed",
    agenda: [
      {
        id: "ag_40",
        title: "Winter planting",
        presenterId: "u_eleanor",
        minutes: 20,
      },
    ],
    attendance: {
      u_eleanor: "present",
      u_tom: "present",
    },
    minutes: {
      status: "approved",
      body: "Present: Eleanor, Tom.\n\n1. Garlic and broad beans go in this month.",
      approvedById: "u_eleanor",
      approvedDay: -19,
    },
    actionItems: [
      {
        id: "ai_40",
        title: "Order garlic bulbs",
        assigneeId: "u_tom",
        dueDay: -10,
        done: true,
      },
    ],
  },
  {
    id: "mtg_birch_dec",
    committeeId: "cmt_birch_garden",
    title: "Garden club catch-up",
    day: 8,
    start: "09:00",
    end: "10:00",
    place: "Allotments shed",
    agenda: [],
    attendance: {},
    actionItems: [],
  },
];

export type SeedOpportunity = {
  id: string;
  committeeId: string;
  title: string;
  description?: string;
  day: number;
  start: string;
  end: string;
  place: string;
  needed: number;
  signUpIds: string[];
  cancelled?: string;
  attendance?: { personId: string; attended: boolean; hoursQuarter: number }[];
  /** Mock only: someone else takes the last place just before the next sign-up (409 capacity_reached). */
  fillOnNextSignUp?: string;
};

export const opportunities: SeedOpportunity[] = [
  {
    id: "opp_gate",
    committeeId: "cmt_social",
    title: "Gate welcome",
    description: "Greet guests and hand out maps.",
    day: 4,
    start: "16:00",
    end: "18:00",
    place: "Main gate",
    needed: 4,
    signUpIds: ["u_priya", "u_karim"],
  },
  {
    id: "opp_setup",
    committeeId: "cmt_social",
    title: "Setup crew",
    description: "Put up stalls and tables.",
    day: 4,
    start: "13:00",
    end: "16:00",
    place: "Central park",
    needed: 3,
    signUpIds: ["u_grace", "u_karim", "u_fatima"],
  },
  {
    id: "opp_stall",
    committeeId: "cmt_social",
    title: "Craft stall helper",
    day: 4,
    start: "16:30",
    end: "18:30",
    place: "Central park",
    needed: 5,
    signUpIds: [],
  },
  {
    id: "opp_lanterns",
    committeeId: "cmt_social",
    title: "Lantern making",
    description: "Help children make paper lanterns.",
    day: 9,
    start: "17:00",
    end: "19:00",
    place: "Community hall",
    needed: 2,
    signUpIds: ["u_grace"],
    fillOnNextSignUp: "u_fatima",
  },
  {
    id: "opp_party",
    committeeId: "cmt_social",
    title: "New year party bar",
    day: 12,
    start: "20:00",
    end: "23:00",
    place: "Pool terrace",
    needed: 4,
    signUpIds: ["u_karim"],
    cancelled: "The party moved to a catered venue.",
  },
  {
    id: "opp_beach",
    committeeId: "cmt_social",
    title: "Beach clean-up",
    day: -10,
    start: "07:00",
    end: "09:00",
    place: "North beach",
    needed: 6,
    signUpIds: ["u_priya", "u_grace", "u_karim"],
  },
  {
    id: "opp_lights",
    committeeId: "cmt_social",
    title: "Festival lights",
    day: -40,
    start: "17:00",
    end: "20:00",
    place: "Central park",
    needed: 4,
    signUpIds: ["u_priya", "u_grace", "u_fatima"],
    attendance: [
      { personId: "u_priya", attended: true, hoursQuarter: 12 },
      { personId: "u_grace", attended: true, hoursQuarter: 10 },
      { personId: "u_fatima", attended: false, hoursQuarter: 0 },
    ],
  },
  {
    id: "opp_story",
    committeeId: "cmt_children",
    title: "Story hour reader",
    day: 3,
    start: "16:00",
    end: "17:00",
    place: "Library room",
    needed: 2,
    signUpIds: ["u_karim"],
  },
  {
    id: "opp_crafts",
    committeeId: "cmt_children",
    title: "Holiday crafts helper",
    day: -15,
    start: "10:00",
    end: "12:00",
    place: "Community hall",
    needed: 3,
    signUpIds: ["u_grace", "u_lucas"],
    attendance: [
      { personId: "u_grace", attended: true, hoursQuarter: 8 },
      { personId: "u_lucas", attended: true, hoursQuarter: 8 },
    ],
  },
  {
    id: "opp_birch_dig",
    committeeId: "cmt_birch_garden",
    title: "Winter dig",
    day: 6,
    start: "10:00",
    end: "12:00",
    place: "Allotments",
    needed: 4,
    signUpIds: ["u_tom"],
  },
];

/** Upcoming events per committee with their volunteer roles (owned by events; mirrored here for mock mode). */
export const eventRoles: {
  committeeId: string;
  eventId: string;
  title: string;
  day: number;
  start: string;
  roles: { id: string; name: string; places: number; filled: number }[];
}[] = [
  {
    committeeId: "cmt_social",
    eventId: "evt_spring_fair",
    title: "Spring fair",
    day: 4,
    start: "16:00",
    roles: [
      { id: "vr_face", name: "Face painting", places: 3, filled: 1 },
      { id: "vr_tickets", name: "Ticket desk", places: 2, filled: 2 },
    ],
  },
  { committeeId: "cmt_social", eventId: "evt_movie_night", title: "Movie night", day: 20, start: "19:00", roles: [] },
];

/** Report figures that come from other modules (membership changes, projects, events, budget), per fiscal year. */
export const reportFacts: Record<
  string,
  Record<
    string,
    {
      members: { joined: number; left: number; removed: number };
      projects: { priority: "high" | "medium" | "low"; completed: number; open: number; overdue: number }[];
      events: { id: string; title: string; day: number; attendees: number; status: "completed" | "cancelled" }[];
      budget?: { allocated: number; committed: number; actual: number };
    }
  >
> = {
  cmt_social: {
    "2026": {
      members: { joined: 2, left: 1, removed: 0 },
      projects: [
        { priority: "high", completed: 3, open: 1, overdue: 1 },
        { priority: "medium", completed: 4, open: 2, overdue: 0 },
        { priority: "low", completed: 1, open: 1, overdue: 0 },
      ],
      events: [
        { id: "evt_pool_party", title: "Pool party", day: -150, attendees: 140, status: "completed" },
        { id: "evt_movie_oct", title: "Movie night", day: -45, attendees: 62, status: "completed" },
        { id: "evt_quiz", title: "Quiz night", day: -25, attendees: 0, status: "cancelled" },
      ],
      budget: { allocated: 2500000, committed: 620000, actual: 415050 },
    },
  },
  cmt_children: {
    "2026": {
      members: { joined: 1, left: 0, removed: 0 },
      projects: [
        { priority: "high", completed: 1, open: 1, overdue: 0 },
        { priority: "medium", completed: 2, open: 0, overdue: 0 },
        { priority: "low", completed: 0, open: 1, overdue: 1 },
      ],
      events: [{ id: "evt_sports_day", title: "Children's sports day", day: -60, attendees: 85, status: "completed" }],
      budget: { allocated: 1200000, committed: 180000, actual: 96000 },
    },
  },
  cmt_dune_social: {
    "2026": {
      members: { joined: 2, left: 0, removed: 0 },
      projects: [{ priority: "medium", completed: 1, open: 1, overdue: 0 }],
      events: [{ id: "evt_dune_coffee", title: "Coffee morning", day: -30, attendees: 18, status: "completed" }],
    },
  },
  cmt_elm_social: {
    "2026": {
      members: { joined: 3, left: 1, removed: 0 },
      projects: [
        { priority: "high", completed: 2, open: 1, overdue: 0 },
        { priority: "medium", completed: 3, open: 1, overdue: 1 },
      ],
      events: [
        { id: "evt_elm_family", title: "Family day", day: -80, attendees: 96, status: "completed" },
        { id: "evt_elm_quiz", title: "Quiz night", day: -20, attendees: 44, status: "completed" },
      ],
      budget: { allocated: 1500000, committed: 300000, actual: 640000 },
    },
    "2025": {
      members: { joined: 4, left: 0, removed: 0 },
      projects: [{ priority: "high", completed: 3, open: 0, overdue: 0 }],
      events: [{ id: "evt_elm_bbq", title: "Summer barbecue", day: -400, attendees: 120, status: "completed" }],
      budget: { allocated: 1200000, committed: 0, actual: 1080000 },
    },
  },
  cmt_birch_garden: {
    "2026": {
      members: { joined: 1, left: 0, removed: 0 },
      projects: [{ priority: "medium", completed: 1, open: 1, overdue: 0 }],
      events: [{ id: "evt_harvest", title: "Harvest swap", day: -70, attendees: 24, status: "completed" }],
      budget: { allocated: 80000, committed: 12000, actual: 30500 },
    },
  },
};

export type SeedFolder = { id: string; committeeId: string; name: string; parentId: string | null; day: number };
export type SeedDocument = {
  id: string;
  folderId: string;
  name: string;
  contentType: string;
  size: number;
  versions: number;
  day: number;
  updatedById: string;
};

export const folders: SeedFolder[] = [
  { id: "fld_cmt_social", committeeId: "cmt_social", name: "Social committee documents", parentId: null, day: -5 },
  { id: "fld_soc_events", committeeId: "cmt_social", name: "Event plans", parentId: "fld_cmt_social", day: -5 },
  { id: "fld_soc_budget", committeeId: "cmt_social", name: "Budgets", parentId: "fld_cmt_social", day: -30 },
  { id: "fld_soc_fair", committeeId: "cmt_social", name: "Spring fair", parentId: "fld_soc_events", day: -5 },
  { id: "fld_cmt_children", committeeId: "cmt_children", name: "Children's committee documents", parentId: null, day: -12 },
  { id: "fld_youth_root", committeeId: "cmt_youth", name: "Youth subcommittee documents", parentId: null, day: -90 },
  { id: "fld_cmt_environment", committeeId: "cmt_environment", name: "Environment committee documents", parentId: null, day: -20 },
  { id: "fld_birch_root", committeeId: "cmt_birch_garden", name: "Garden committee documents", parentId: null, day: -15 },
  { id: "fld_dune_root", committeeId: "cmt_dune_social", name: "Social committee documents", parentId: null, day: -60 },
  { id: "fld_elm_root", committeeId: "cmt_elm_social", name: "Social committee documents", parentId: null, day: -40 },
];

const pdf = "application/pdf";
const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const documents: SeedDocument[] = [
  {
    id: "doc_terms",
    folderId: "fld_cmt_social",
    name: "Terms of reference.pdf",
    contentType: pdf,
    size: 184_320,
    versions: 3,
    day: -120,
    updatedById: "u_daniel",
  },
  {
    id: "doc_contacts",
    folderId: "fld_cmt_social",
    name: "Supplier list.xlsx",
    contentType: xlsx,
    size: 22_528,
    versions: 5,
    day: -9,
    updatedById: "u_priya",
  },
  {
    id: "doc_fair_plan",
    folderId: "fld_soc_fair",
    name: "Spring fair run sheet.docx",
    contentType: docx,
    size: 48_640,
    versions: 4,
    day: -5,
    updatedById: "u_priya",
  },
  {
    id: "doc_fair_map",
    folderId: "fld_soc_fair",
    name: "Stall map.pdf",
    contentType: pdf,
    size: 612_352,
    versions: 2,
    day: -6,
    updatedById: "u_daniel",
  },
  {
    id: "doc_movie",
    folderId: "fld_soc_events",
    name: "Movie night checklist.docx",
    contentType: docx,
    size: 18_432,
    versions: 1,
    day: -44,
    updatedById: "u_grace",
  },
  {
    id: "doc_budget",
    folderId: "fld_soc_budget",
    name: "2026 budget.xlsx",
    contentType: xlsx,
    size: 30_720,
    versions: 6,
    day: -30,
    updatedById: "u_daniel",
  },
  {
    id: "doc_holiday",
    folderId: "fld_cmt_children",
    name: "Holiday club plan.docx",
    contentType: docx,
    size: 40_960,
    versions: 2,
    day: -12,
    updatedById: "u_marta",
  },
  {
    id: "doc_birch",
    folderId: "fld_birch_root",
    name: "Planting calendar.pdf",
    contentType: pdf,
    size: 96_256,
    versions: 1,
    day: -15,
    updatedById: "u_eleanor",
  },
];
