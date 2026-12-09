// Committees seed. Dates are day offsets from today so the demo always looks current.
// Committee ids (cmt_*) are shared by every domain: core seed, calendar, directory, meetings and events.
import type {
  CommitteeRole,
  CommitteeStatus,
  CommitteeType,
  CommitteeVisibility,
  MeetingSchedule,
  Priority,
  ProjectStatus,
} from "@/lib/api/domains/committees/types";

export type SeedCommittee = {
  id: string;
  campId: string;
  name: string;
  type: CommitteeType;
  description: string;
  icon: { kind: "icon"; key: string } | { kind: "logo"; url: string };
  visibility: CommitteeVisibility;
  status: CommitteeStatus;
  parentId?: string;
  goals: string[];
  meetingSchedule?: MeetingSchedule;
  /** Fiscal-year budget in minor units, or absent. */
  budget?: { allocated: number; committed: number; actual: number };
  conversationId?: string;
  documentsFolderId?: string;
  createdDayOffset: number;
};

export type SeedMember = { id: string; committeeId: string; personId: string; role: CommitteeRole; joinedDayOffset: number };
export type SeedInvitation = { id: string; committeeId: string; personId: string; invitedBy: string; dayOffset: number };
export type SeedRequest = { id: string; committeeId: string; personId: string; message?: string; dayOffset: number };
export type SeedAudit = {
  committeeId: string;
  actorId: string;
  action: string;
  before?: string;
  after?: string;
  reason?: string;
  dayOffset: number;
};

export type SeedProject = {
  id: string;
  committeeId: string;
  title: string;
  description?: string;
  status: ProjectStatus;
  priority: Priority;
  ownerIds: string[];
  deadlineOffset?: number;
  dependsOnIds: string[];
  createdBy: string;
  createdDayOffset: number;
  archivedFrom?: ProjectStatus;
};

export type SeedTask = {
  id: string;
  projectId: string;
  title: string;
  assigneeId?: string;
  dueOffset?: number;
  done: boolean;
  createdBy: string;
};

export const seedCommittees: SeedCommittee[] = [
  {
    id: "cmt_social",
    campId: "camp_alder",
    name: "Social committee",
    type: "social",
    description: "Plans the spring fair, film nights and community dinners that bring Stephanie together.",
    icon: {
      kind: "icon",
      key: "party-popper",
    },
    visibility: "public",
    status: "active",
    goals: ["Run four camp-wide events this year", "Start a monthly film night", "Welcome every new household within a month"],
    meetingSchedule: {
      recurrence: "biweekly",
      weekday: 2,
      startTime: "19:30",
      durationMinutes: 60,
      place: "Community hall",
    },
    budget: {
      allocated: 2500000,
      committed: 620000,
      actual: 415050,
    },
    conversationId: "conv_cmt_social",
    documentsFolderId: "fld_cmt_social",
    createdDayOffset: -400,
  },
  {
    id: "cmt_children",
    campId: "camp_alder",
    name: "Children's committee",
    type: "childrens",
    description: "Activities, safety and events for the camp's children, from holiday clubs to the sports day.",
    icon: {
      kind: "icon",
      key: "baby",
    },
    visibility: "public",
    status: "active",
    goals: ["Run a holiday club each school break", "Refresh the playground safety checks"],
    meetingSchedule: {
      recurrence: "monthly_weekday",
      weekday: 4,
      startTime: "18:00",
      durationMinutes: 45,
      place: "Library room",
    },
    budget: {
      allocated: 1200000,
      committed: 180000,
      actual: 96000,
    },
    conversationId: "conv_cmt_children",
    documentsFolderId: "fld_cmt_children",
    createdDayOffset: -380,
  },
  {
    id: "cmt_youth",
    campId: "camp_alder",
    name: "Youth subcommittee",
    type: "youth",
    description: "Teen-friendly events and a voice for young residents, linked to the Children's committee.",
    icon: {
      kind: "icon",
      key: "sparkles",
    },
    visibility: "public",
    status: "active",
    parentId: "cmt_children",
    goals: ["Open a weekly games evening"],
    createdDayOffset: -200,
  },
  {
    id: "cmt_environment",
    campId: "camp_alder",
    name: "Environment committee",
    type: "other",
    description: "Recycling, water saving and the community garden. Members plan quietly before proposals go camp-wide.",
    icon: {
      kind: "icon",
      key: "leaf",
    },
    visibility: "private",
    status: "active",
    goals: ["Cut landfill waste by a fifth", "Plant shade trees along the north path"],
    meetingSchedule: {
      recurrence: "monthly_date",
      dayOfMonth: 5,
      startTime: "19:00",
      durationMinutes: 60,
      place: "Garden shed",
    },
    conversationId: "conv_cmt_environment",
    documentsFolderId: "fld_cmt_environment",
    createdDayOffset: -150,
  },
  {
    id: "cmt_welcome",
    campId: "camp_alder",
    name: "Welcome wagon",
    type: "welcome",
    description: "Greets new households with a starter pack and a friendly face in their first week.",
    icon: {
      kind: "icon",
      key: "hand-heart",
    },
    visibility: "private",
    status: "active",
    goals: [],
    createdDayOffset: -300,
  },
  {
    id: "cmt_sports",
    campId: "camp_alder",
    name: "Sports committee",
    type: "sports",
    description: "Football leagues, the swim gala and fitness classes. Taking a break over the hot months.",
    icon: {
      kind: "icon",
      key: "trophy",
    },
    visibility: "public",
    status: "paused",
    goals: ["Restart the five-a-side league in autumn"],
    createdDayOffset: -500,
  },
  {
    id: "cmt_cultural",
    campId: "camp_alder",
    name: "Cultural committee",
    type: "cultural",
    description: "Ran the cultural nights until 2025. Kept for its history.",
    icon: {
      kind: "icon",
      key: "palette",
    },
    visibility: "public",
    status: "archived",
    goals: [],
    createdDayOffset: -900,
  },
  {
    id: "cmt_facilities",
    campId: "camp_alder",
    name: "Facilities committee",
    type: "facilities",
    description: "Looks after shared spaces and suggests improvements to the camp office.",
    icon: {
      kind: "icon",
      key: "wrench",
    },
    visibility: "public",
    status: "active",
    goals: [],
    createdDayOffset: -2,
  },
  {
    id: "cmt_birch_garden",
    campId: "camp_birch",
    name: "Garden committee",
    type: "other",
    description: "Keeps the Birch Hollow allotments growing and runs the harvest supper.",
    icon: {
      kind: "icon",
      key: "sprout",
    },
    visibility: "public",
    status: "active",
    goals: ["Open six new allotment beds"],
    budget: {
      allocated: 80000,
      committed: 12000,
      actual: 9000,
    },
    createdDayOffset: -250,
  },
  {
    id: "cmt_dune_social",
    campId: "camp_dune",
    name: "Social committee",
    type: "social",
    description: "Runs the Dune Ridge coffee mornings and the winter market.",
    icon: {
      kind: "icon",
      key: "party-popper",
    },
    visibility: "public",
    status: "active",
    goals: ["Hold a coffee morning every month"],
    meetingSchedule: {
      recurrence: "biweekly",
      weekday: 0,
      startTime: "18:00",
      durationMinutes: 60,
      place: "Clubhouse",
    },
    documentsFolderId: "fld_dune_root",
    createdDayOffset: -120,
  },
  {
    id: "cmt_elm_social",
    campId: "camp_elm",
    name: "Social committee",
    type: "social",
    description: "Plans Elm Crossing's family days, quiz nights and the summer barbecue.",
    icon: {
      kind: "icon",
      key: "party-popper",
    },
    visibility: "public",
    status: "active",
    goals: ["Run six family days this year"],
    meetingSchedule: {
      recurrence: "biweekly",
      weekday: 3,
      startTime: "19:00",
      durationMinutes: 60,
      place: "Community room",
    },
    budget: {
      allocated: 1500000,
      committed: 300000,
      actual: 640000,
    },
    documentsFolderId: "fld_elm_root",
    createdDayOffset: -300,
  },
];

export const seedMembers: SeedMember[] = [
  {
    id: "mem_1",
    committeeId: "cmt_social",
    personId: "u_daniel",
    role: "chair",
    joinedDayOffset: -400,
  },
  {
    id: "mem_2",
    committeeId: "cmt_social",
    personId: "u_grace",
    role: "secretary",
    joinedDayOffset: -350,
  },
  {
    id: "mem_3",
    committeeId: "cmt_social",
    personId: "u_fatima",
    role: "treasurer",
    joinedDayOffset: -340,
  },
  {
    id: "mem_4",
    committeeId: "cmt_social",
    personId: "u_noor",
    role: "member",
    joinedDayOffset: -200,
  },
  {
    id: "mem_5",
    committeeId: "cmt_social",
    personId: "u_priya",
    role: "member",
    joinedDayOffset: -120,
  },
  {
    id: "mem_6",
    committeeId: "cmt_social",
    personId: "u_karim",
    role: "member",
    joinedDayOffset: -60,
  },
  {
    id: "mem_7",
    committeeId: "cmt_social",
    personId: "u_olu",
    role: "member",
    joinedDayOffset: -45,
  },
  {
    id: "mem_8",
    committeeId: "cmt_social",
    personId: "u_mei",
    role: "member",
    joinedDayOffset: -10,
  },
  {
    id: "mem_9",
    committeeId: "cmt_children",
    personId: "u_marta",
    role: "chair",
    joinedDayOffset: -380,
  },
  {
    id: "mem_10",
    committeeId: "cmt_children",
    personId: "u_grace",
    role: "co_chair",
    joinedDayOffset: -300,
  },
  {
    id: "mem_11",
    committeeId: "cmt_children",
    personId: "u_lucas",
    role: "treasurer",
    joinedDayOffset: -290,
  },
  {
    id: "mem_12",
    committeeId: "cmt_children",
    personId: "u_karim",
    role: "member",
    joinedDayOffset: -100,
  },
  {
    id: "mem_13",
    committeeId: "cmt_youth",
    personId: "u_grace",
    role: "chair",
    joinedDayOffset: -200,
  },
  {
    id: "mem_14",
    committeeId: "cmt_youth",
    personId: "u_karim",
    role: "member",
    joinedDayOffset: -150,
  },
  {
    id: "mem_15",
    committeeId: "cmt_environment",
    personId: "u_fatima",
    role: "chair",
    joinedDayOffset: -150,
  },
  {
    id: "mem_16",
    committeeId: "cmt_environment",
    personId: "u_noor",
    role: "member",
    joinedDayOffset: -140,
  },
  {
    id: "mem_17",
    committeeId: "cmt_environment",
    personId: "u_aiko",
    role: "member",
    joinedDayOffset: -90,
  },
  {
    id: "mem_18",
    committeeId: "cmt_environment",
    personId: "u_zara",
    role: "treasurer",
    joinedDayOffset: -80,
  },
  {
    id: "mem_19",
    committeeId: "cmt_welcome",
    personId: "u_karim",
    role: "chair",
    joinedDayOffset: -300,
  },
  {
    id: "mem_20",
    committeeId: "cmt_welcome",
    personId: "u_fatima",
    role: "member",
    joinedDayOffset: -280,
  },
  {
    id: "mem_21",
    committeeId: "cmt_sports",
    personId: "u_karim",
    role: "chair",
    joinedDayOffset: -500,
  },
  {
    id: "mem_22",
    committeeId: "cmt_sports",
    personId: "u_daniel",
    role: "member",
    joinedDayOffset: -400,
  },
  {
    id: "mem_23",
    committeeId: "cmt_cultural",
    personId: "u_noor",
    role: "chair",
    joinedDayOffset: -900,
  },
  {
    id: "mem_24",
    committeeId: "cmt_facilities",
    personId: "u_aiko",
    role: "chair",
    joinedDayOffset: -2,
  },
  {
    id: "mem_25",
    committeeId: "cmt_birch_garden",
    personId: "u_eleanor",
    role: "chair",
    joinedDayOffset: -250,
  },
  {
    id: "mem_26",
    committeeId: "cmt_birch_garden",
    personId: "u_tom",
    role: "member",
    joinedDayOffset: -240,
  },
  {
    id: "mem_27",
    committeeId: "cmt_dune_social",
    personId: "u_rania",
    role: "chair",
    joinedDayOffset: -120,
  },
  {
    id: "mem_28",
    committeeId: "cmt_dune_social",
    personId: "u_basil",
    role: "member",
    joinedDayOffset: -100,
  },
  {
    id: "mem_29",
    committeeId: "cmt_elm_social",
    personId: "u_chidi",
    role: "chair",
    joinedDayOffset: -300,
  },
  {
    id: "mem_30",
    committeeId: "cmt_elm_social",
    personId: "u_ingrid",
    role: "member",
    joinedDayOffset: -280,
  },
];

export const seedInvitations: SeedInvitation[] = [
  { id: "inv_welcome_noor", committeeId: "cmt_welcome", personId: "u_noor", invitedBy: "u_karim", dayOffset: -3 },
  { id: "inv_social_yusuf", committeeId: "cmt_social", personId: "u_yusuf", invitedBy: "u_daniel", dayOffset: -5 },
];

export const seedRequests: SeedRequest[] = [
  {
    id: "req_env_arjun",
    committeeId: "cmt_environment",
    personId: "u_arjun",
    message: "I'd love to help with the recycling drive. I used to run one at work.",
    dayOffset: -4,
  },
  { id: "req_env_yusuf", committeeId: "cmt_environment", personId: "u_yusuf", dayOffset: -2 },
  {
    id: "req_env_karim",
    committeeId: "cmt_environment",
    personId: "u_karim",
    message: "Happy to water the garden on weekends.",
    dayOffset: -1,
  },
];

export const seedAudit: SeedAudit[] = [
  { committeeId: "cmt_social", actorId: "u_daniel", action: "joined", after: "Chair", dayOffset: -400 },
  { committeeId: "cmt_social", actorId: "u_daniel", action: "role_changed", before: "Member", after: "Secretary", dayOffset: -300 },
  {
    committeeId: "cmt_social",
    actorId: "u_daniel",
    action: "removed",
    before: "Member",
    reason: "Moved away from the camp in March.",
    dayOffset: -90,
  },
  { committeeId: "cmt_social", actorId: "u_karim", action: "joined", after: "Member", dayOffset: -60 },
  { committeeId: "cmt_environment", actorId: "u_fatima", action: "approved", after: "Member", dayOffset: -90 },
];

export const seedProjects: SeedProject[] = [
  {
    id: "prj_hall",
    committeeId: "cmt_social",
    title: "Book the hall",
    description: "Reserve the community hall for the summer fair and confirm the layout with the camp office.",
    status: "in_progress",
    priority: "high",
    ownerIds: ["u_daniel"],
    deadlineOffset: 6,
    dependsOnIds: [],
    createdBy: "u_daniel",
    createdDayOffset: -30,
  },
  {
    id: "prj_fair",
    committeeId: "cmt_social",
    title: "Summer fair",
    description: "Stalls, games and food for the whole camp. Needs the hall booked first.",
    status: "blocked",
    priority: "high",
    ownerIds: ["u_daniel", "u_grace", "u_noor"],
    deadlineOffset: 30,
    dependsOnIds: ["prj_hall"],
    createdBy: "u_daniel",
    createdDayOffset: -28,
  },
  {
    id: "prj_film",
    committeeId: "cmt_social",
    title: "Film night season",
    description: "Pick six films and set up the outdoor screen.",
    status: "not_started",
    priority: "medium",
    ownerIds: ["u_noor"],
    deadlineOffset: 45,
    dependsOnIds: [],
    createdBy: "u_noor",
    createdDayOffset: -10,
  },
  {
    id: "prj_banners",
    committeeId: "cmt_social",
    title: "New event banners",
    status: "in_progress",
    priority: "low",
    ownerIds: ["u_priya"],
    deadlineOffset: -3,
    dependsOnIds: [],
    createdBy: "u_priya",
    createdDayOffset: -40,
  },
  {
    id: "prj_dinner",
    committeeId: "cmt_social",
    title: "Spring community dinner",
    status: "completed",
    priority: "medium",
    ownerIds: ["u_grace"],
    deadlineOffset: -20,
    dependsOnIds: [],
    createdBy: "u_grace",
    createdDayOffset: -80,
  },
  {
    id: "prj_quiz",
    committeeId: "cmt_social",
    title: "Quiz night 2025",
    status: "archived",
    archivedFrom: "completed",
    priority: "low",
    ownerIds: ["u_daniel"],
    dependsOnIds: [],
    createdBy: "u_daniel",
    createdDayOffset: -300,
  },
  {
    id: "prj_club",
    committeeId: "cmt_children",
    title: "Holiday club",
    status: "in_progress",
    priority: "high",
    ownerIds: ["u_marta"],
    deadlineOffset: 14,
    dependsOnIds: [],
    createdBy: "u_marta",
    createdDayOffset: -12,
  },
  {
    id: "prj_compost",
    committeeId: "cmt_environment",
    title: "Compost bins",
    status: "not_started",
    priority: "medium",
    ownerIds: ["u_noor"],
    dependsOnIds: [],
    createdBy: "u_fatima",
    createdDayOffset: -20,
  },
];

export const seedTasks: SeedTask[] = [
  {
    id: "tsk_1",
    projectId: "prj_hall",
    title: "Call the camp office",
    done: true,
    createdBy: "u_daniel",
    assigneeId: "u_daniel",
    dueOffset: -10,
  },
  {
    id: "tsk_2",
    projectId: "prj_hall",
    title: "Agree the layout",
    done: true,
    createdBy: "u_daniel",
    assigneeId: "u_grace",
  },
  {
    id: "tsk_3",
    projectId: "prj_hall",
    title: "Pay the deposit",
    done: false,
    createdBy: "u_daniel",
    assigneeId: "u_fatima",
    dueOffset: 3,
  },
  {
    id: "tsk_4",
    projectId: "prj_fair",
    title: "List stall holders",
    done: true,
    createdBy: "u_grace",
    assigneeId: "u_grace",
  },
  {
    id: "tsk_5",
    projectId: "prj_fair",
    title: "Order banners",
    done: false,
    createdBy: "u_daniel",
    assigneeId: "u_noor",
    dueOffset: 20,
  },
  {
    id: "tsk_6",
    projectId: "prj_fair",
    title: "Plan the games",
    done: false,
    createdBy: "u_noor",
    assigneeId: "u_priya",
    dueOffset: 25,
  },
  {
    id: "tsk_7",
    projectId: "prj_fair",
    title: "Food rota",
    done: false,
    createdBy: "u_daniel",
  },
  {
    id: "tsk_8",
    projectId: "prj_banners",
    title: "Collect quotes",
    done: true,
    createdBy: "u_priya",
    assigneeId: "u_priya",
  },
  {
    id: "tsk_9",
    projectId: "prj_banners",
    title: "Approve the design",
    done: false,
    createdBy: "u_priya",
    assigneeId: "u_daniel",
    dueOffset: -2,
  },
  {
    id: "tsk_10",
    projectId: "prj_dinner",
    title: "Book caterer",
    done: true,
    createdBy: "u_grace",
    assigneeId: "u_grace",
  },
  {
    id: "tsk_11",
    projectId: "prj_club",
    title: "Find volunteers",
    done: false,
    createdBy: "u_marta",
    assigneeId: "u_karim",
    dueOffset: 7,
  },
];
