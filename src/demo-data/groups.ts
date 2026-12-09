// Resident groups demo data (docs/screens.md § Resident groups, mock scenarios). Records only: times are minutes
// (or days) relative to "now" and the mock adapter (src/lib/api/domains/groups/mock.ts) builds instants from them.
// Group ids that also appear in community.ts (grp_runners, grp_book, grp_parents, grp_allotment) keep the same
// members so the directory and messaging rules agree. Default viewer: Noor Haddad (u_noor).

export type SeedGroupRole = "admin" | "moderator" | "member";

export type SeedGroup = {
  id: string;
  campId: string;
  name: string;
  description: string;
  category: string;
  visibility: "public" | "private" | "invite_only";
  members: Record<string, SeedGroupRole>;
  /** Extra directory residents who are plain members (fills member counts). */
  extraMemberIds?: string[];
  archivedDaysAgo?: number;
  posting?: { messages?: "all" | "staff"; polls?: "all" | "staff"; events?: "all" | "staff"; slowMode?: number };
  inviteCode: string;
  inviteEnabled?: boolean;
  inviteExpiresInDays?: number;
  inviteUses?: number;
  aiEnabled?: boolean;
  aiConsents?: string[];
  muted?: string[];
  banned?: string[];
  pendingRequests?: { personId: string; message?: string; minutesAgo: number }[];
  directInvites?: { personId: string; by: string; code: string; minutesAgo: number }[];
};

export const groupCategories = [
  { id: "sport", label: "Sport" },
  { id: "hobbies", label: "Hobbies" },
  { id: "parents", label: "Parents" },
  { id: "garden", label: "Garden" },
  { id: "food", label: "Food" },
  { id: "arts", label: "Arts" },
  { id: "wellbeing", label: "Wellbeing" },
  { id: "general", label: "General" },
];

const runnersExtra = [
  "x_hannah", "x_matteo", "x_wei", "x_meilin", "x_ibrahim", "x_sofia", "x_hassan", "x_zainab", "x_oliver", "x_emma",
  "x_viktor", "x_amara", "x_diego", "x_lucia", "x_kavya", "x_rohan", "x_tariq", "x_leila",
];

export const seedGroups: SeedGroup[] = [
  {
    id: "grp_runners",
    campId: "camp_alder",
    name: "Morning runners",
    description: "Easy 5 km loops around camp at 6:15 on weekdays. All paces welcome.",
    category: "sport",
    visibility: "public",
    members: { u_grace: "admin", u_noor: "member", u_lucas: "member", u_kwame: "moderator", u_priya: "member", u_marta: "member" },
    extraMemberIds: runnersExtra,
    posting: { slowMode: 30 },
    inviteCode: "RUN6K2",
    inviteUses: 9,
    aiEnabled: true,
    aiConsents: ["u_grace", "u_kwame", "u_priya"],
  },
  {
    id: "grp_parents",
    campId: "camp_alder",
    name: "Grade 4 parents",
    description: "Homework help, class trips and carpools for Grade 4 families.",
    category: "parents",
    visibility: "invite_only",
    members: { u_noor: "admin", u_marta: "member", u_grace: "member", u_fatima: "member" },
    inviteCode: "G4P7XQ",
    inviteExpiresInDays: 21,
    inviteUses: 14,
    directInvites: [{ personId: "u_priya", by: "u_noor", code: "G4PINV1", minutesAgo: 600 }],
  },
  {
    id: "grp_garden",
    campId: "camp_alder",
    name: "Community garden",
    description: "Plots, seed swaps and watering rotas for the garden behind Block C.",
    category: "garden",
    visibility: "private",
    members: { u_samir: "admin", u_noor: "moderator", u_kwame: "member", u_yusuf: "member" },
    extraMemberIds: ["x_sofia", "x_amara"],
    inviteCode: "GRDN44",
    pendingRequests: [
      { personId: "x_hannah", message: "I'd love a small herb plot.", minutesAgo: 240 },
      { personId: "x_viktor", minutesAgo: 120 },
      { personId: "x_kavya", message: "Happy to help with watering.", minutesAgo: 30 },
    ],
  },
  {
    id: "grp_cooking",
    campId: "camp_alder",
    name: "Supper club",
    description: "A shared dinner once a month, each family brings a dish.",
    category: "food",
    visibility: "public",
    members: { u_fatima: "admin", u_noor: "member", u_karim: "member", u_daniel: "member" },
    muted: ["u_noor"],
    inviteCode: "SUP3RC",
  },
  {
    id: "grp_film",
    campId: "camp_alder",
    name: "Friday film night",
    description: "Outdoor films on the big lawn. On a break until spring.",
    category: "arts",
    visibility: "public",
    members: { u_daniel: "admin", u_noor: "member", u_arjun: "member" },
    archivedDaysAgo: 20,
    inviteCode: "FILM88",
  },
  {
    id: "grp_book",
    campId: "camp_alder",
    name: "Book circle",
    description: "One book a month, discussed over coffee on the last Sunday.",
    category: "hobbies",
    visibility: "private",
    members: { u_priya: "admin", u_fatima: "member" },
    extraMemberIds: ["x_leila", "x_meilin"],
    inviteCode: "BOOK21",
    pendingRequests: [{ personId: "u_noor", message: "Count me in for next month!", minutesAgo: 900 }],
  },
  {
    id: "grp_chess",
    campId: "camp_alder",
    name: "Chess and board games",
    description: "Tuesday evenings in the community hall. Beginners welcome.",
    category: "hobbies",
    visibility: "public",
    members: { u_arjun: "admin", u_daniel: "member" },
    extraMemberIds: ["x_viktor", "x_oliver"],
    inviteCode: "CHESS9",
  },
  {
    id: "grp_yoga",
    campId: "camp_alder",
    name: "Sunrise yoga",
    description: "Gentle yoga on the lawn, Saturdays at 7. Bring a mat.",
    category: "wellbeing",
    visibility: "public",
    members: { u_marta: "admin" },
    extraMemberIds: ["x_emma", "x_lucia", "x_zainab"],
    inviteCode: "YOGA7S",
  },
  {
    id: "grp_toddlers",
    campId: "camp_alder",
    name: "Toddler playgroup",
    description: "Morning playdates for under-4s at the indoor play room.",
    category: "parents",
    visibility: "private",
    members: { u_grace: "admin", u_fatima: "member" },
    inviteCode: "TODL3R",
  },
  {
    id: "grp_secret",
    campId: "camp_alder",
    name: "Surprise party for Aiko",
    description: "Shh! Planning a farewell party.",
    category: "general",
    visibility: "invite_only",
    members: { u_samir: "admin", u_kwame: "member" },
    inviteCode: "SURPR1",
    directInvites: [{ personId: "u_noor", by: "u_samir", code: "SURPR1N", minutesAgo: 95 }],
    banned: [],
  },
  {
    id: "grp_quiet",
    campId: "camp_alder",
    name: "Block A announcements",
    description: "Updates from the Block A residents' reps. Only admins post.",
    category: "general",
    visibility: "public",
    members: { u_lucas: "admin", u_noor: "member" },
    posting: { messages: "staff", polls: "staff", events: "staff" },
    inviteCode: "BLKA01",
    banned: ["u_arjun"],
  },
  {
    id: "grp_allotment",
    campId: "camp_birch",
    name: "Allotment swaps",
    description: "Swap seedlings and surplus veg.",
    category: "garden",
    visibility: "public",
    members: { u_ama: "admin", u_tom: "member" },
    inviteCode: "ALLOT5",
  },
  // Elm Crossing is on Premium (D-063): AI is on, Chidi has agreed and Ingrid hasn't, so both AI states show.
  {
    id: "grp_elm_walkers",
    campId: "camp_elm",
    name: "Evening walkers",
    description: "A relaxed walk around the lake after sunset. Meet by the clubhouse at 19:30.",
    category: "wellbeing",
    visibility: "public",
    members: { u_chidi: "admin", u_ingrid: "member" },
    inviteCode: "ELMWLK",
    aiEnabled: true,
    aiConsents: ["u_chidi"],
  },
];

/** Lines the adapter cycles through to build the runners' 200-message chat. */
export const runnersScript: { from: string; body: string }[] = [
  { from: "u_grace", body: "Morning crew! Usual loop today?" },
  { from: "u_kwame", body: "Yes, meet at Gate 2 at 6:15." },
  { from: "x_hannah", body: "I'll be a few minutes late, start without me." },
  { from: "u_priya", body: "Lovely cool morning for it." },
  { from: "x_matteo", body: "New personal best on the hill section!" },
  { from: "u_noor", body: "Nice one Matteo 👏" },
  { from: "x_sofia", body: "Anyone fancy a longer run on Saturday?" },
  { from: "u_marta", body: "I'm in for 8 km." },
  { from: "x_wei", body: "Watch out for the sprinklers on the east path." },
  { from: "u_lucas", body: "Thanks for the heads up." },
];

/** Special messages placed in the runners' chat (index = position in the 200). */
export const runnersSpecials: {
  index: number;
  authorId: string;
  body: string;
  kind?: "announcement" | "voice" | "gif" | "sticker" | "poll" | "event" | "photo";
  pollKey?: string;
  eventKey?: string;
  stickerId?: string;
  durationSeconds?: number;
  pinned?: boolean;
}[] = [
  { index: 20, authorId: "u_grace", body: "Welcome to all our new runners! Please read the pinned route map.", kind: "announcement", pinned: true },
  { index: 21, authorId: "u_grace", body: "Route map: Gate 2, east path, lake loop, back by the pool.", pinned: true },
  { index: 60, authorId: "u_kwame", body: "", kind: "voice", durationSeconds: 38 },
  { index: 95, authorId: "x_matteo", body: "", kind: "gif" },
  { index: 120, authorId: "u_priya", body: "", kind: "sticker", stickerId: "stk_run" },
  { index: 150, authorId: "u_grace", body: "", kind: "poll", pollKey: "closed" },
  { index: 180, authorId: "u_kwame", body: "Fun run on the 20th, sign up in Plan.", kind: "event", eventKey: "funrun" },
  { index: 190, authorId: "u_marta", body: "Sunrise from this morning", kind: "photo" },
  { index: 196, authorId: "u_grace", body: "", kind: "poll", pollKey: "time" },
  { index: 198, authorId: "u_kwame", body: "", kind: "poll", pollKey: "shirts" },
];

export const seedPolls: {
  key: string;
  groupId: string;
  createdBy: string;
  question: string;
  options: string[];
  multiple: boolean;
  anonymous: boolean;
  allowChange: boolean;
  closesInMinutes?: number;
  closed?: boolean;
  votes: Record<string, number[]>;
}[] = [
  {
    key: "time",
    groupId: "grp_runners",
    createdBy: "u_grace",
    question: "Should we move weekday runs to 6:00?",
    options: ["Yes, 6:00", "Keep 6:15", "Either is fine"],
    multiple: false,
    anonymous: true,
    allowChange: true,
    closesInMinutes: 2 * 24 * 60,
    votes: { u_grace: [0], u_kwame: [1], x_hannah: [0], x_sofia: [2], x_wei: [0] },
  },
  {
    key: "shirts",
    groupId: "grp_runners",
    createdBy: "u_kwame",
    question: "Which colours for the club shirts?",
    options: ["Purple", "Gold", "White", "Navy"],
    multiple: true,
    anonymous: false,
    allowChange: false,
    closesInMinutes: 6,
    votes: { u_kwame: [0, 1], u_grace: [0], u_marta: [1, 2] },
  },
  {
    key: "closed",
    groupId: "grp_runners",
    createdBy: "u_grace",
    question: "Best day for the long run?",
    options: ["Friday", "Saturday", "Sunday"],
    multiple: false,
    anonymous: false,
    allowChange: true,
    closed: true,
    votes: { u_grace: [1], u_noor: [1], u_kwame: [0], x_matteo: [1], u_priya: [2] },
  },
];

export const seedGroupEvents: {
  key: string;
  groupId: string;
  createdBy: string;
  title: string;
  inDays: number;
  startTime: string;
  endTime?: string;
  location?: string;
  description?: string;
  capacity?: number;
  allowGuests?: boolean;
  rsvpClosed?: boolean;
  rsvps: Record<string, { status: "going" | "maybe" | "not_going"; guests?: number }>;
}[] = [
  {
    key: "funrun",
    groupId: "grp_runners",
    createdBy: "u_kwame",
    title: "5 km fun run",
    inDays: 12,
    startTime: "07:00",
    endTime: "09:00",
    location: "Gate 2",
    description: "A relaxed timed 5 km with juice at the finish.",
    capacity: 20,
    allowGuests: true,
    rsvps: Object.fromEntries(
      ["u_grace", "u_kwame", "u_priya", "u_marta", "x_hannah", "x_matteo", "x_wei", "x_meilin", "x_ibrahim", "x_sofia", "x_hassan", "x_zainab", "x_oliver", "x_emma", "x_viktor", "x_amara", "x_diego", "x_lucia", "x_kavya"].map((id) => [id, { status: "going" as const }]),
    ),
  },
  {
    key: "breakfast",
    groupId: "grp_runners",
    createdBy: "u_grace",
    title: "Post-run breakfast",
    inDays: 3,
    startTime: "08:00",
    location: "Café by the pool",
    rsvpClosed: true,
    rsvps: { u_grace: { status: "going" }, u_noor: { status: "maybe" } },
  },
  {
    key: "trail",
    groupId: "grp_runners",
    createdBy: "u_grace",
    title: "Desert trail morning",
    inDays: -6,
    startTime: "06:00",
    location: "South gate",
    rsvps: { u_grace: { status: "going" }, u_noor: { status: "going" } },
  },
];

export const seedSignups: {
  groupId: string;
  createdBy: string;
  title: string;
  description?: string;
  slots: { label: string; inDays?: number; time?: string; capacity: number; claimedBy: string[] }[];
}[] = [
  {
    groupId: "grp_runners",
    createdBy: "u_kwame",
    title: "Fun run volunteers",
    description: "We need marshals and a water table.",
    slots: [
      { label: "Water table", inDays: 12, time: "06:30", capacity: 2, claimedBy: ["u_priya", "x_sofia"] },
      { label: "Course marshal", inDays: 12, time: "06:45", capacity: 4, claimedBy: ["u_marta"] },
      { label: "Finish line timer", inDays: 12, time: "06:45", capacity: 1, claimedBy: [] },
    ],
  },
];

export const seedTodos: { groupId: string; createdBy: string; title: string; assigneeId?: string; dueInDays?: number; dueTime?: string; reminder?: "due" | "hour" | "day"; done?: boolean }[] = [
  { groupId: "grp_runners", createdBy: "u_grace", title: "Book the community hall for the awards", assigneeId: "u_noor", dueInDays: 2, dueTime: "17:00", reminder: "day" },
  { groupId: "grp_runners", createdBy: "u_kwame", title: "Order finisher medals", assigneeId: "u_kwame", dueInDays: -1 },
  { groupId: "grp_runners", createdBy: "u_grace", title: "Print route maps", done: true },
  { groupId: "grp_runners", createdBy: "u_marta", title: "Ask the office about first aid kit" },
];

export const seedLists: { groupId: string; createdBy: string; name: string; kind: "checklist" | "shopping"; items: { text: string; quantity?: string; checkedBy?: string; createdBy: string }[] }[] = [
  {
    groupId: "grp_runners",
    createdBy: "u_grace",
    name: "Fun run shopping",
    kind: "shopping",
    items: [
      { text: "Bottled water", quantity: "48", checkedBy: "u_priya", createdBy: "u_grace" },
      { text: "Orange juice", quantity: "6 cartons", checkedBy: "u_grace", createdBy: "u_grace" },
      { text: "Bananas", quantity: "3 bunches", createdBy: "u_marta" },
      { text: "Paper cups", quantity: "100", checkedBy: "u_kwame", createdBy: "u_kwame" },
      { text: "Bin bags", quantity: "1 roll", createdBy: "u_noor" },
      { text: "Sun cream", createdBy: "u_priya" },
    ],
  },
  {
    groupId: "grp_runners",
    createdBy: "u_kwame",
    name: "Race day checklist",
    kind: "checklist",
    items: [
      { text: "Set up start arch", createdBy: "u_kwame" },
      { text: "Test the timer", checkedBy: "u_kwame", createdBy: "u_kwame" },
      { text: "Brief marshals", createdBy: "u_grace" },
    ],
  },
];

/** Media the adapter spreads over the runners' last three months (beyond what the chat already holds). */
export const runnersMedia = {
  photos: 56,
  videos: 4,
  files: [
    { name: "route-map.pdf", size: 420_000, downloadable: true },
    { name: "training-plan.xlsx", size: 88_000, downloadable: true },
    { name: "waiver-form.docx", size: 64_000, downloadable: true },
    { name: "pace-chart.pdf", size: 120_000, downloadable: true },
    { name: "medal-quote.pdf", size: 210_000, downloadable: true },
    { name: "shirt-sizes.xlsx", size: 32_000, downloadable: true },
    { name: "stretching.pdf", size: 1_400_000, downloadable: true },
    { name: "first-aid-notes.pdf", size: 56_000, downloadable: false },
  ],
  links: [
    { url: "https://example.org/running/couch-to-5k", title: "Couch to 5K plan" },
    { url: "https://example.org/running/stretches", title: "Ten stretches for runners" },
    { url: "https://example.org/weather/alder", title: "Stephanie weather" },
    { url: "https://example.org/shoes/guide", title: "Choosing running shoes" },
    { url: "https://example.org/hydration", title: "Hydration in hot weather" },
    { url: "https://example.org/parkrun", title: "Parkrun events near you" },
    { url: "https://example.org/strava/club", title: "Club leaderboard" },
    { url: "https://example.org/podcast/run", title: "Running podcast, episode 42" },
    { url: "https://example.org/nutrition", title: "Breakfast before a run" },
    { url: "https://example.org/injury", title: "Avoiding shin splints" },
    { url: "https://example.org/x/4821" },
    { url: "https://example.org/x/9930" },
  ],
};

export const seedGroupReports: {
  groupId: string;
  category: "spam" | "harassment" | "inappropriate" | "safety" | "other";
  reporterId: string;
  messageBody: string;
  authorId: string;
  context?: { authorId: string; body: string }[];
  minutesAgo: number;
}[] = [
  {
    groupId: "grp_garden",
    category: "spam",
    reporterId: "u_kwame",
    messageBody: "Buy cheap fertiliser now!!! Link in my profile",
    authorId: "x_amara",
    minutesAgo: 300,
  },
  {
    groupId: "grp_garden",
    category: "harassment",
    reporterId: "u_yusuf",
    messageBody: "Nobody wants your tomatoes here.",
    authorId: "x_sofia",
    context: [
      { authorId: "u_yusuf", body: "Spare tomato seedlings by the shed if anyone wants them." },
      { authorId: "u_kwame", body: "Thanks Yusuf!" },
    ],
    minutesAgo: 90,
  },
  {
    groupId: "grp_garden",
    category: "safety",
    reporterId: "u_samir",
    messageBody: "(Child-safety report: sent to camp safeguarding, never shown to group moderators.)",
    authorId: "x_sofia",
    minutesAgo: 60,
  },
];

export const stickerPacks = [
  {
    id: "pack_camp",
    name: "Camp life",
    stickers: [
      { id: "stk_run", label: "Running shoe" },
      { id: "stk_sun", label: "Sunshine" },
      { id: "stk_palm", label: "Palm tree" },
      { id: "stk_bus", label: "School bus" },
      { id: "stk_party", label: "Party" },
      { id: "stk_thanks", label: "Thank you" },
    ],
  },
];

export const aiSummaryLines = [
  "The group agreed to keep weekday runs at 6:15 for now.",
  "Kwame is organising a 5 km fun run on the 20th and needs volunteers for the water table and course marshals.",
  "Several people asked about a longer Saturday run; Marta and Sofia are interested in 8 km.",
];
