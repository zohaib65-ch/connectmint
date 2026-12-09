// Connect AI demo data (mock mode only). Elm Crossing is the Premium demo camp: its Camp Guide articles (appended to
// the guide seed), the facts the Camp Guide Assistant answers from, the figures the other agents use and the
// seeded conversations. Only src/lib/api reads this file.

import type { SeedArticle } from "./guide";

const p = (text: string) => ({ type: "paragraph" as const, spans: [{ text }] });
const list = (...items: string[]) => ({ type: "list" as const, ordered: false, items: items.map((text) => [{ text }]) });
const h2 = (text: string) => ({ type: "heading" as const, level: 2 as const, text });

/** Elm Crossing's Camp Guide (appended to guideSeed so GDE-01/02 show them and citations open a real page). */
export const elmGuideArticles: SeedArticle[] = [
  {
    id: "ga_elm_pool",
    campId: "camp_elm",
    published: true,
    slug: "pool-hours-and-rules",
    title: "Pool hours and rules",
    category: "policies",
    summary: "When the lakeside pool is open, lifeguard hours and the rules for children and guests.",
    updatedAt: "2026-10-14T08:00:00Z",
    revisedOn: "2026-10-14",
    revision: 3,
    blocks: [
      h2("Opening hours"),
      list("Saturday to Thursday: 07:00 to 21:00", "Friday: 09:00 to 21:00", "Closed every Monday 07:00 to 11:00 for cleaning"),
      h2("Lifeguards"),
      p(
        "A lifeguard is on duty from 15:00 to 19:00 every day. Children under 12 must have an adult with them in the water outside those hours.",
      ),
      h2("Guests"),
      p("Each household may bring up to four guests at a time. Register guests at the clubhouse desk before they swim."),
    ],
  },
  {
    id: "ga_elm_quiet",
    campId: "camp_elm",
    published: true,
    slug: "quiet-hours",
    title: "Quiet hours policy",
    category: "policies",
    summary: "Quiet hours on weekdays and weekends, and how to report noise.",
    updatedAt: "2026-08-30T08:00:00Z",
    revisedOn: "2026-08-30",
    revision: 2,
    blocks: [
      p("Quiet hours are 22:00 to 07:00 Sunday to Thursday, and 23:00 to 08:00 on Friday and Saturday."),
      p("Building work and garden machinery are allowed 08:00 to 18:00, Saturday to Thursday."),
      p("Report ongoing noise to the security desk. They log the report and speak to the household."),
    ],
  },
  {
    id: "ga_elm_waste",
    campId: "camp_elm",
    published: true,
    slug: "waste-and-recycling",
    title: "Waste and recycling",
    category: "rules",
    summary: "Bin days, the recycling centre and bulky item collection.",
    updatedAt: "2026-09-12T08:00:00Z",
    revisedOn: "2026-09-12",
    revision: 1,
    blocks: [
      list(
        "General waste: Sunday, Tuesday and Thursday mornings",
        "Recycling: Wednesday mornings (blue bins)",
        "Garden waste: put it by the green cage at the north gate",
      ),
      p("Book bulky item collection through a maintenance request. Collection is on the first Saturday of the month."),
    ],
  },
  {
    id: "ga_elm_parking",
    campId: "camp_elm",
    published: true,
    slug: "guest-parking",
    title: "Guest parking",
    category: "rules",
    summary: "Where guests park and how long they can stay.",
    updatedAt: "2026-07-01T08:00:00Z",
    revisedOn: "2026-07-01",
    revision: 1,
    blocks: [p("Guests park in the visitor bays by the clubhouse for up to 24 hours. Longer stays need a pass from the security desk.")],
  },
  {
    id: "ga_elm_staff_rules",
    campId: "camp_elm",
    published: true,
    slug: "staff-access",
    title: "Household staff access",
    category: "policies",
    summary: "Gate passes and working hours for household staff (residents and staff only).",
    updatedAt: "2026-06-10T08:00:00Z",
    revisedOn: "2026-06-10",
    revision: 2,
    audience: ["resident", "household_staff", "camp_admin"],
    blocks: [
      p("Household staff need a gate pass from the security desk. Staff may enter from 06:00 and leave by 22:00 unless they live in."),
    ],
  },
];

/** Facts the Camp Guide Assistant answers from: keywords → a short answer with the article it comes from. */
export const guideFacts: { articleId: string; keywords: string[]; answer: string; excerpt: string }[] = [
  {
    articleId: "ga_elm_pool",
    keywords: ["pool", "swim", "lifeguard"],
    answer:
      "The pool is open 07:00 to 21:00 Saturday to Thursday and 09:00 to 21:00 on Friday. It's closed on Monday mornings until 11:00 for cleaning. A lifeguard is on duty from 15:00 to 19:00; outside those hours children under 12 need an adult with them in the water.",
    excerpt: "Saturday to Thursday: 07:00 to 21:00. Friday: 09:00 to 21:00. A lifeguard is on duty from 15:00 to 19:00 every day.",
  },
  {
    articleId: "ga_elm_pool",
    keywords: ["guest", "guests", "visitor"],
    answer:
      "Each household may bring up to four guests to the pool at a time. Register them at the clubhouse desk before they swim. Guest cars park in the visitor bays by the clubhouse for up to 24 hours.",
    excerpt: "Each household may bring up to four guests at a time.",
  },
  {
    articleId: "ga_elm_parking",
    keywords: ["parking", "park", "car"],
    answer: "Guests park in the visitor bays by the clubhouse for up to 24 hours. For longer stays, get a pass from the security desk.",
    excerpt: "Guests park in the visitor bays by the clubhouse for up to 24 hours.",
  },
  {
    articleId: "ga_elm_quiet",
    keywords: ["quiet", "noise", "loud", "music"],
    answer:
      "Quiet hours are 22:00 to 07:00 Sunday to Thursday, and 23:00 to 08:00 on Friday and Saturday. Report ongoing noise to the security desk.",
    excerpt: "Quiet hours are 22:00 to 07:00 Sunday to Thursday, and 23:00 to 08:00 on Friday and Saturday.",
  },
  {
    articleId: "ga_elm_quiet",
    keywords: ["building", "renovation", "drilling"],
    answer: "Building work and garden machinery are allowed 08:00 to 18:00, Saturday to Thursday.",
    excerpt: "Building work and garden machinery are allowed 08:00 to 18:00, Saturday to Thursday.",
  },
  {
    articleId: "ga_elm_waste",
    keywords: ["bin", "bins", "rubbish", "waste", "recycling", "trash"],
    answer:
      "General waste is collected on Sunday, Tuesday and Thursday mornings, and recycling (blue bins) on Wednesday mornings. Bulky items go through a maintenance request and are collected on the first Saturday of the month.",
    excerpt: "General waste: Sunday, Tuesday and Thursday mornings. Recycling: Wednesday mornings (blue bins).",
  },
  {
    articleId: "ga_elm_staff_rules",
    keywords: ["staff", "maid", "nanny", "gate pass", "housekeeper"],
    answer: "Household staff need a gate pass from the security desk. They may enter from 06:00 and leave by 22:00 unless they live in.",
    excerpt: "Household staff need a gate pass from the security desk.",
  },
];

/** Monthly Connect AI allowance per camp (Elm Crossing starts at 92% used: AI-01 usage notice). */
export const aiAllowanceSeed: Record<string, { allowance: number; used: number }> = {
  camp_elm: { allowance: 500, used: 460 },
};

/** Finance Assistant: requests waiting for a decision (amounts in minor units). */
export const aiFinanceRequests: {
  id: string;
  campId: string;
  title: string;
  committee: string;
  requesterId: string;
  requester: string;
  amountMinor: number;
  availableMinor: number;
}[] = [
  {
    id: "air_fin_1",
    campId: "camp_elm",
    title: "Family day bouncy castle hire",
    committee: "Social committee",
    requesterId: "u_chidi",
    requester: "Chidi Okafor",
    amountMinor: 180000,
    availableMinor: 860000,
  },
  {
    id: "air_fin_2",
    campId: "camp_elm",
    title: "Quiz night prizes reimbursement",
    committee: "Social committee",
    requesterId: "u_ingrid",
    requester: "Ingrid Lindqvist",
    amountMinor: 42000,
    availableMinor: 860000,
  },
  {
    id: "air_fin_3",
    campId: "camp_elm",
    title: "Summer barbecue catering deposit",
    committee: "Social committee",
    requesterId: "u_ingrid",
    requester: "Ingrid Lindqvist",
    amountMinor: 240000,
    availableMinor: 860000,
  },
];

/** Spending limits held by delegation (coordinators). Above the limit, confirming answers 403 spending_limit_exceeded. */
export const aiSpendingLimits: Record<string, number> = { u_elm_lina: 200000 };

/** People whose delegation is revoked the moment they confirm an action (403 delegation_revoked scenario). */
export const aiRevokedOnConfirm = ["u_elm_lina"];

/** Bus Duty Assistant: open shifts this week. `fillsBeforeConfirm` answers 409 shift_full. */
export const aiOpenShifts: {
  id: string;
  campId: string;
  label: string;
  bus: string;
  dayOffset: number;
  direction: "am" | "pm";
  open: number;
  fillsBeforeConfirm?: boolean;
}[] = [
  {
    id: "ais_1",
    campId: "camp_elm",
    label: "Bus 1 afternoon duty",
    bus: "Bus 1",
    dayOffset: 1,
    direction: "pm",
    open: 1,
    fillsBeforeConfirm: true,
  },
  { id: "ais_2", campId: "camp_elm", label: "Bus 1 morning duty", bus: "Bus 1", dayOffset: 2, direction: "am", open: 2 },
];

/** Committee Secretary: meetings that can be transcribed (last 14 days or now). */
export const aiMeetings: {
  id: string;
  campId: string;
  committeeId: string;
  committeeName: string;
  title: string;
  dayOffset: number;
  time: string;
  organiserIds: string[];
  consentBy?: string;
}[] = [
  {
    id: "aim_elm_planning",
    campId: "camp_elm",
    committeeId: "cmt_elm_social",
    committeeName: "Social committee",
    title: "Family day planning",
    dayOffset: -3,
    time: "19:00",
    organiserIds: ["u_chidi", "u_elm_tobias"],
    consentBy: "u_chidi",
  },
  {
    id: "aim_elm_catchup",
    campId: "camp_elm",
    committeeId: "cmt_elm_social",
    committeeName: "Social committee",
    title: "Committee catch-up",
    dayOffset: 0,
    time: "19:00",
    organiserIds: ["u_chidi", "u_elm_tobias"],
  },
];

/** Community Insights: aggregates only. Groups under 5 people are suppressed. */
export const aiInsights: Record<
  string,
  {
    attendance: { label: string; value: number }[];
    maintenance: { label: string; value: number }[];
    busRiders: { label: string; value: number }[];
    households: number;
  }
> = {
  camp_elm: {
    attendance: [
      { label: "Jul", value: 38 },
      { label: "Aug", value: 22 },
      { label: "Sep", value: 61 },
      { label: "Oct", value: 96 },
      { label: "Nov", value: 44 },
    ],
    maintenance: [
      { label: "Plumbing", value: 14 },
      { label: "Electrical", value: 9 },
      { label: "Air conditioning", value: 21 },
      { label: "Gardens", value: 6 },
      { label: "Other", value: 3 },
    ],
    busRiders: [
      { label: "Sun", value: 4 },
      { label: "Mon", value: 4 },
      { label: "Tue", value: 4 },
      { label: "Wed", value: 4 },
      { label: "Thu", value: 3 },
    ],
    households: 42,
  },
};

/** Household Assistant: who can be hired (hiring invitation) and the staff schedule it proposes to change. */
export const aiHousehold: Record<string, { staffId: string; staffName: string; candidate: string; gateNote: string }> = {
  hh_e11: {
    staffId: "u_divya",
    staffName: "Divya Pillai",
    candidate: "Lucia Gomez (cook, verified listing)",
    gateNote: "Gate code 4471, side door key under the planter",
  },
};

/** Seeded conversations, so AI-01 shows recent rows and AI-02 shows an expired suggestion. */
export const aiSeedConversations: {
  id: string;
  campId: string;
  ownerId: string;
  agent: string;
  title: string;
  hoursAgo: number;
  turns: { q: string; factIndex?: number; expiredAction?: true }[];
}[] = [
  {
    id: "aic_seed_pool",
    campId: "camp_elm",
    ownerId: "u_chidi",
    agent: "camp-guide",
    title: "Pool hours for guests",
    hoursAgo: 26,
    turns: [{ q: "Can my guests use the pool on Friday?", factIndex: 1 }],
  },
  {
    id: "aic_seed_hh",
    campId: "camp_elm",
    ownerId: "u_ingrid",
    agent: "household",
    title: "Cover for Divya's day off",
    hoursAgo: 50,
    turns: [{ q: "Divya is off on Thursday. Can you move her tasks?", expiredAction: true }],
  },
];
