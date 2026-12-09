// Messaging demo data (docs/screens.md § Messaging, mock scenarios). Records only: times are minutes before "now"
// and the mock adapter (src/lib/api/domains/messaging/mock.ts) turns them into instants. The default viewer is
// Noor Haddad (u_noor, house 214). People are core residents (u_*) and directory residents (x_*).

export type SeedConversation = {
  id: string;
  campId: string;
  kind: "direct" | "group" | "channel";
  title?: string;
  memberIds: string[];
  ownerId?: string;
  /** Per-member preferences keyed by person id. */
  prefs?: Record<string, { level?: "all" | "mentions" | "muted"; mutedForMinutes?: number; pinned?: boolean; lastReadIndex?: number }>;
  /** Members who joined late: index of the first message they can see. */
  joinedAtIndex?: Record<string, number>;
};

export type SeedMessage = {
  conversationId: string;
  authorId: string;
  body: string;
  minutesAgo: number;
  replyToIndex?: number;
  reactions?: Record<string, string[]>;
  edited?: boolean;
  deleted?: boolean;
  attachments?: { name: string; kind: "image" | "file" | "audio"; size: number; label?: string; durationSeconds?: number }[];
  mentions?: string[];
  announcement?: "normal" | "urgent";
};

export type SeedChannel = {
  id: string;
  campId: string;
  conversationId: string;
  name: string;
  description?: string;
  audience: { kind: "all" | "residents" | "committee" | "households" | "role"; committeeId?: string; householdIds?: string[]; role?: string; label: string };
  posting: "managers" | "all";
  postersLabel: string;
  required: boolean;
  joinedIds: string[];
  archivedMinutesAgo?: number;
  pinnedAnnouncementIndex?: number;
};

/** Messaging-only people: minors are never listed in the directory and have no login in the demo. */
export const messagingMinors = [
  { id: "m_sami", campId: "camp_alder", name: "Sami Haddad", householdId: "hh_214" },
  { id: "m_lea", campId: "camp_alder", name: "Lea Okafor", householdId: "hh_118" },
];

/** People each viewer has blocked when the store is built. */
export const seedBlocks = [
  { campId: "camp_alder", by: "u_noor", target: "u_lucas" },
  { campId: "camp_alder", by: "u_noor", target: "x_yusuf" },
  { campId: "camp_alder", by: "u_arjun", target: "u_noor" },
];

export const seedConversations: SeedConversation[] = [
  { id: "cv_grace", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_grace"], prefs: { u_noor: { lastReadIndex: 116 } } },
  {
    id: "cv_pool",
    campId: "camp_alder",
    kind: "group",
    title: "Pool party planning",
    ownerId: "u_noor",
    memberIds: ["u_noor", "u_grace", "u_priya", "u_fatima", "u_marta", "u_kwame"],
    prefs: { u_noor: { pinned: true, lastReadIndex: 4 } },
  },
  { id: "cv_priya", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_priya"], prefs: { u_noor: { level: "muted", mutedForMinutes: 600 } } },
  { id: "cv_karim", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_karim"] },
  { id: "cv_fatima", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_fatima"] },
  { id: "cv_lucas", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_lucas"] },
  { id: "cv_arjun", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_arjun"] },
  { id: "cv_rosa", campId: "camp_alder", kind: "direct", memberIds: ["u_noor", "u_rosa"] },
  { id: "cv_announce", campId: "camp_alder", kind: "channel", title: "Camp announcements", memberIds: [] },
  { id: "cv_swap", campId: "camp_alder", kind: "channel", title: "Swap and give away", memberIds: [] },
  { id: "cv_sports", campId: "camp_alder", kind: "channel", title: "Sports and fitness", memberIds: [] },
  { id: "cv_children", campId: "camp_alder", kind: "channel", title: "Children's committee", memberIds: [] },
  { id: "cv_ramadan", campId: "camp_alder", kind: "channel", title: "Ramadan 2026", memberIds: [] },
  { id: "cv_birch_dm", campId: "camp_birch", kind: "direct", memberIds: ["u_eleanor", "u_tom"] },
];

/** Lines the adapter cycles through to build the long direct conversation (120 messages over three days). */
export const graceScript: { from: "u_noor" | "u_grace"; body: string }[] = [
  { from: "u_grace", body: "Morning! Are you taking the kids to the pool later?" },
  { from: "u_noor", body: "Probably after lunch. Sami wants to try the big slide." },
  { from: "u_grace", body: "Lea too. Shall we meet at Gate 2 at 2?" },
  { from: "u_noor", body: "Perfect, see you there." },
  { from: "u_grace", body: "Did you see the notice about the water outage on Thursday?" },
  { from: "u_noor", body: "Yes, 9 to 12. I'll fill a few bottles the night before." },
  { from: "u_grace", body: "Good idea. The bus was early again today, by the way." },
  { from: "u_noor", body: "I noticed. Lucas said they're adjusting the route." },
  { from: "u_grace", body: "Can I borrow your cake tin for Saturday?" },
  { from: "u_noor", body: "Of course, I'll drop it by tonight." },
  { from: "u_grace", body: "You're a star. I'll save you a slice." },
  { from: "u_noor", body: "Deal 😄" },
];

export const seedMessages: SeedMessage[] = [
  // Pool party planning (group of 6, owned by the viewer)
  { conversationId: "cv_pool", authorId: "u_noor", body: "Hi all, shall we plan the end-of-term pool party?", minutesAgo: 2880 },
  { conversationId: "cv_pool", authorId: "u_priya", body: "Yes please! Saturday the 19th works for us.", minutesAgo: 2860, reactions: { "👍": ["u_noor", "u_grace"] } },
  { conversationId: "cv_pool", authorId: "u_marta", body: "I can bring the speaker and some games.", minutesAgo: 2800 },
  {
    conversationId: "cv_pool",
    authorId: "u_fatima",
    body: "Here's the pool booking form from the office.",
    minutesAgo: 1500,
    attachments: [{ name: "pool-booking-form.pdf", kind: "file", size: 182_000 }],
  },
  { conversationId: "cv_pool", authorId: "u_grace", body: "Photo of the shaded area by the pool.", minutesAgo: 1440, attachments: [{ name: "shade.jpg", kind: "image", size: 640_000, label: "Shaded seating" }] },
  { conversationId: "cv_pool", authorId: "u_kwame", body: "@Noor Haddad can you check the lifeguard hours with the office?", minutesAgo: 40, mentions: ["u_noor"], replyToIndex: 3 },
  { conversationId: "cv_pool", authorId: "u_priya", body: "I'll handle snacks.", minutesAgo: 25, edited: true },

  // Direct conversations
  { conversationId: "cv_priya", authorId: "u_priya", body: "Thanks for the book! Returning it Friday.", minutesAgo: 300 },
  { conversationId: "cv_karim", authorId: "u_karim", body: "Can you pick up bread on the way home?", minutesAgo: 95 },
  { conversationId: "cv_karim", authorId: "u_noor", body: "Will do.", minutesAgo: 90, reactions: { "❤️": ["u_karim"] } },
  { conversationId: "cv_fatima", authorId: "u_fatima", body: "Your reimbursement was approved, by the way.", minutesAgo: 1600 },
  { conversationId: "cv_fatima", authorId: "u_noor", body: "Sorry, wrong chat!", minutesAgo: 1590, deleted: true },
  { conversationId: "cv_lucas", authorId: "u_lucas", body: "The bus will be ten minutes late tomorrow.", minutesAgo: 4000 },
  { conversationId: "cv_arjun", authorId: "u_arjun", body: "Is the gym open late on Fridays?", minutesAgo: 5000 },
  { conversationId: "cv_arjun", authorId: "u_noor", body: "Until 10, I think.", minutesAgo: 4990 },
  { conversationId: "cv_rosa", authorId: "u_rosa", body: "I've finished the laundry. Shall I start on the kitchen?", minutesAgo: 200 },
  {
    conversationId: "cv_rosa",
    authorId: "u_noor",
    body: "",
    minutesAgo: 190,
    attachments: [{ name: "voice-note.webm", kind: "audio", size: 48_000, durationSeconds: 14 }],
  },

  // Channels
  { conversationId: "cv_announce", authorId: "u_aiko", body: "Welcome to the new term. The office is open 8 to 4 on weekdays.", minutesAgo: 10_000, announcement: "normal" },
  {
    conversationId: "cv_announce",
    authorId: "u_aiko",
    body: "Water will be off on Thursday from 9:00 to 12:00 for pipe repairs in Blocks A to D. Please store water the night before.",
    minutesAgo: 120,
    announcement: "urgent",
  },
  { conversationId: "cv_announce", authorId: "u_samir", body: "The gym reopens on Sunday with new opening hours: 6:00 to 22:00.", minutesAgo: 60, announcement: "normal" },
  { conversationId: "cv_swap", authorId: "u_marta", body: "Giving away a child's bike, fits ages 5 to 7. Block D.", minutesAgo: 700 },
  { conversationId: "cv_swap", authorId: "u_grace", body: "Anyone have a spare baby gate?", minutesAgo: 340 },
  { conversationId: "cv_sports", authorId: "u_kwame", body: "Five-a-side football on Wednesday at 6, all welcome.", minutesAgo: 2000 },
  { conversationId: "cv_children", authorId: "u_marta", body: "Craft afternoon moved to the community hall.", minutesAgo: 900, announcement: "normal" },
  { conversationId: "cv_ramadan", authorId: "u_aiko", body: "Thank you all for a wonderful month together.", minutesAgo: 20_000, announcement: "normal" },
  { conversationId: "cv_birch_dm", authorId: "u_tom", body: "Dinner at 7?", minutesAgo: 50 },
];

export const seedChannels: SeedChannel[] = [
  {
    id: "ch_announce",
    campId: "camp_alder",
    conversationId: "cv_announce",
    name: "Camp announcements",
    description: "Official news from the camp office.",
    audience: { kind: "all", label: "All members" },
    posting: "managers",
    postersLabel: "coordinators and admins",
    required: true,
    joinedIds: [],
    pinnedAnnouncementIndex: 1,
  },
  {
    id: "ch_swap",
    campId: "camp_alder",
    conversationId: "cv_swap",
    name: "Swap and give away",
    description: "Offer things you no longer need, or ask for something.",
    audience: { kind: "residents", label: "All residents" },
    posting: "all",
    postersLabel: "all members",
    required: false,
    joinedIds: ["u_noor", "u_grace", "u_marta", "u_priya"],
  },
  {
    id: "ch_sports",
    campId: "camp_alder",
    conversationId: "cv_sports",
    name: "Sports and fitness",
    description: "Games, classes and the gym timetable.",
    audience: { kind: "residents", label: "All residents" },
    posting: "all",
    postersLabel: "all members",
    required: false,
    joinedIds: ["u_kwame", "u_lucas"],
  },
  {
    id: "ch_children",
    campId: "camp_alder",
    conversationId: "cv_children",
    name: "Children's committee",
    description: "Updates for children's committee members.",
    audience: { kind: "committee", committeeId: "cmt_children", label: "Children's committee members" },
    posting: "managers",
    postersLabel: "the committee chair",
    required: false,
    joinedIds: ["u_marta"],
  },
  {
    id: "ch_ramadan",
    campId: "camp_alder",
    conversationId: "cv_ramadan",
    name: "Ramadan 2026",
    description: "Iftar times and community meals.",
    audience: { kind: "all", label: "All members" },
    posting: "managers",
    postersLabel: "coordinators and admins",
    required: false,
    joinedIds: ["u_noor"],
    archivedMinutesAgo: 8 * 24 * 60,
  },
];

/** Lines the mock real-time timer posts into the long direct conversation every 20 seconds. */
export const incomingLines = ["Just checking in!", "Are you around later?", "The kids are at the playground now.", "See you at pick-up."];
