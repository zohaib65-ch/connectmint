// Social wall seed (docs/screens.md § Social wall, mock scenarios). Times are relative to "now" so the feed always
// looks current. People are core residents (u_*) and the directory's extra Alder Grove residents (x_*).

import { BRAND } from "@/lib/brand-colors";
import type { ReportCategory, WallAttachment, WallPostKind, WallReaction } from "@/lib/api/domains/wall/types";

/** A simple illustrated "photo" so the mock needs no binary files. */
export function svgPhoto(label: string, sky: string, ground: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="${sky}"/><circle cx="640" cy="140" r="60" fill="${BRAND.gold}"/><path d="M0 420 Q200 340 400 410 T800 400 V600 H0Z" fill="${ground}"/><text x="40" y="560" font-family="sans-serif" font-size="32" fill="${BRAND.ink}">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export type SeedPost = {
  id: string;
  campId: string;
  authorId: string;
  kind: WallPostKind;
  body: string;
  minutesAgo: number;
  pinned?: boolean;
  mentions?: string[];
  attachments?: WallAttachment[];
  poll?: {
    question: string;
    options: string[];
    multiple: boolean;
    anonymous: boolean;
    closesInHours?: number;
    closed?: boolean;
    /** personId → option indexes */
    votes: Record<string, number[]>;
  };
  eventId?: string;
  edited?: boolean;
  reactions?: Partial<Record<WallReaction, string[]>>;
  /** Extra comment count for posts whose comments aren't seeded one by one. */
  quietComments?: number;
};

const H = 60;
const D = 24 * H;

const everyday: [string, string][] = [
  ["x_hannah", "The tennis court lights by block C are flickering again. I've logged it with maintenance, just so nobody else needs to."],
  ["u_grace", "Lost: a small blue water bottle with a dinosaur sticker, somewhere between the pool and the bus stop. It belongs to Tobi."],
  ["x_matteo", "Fresh focaccia on Friday mornings if anyone wants to order. Rosemary or olive, collection from house 10."],
  ["u_fatima", "Thank you to whoever returned my recycling bin after the wind on Tuesday. Small kindness, big difference."],
  ["x_wei", "Running club meets at 05:45 at the north gate, gentle 5 km loop. Beginners very welcome."],
  ["x_ibrahim", "Has anyone used the new laundry service that came by last week? Wondering about turnaround times."],
  ["x_sofia", "Our cat Pepe is safely home. Thank you for all the messages and the late-night torch search."],
  ["u_marta", "The children's committee is collecting old board games for the community room. Drop-off box is in the lobby."],
  ["x_amara", "Book swap shelf by the mailboxes is full again. Take two, leave one."],
  ["x_diego", "Football this Saturday at 17:00 on the main field. We need two more for even teams."],
  ["x_kavya", "Recommendations for a reliable AC technician? Ours is making a rattling noise."],
  ["u_karim", "Reminder that the morning bus leaves at 07:10 sharp from Monday, not 07:15."],
  ["x_lucia", "Spare moving boxes, flat-packed, free to anyone who needs them. About 30 of them."],
  ["x_hassan", "Is the gym open during the public holiday? The sign on the door says two different things."],
  ["u_arjun", "Planted three neem saplings by the east path with the gardening group this morning. Water them if you pass."],
  ["x_zainab", "Arabic conversation circle restarts next Wednesday at 19:00 in the community room. All levels."],
  ["x_rohan", "Found a set of car keys with a red fob near the playground. Message me to describe them."],
  ["x_emma", "Thank you to the welcome wagon for the lovely basket. We're settling in at 64."],
  ["u_daniel", "The social committee meets on Thursday. If you have ideas for the winter calendar, post them here."],
  ["x_yusuf", "Cycling group heading to Al Qudra on Friday at 06:00. Bring lights and plenty of water."],
  ["x_leila", "Does anyone have a sewing machine I could borrow for an afternoon? Happy to bake something in return."],
  ["u_priya", "Huge thanks to the bus volunteers who waited for us on Wednesday. Traffic on the main road was awful."],
  ["x_meilin", "Mandarin story time for little ones at the library corner, Sundays at 10:00."],
  ["x_salma", "Hello from house 275. We arrived last week and would love tips on good local grocers."],
  ["u_kwame", "Thanks to everyone who volunteered at the reading morning. We had 26 children turn up."],
  ["x_hannah", "Paddle board for sale, barely used, with pump and paddle. Message me for details."],
  ["x_matteo", "The pizza oven in the community garden is cleaned and ready. Book a slot on the facilities page."],
  ["u_noor", "Layla's class is collecting bottle caps for an art project. Any colour, any amount."],
];

const OLIVER = "x_oliver";

function posts(): SeedPost[] {
  const list: SeedPost[] = [
    {
      id: "wp_announce",
      campId: "camp_alder",
      authorId: "u_aiko",
      kind: "announcement",
      body: "Water will be off in blocks A and B on Sunday from 09:00 to 13:00 while the main valve is replaced. Fill a few bottles the night before.",
      minutesAgo: 50,
      pinned: true,
      reactions: { thumbs_up: ["u_noor", "u_daniel", "x_hannah", "x_wei", "u_priya"], thanks: ["u_grace", "x_amara"] },
      quietComments: 3,
    },
    {
      id: "wp_rules",
      campId: "camp_alder",
      authorId: "u_samir",
      kind: "post",
      body: "Welcome to the wall. Keep it friendly, keep it local, and use Report if something doesn't belong here. Moderators review every report.",
      minutesAgo: 30 * D,
      pinned: true,
      reactions: { thumbs_up: ["u_noor", "u_karim", "x_lucia"] },
    },
    {
      id: "wp_ladder",
      campId: "camp_alder",
      authorId: "u_priya",
      kind: "question",
      body: "Does anyone know a good plumber who can come out on a Saturday? The kitchen tap has been dripping for a week.",
      minutesAgo: 3 * H,
      reactions: { thumbs_up: ["u_daniel", "x_hannah"], laugh: ["u_karim"] },
    },
    {
      id: "wp_poll_open",
      campId: "camp_alder",
      authorId: "u_daniel",
      kind: "poll",
      body: "Help us plan the winter movie night.",
      minutesAgo: 5 * H,
      poll: {
        question: "Which film should we show on the lawn?",
        options: ["Paddington 2", "The Lion King", "Finding Nemo", "Moana"],
        multiple: false,
        anonymous: false,
        closesInHours: 72,
        votes: { u_karim: [0], x_hannah: [3], x_wei: [0], u_grace: [1], x_lucia: [3], x_diego: [0] },
      },
      reactions: { heart: ["u_grace", "x_sofia"] },
      quietComments: 4,
    },
    {
      id: "wp_poll_closed",
      campId: "camp_alder",
      authorId: "u_marta",
      kind: "poll",
      body: "Thanks for voting. Saturday mornings it is.",
      minutesAgo: 9 * D,
      poll: {
        question: "When should the children's art club meet?",
        options: ["Saturday morning", "Sunday afternoon", "Wednesday after school"],
        multiple: true,
        anonymous: true,
        closed: true,
        votes: { u_noor: [0], u_grace: [0, 2], x_meilin: [1], x_amara: [0], x_kavya: [2], u_fatima: [0] },
      },
    },
    {
      id: "wp_photos",
      campId: "camp_alder",
      authorId: "x_kavya",
      kind: "post",
      body: "Photos from the beach clean-up on Saturday, plus the sign-up sheet for next month. 41 bags collected.",
      minutesAgo: 26 * H,
      attachments: [
        {
          id: "att_beach1",
          type: "image",
          name: "Volunteers on the beach at sunrise",
          url: svgPhoto("Beach clean-up", BRAND.lavenderStrong, BRAND.lavenderMid),
          size: 412_000,
          width: 800,
          height: 600,
        },
        {
          id: "att_beach2",
          type: "image",
          name: "Bags of collected rubbish by the car park",
          url: svgPhoto("41 bags", BRAND.lavender, BRAND.lavenderLine),
          size: 388_000,
          width: 800,
          height: 600,
        },
        {
          id: "att_beach3",
          type: "image",
          name: "Children sorting plastic for recycling",
          url: svgPhoto("Sorting", BRAND.lavenderStrong, BRAND.lavenderLine),
          size: 401_000,
          width: 800,
          height: 600,
        },
        { id: "att_beach_pdf", type: "file", name: "Clean-up sign-up sheet.pdf", url: "#", size: 96_000 },
      ],
      reactions: { heart: ["u_noor", "x_amara", "u_grace", "x_wei"], thanks: ["u_aiko"] },
      quietComments: 6,
    },
    {
      id: "wp_event",
      campId: "camp_alder",
      authorId: "x_amara",
      kind: "post",
      body: "Who's coming to the spring fair? We're running the plant stall and need a couple of extra hands.",
      minutesAgo: 8 * H,
      eventId: "evt_spring_fair",
      mentions: ["u_daniel"],
      reactions: { thumbs_up: ["u_daniel", "x_lucia"] },
      quietComments: 2,
    },
    {
      id: "wp_oliver",
      campId: "camp_alder",
      authorId: OLIVER,
      kind: "post",
      body: "Selling a barely used treadmill. Collection only from house 64.",
      minutesAgo: 4 * H,
    },
  ];
  everyday.forEach(([authorId, body], i) => {
    list.push({
      id: `wp_e${String(i + 1).padStart(2, "0")}`,
      campId: "camp_alder",
      authorId,
      kind: body.trim().endsWith("?") ? "question" : "post",
      body,
      minutesAgo: 10 * H + i * 13 * H,
      edited: i % 9 === 4,
      reactions: i % 3 === 0 ? { thumbs_up: ["x_wei", "u_grace"] } : i % 3 === 1 ? { heart: ["x_sofia"] } : {},
      quietComments: i % 4,
    });
  });
  // Three more short posts bring Alder Grove to 45 (44 visible to Noor, who blocked Oliver).
  const extra: [string, string][] = [
    ["x_tariq", "Does the community pool have lane swimming in the evenings?"],
    ["x_diego", "Great match last night. Same time next week."],
    ["u_aiko", "The new parcel lockers by the gatehouse are live. Codes arrive by notification."],
    ["x_sofia", "Who else heard the owls by the east path last night?"],
    ["x_hassan", "Thanks to the crew for fixing the playground gate so quickly."],
    ["u_fatima", "Car pool to Dunes Academy on Thursdays, two seats free."],
    ["x_lucia", "The jacaranda by block D is flowering. Worth a walk past."],
    ["u_samir", "Social committee thanks everyone who came to the quiz night."],
    ["x_wei", "Running club is moving to 05:30 while it's still warm."],
  ];
  extra.forEach(([authorId, body], i) =>
    list.push({
      id: `wp_x${i + 1}`,
      campId: "camp_alder",
      authorId,
      kind: body.endsWith("?") ? "question" : "post",
      body,
      minutesAgo: 20 * D + i * 17 * H,
      reactions: {},
    }),
  );

  // Birch Hollow: three pinned posts already (the pin limit).
  list.push(
    {
      id: "wp_b1",
      campId: "camp_birch",
      authorId: "u_eleanor",
      kind: "announcement",
      body: "Bin collection moves to Tuesday for the next two weeks while the lane is resurfaced.",
      minutesAgo: 2 * H,
      pinned: true,
    },
    {
      id: "wp_b2",
      campId: "camp_birch",
      authorId: "u_eleanor",
      kind: "post",
      body: "The village hall heating is fixed. Thanks for your patience.",
      minutesAgo: 3 * D,
      pinned: true,
    },
    {
      id: "wp_b3",
      campId: "camp_birch",
      authorId: "u_tom",
      kind: "post",
      body: "Spare tomato seedlings on the bench outside number 12. Help yourselves.",
      minutesAgo: 6 * H,
      pinned: true,
    },
    {
      id: "wp_b4",
      campId: "camp_birch",
      authorId: "u_ama",
      kind: "question",
      body: "Is anyone driving into town on Saturday morning? I could use a lift to the station.",
      minutesAgo: 9 * H,
    },
  );
  return list;
}

export const seedPosts: SeedPost[] = posts();

export type SeedComment = {
  id: string;
  postId: string;
  parentId?: string;
  authorId: string;
  body: string;
  minutesAgo: number;
  deleted?: boolean;
  edited?: boolean;
  mentions?: string[];
  reactions?: Partial<Record<WallReaction, string[]>>;
};

const answers: [string, string][] = [
  ["x_hannah", "Try Ahmed from Quickfix. He came out on a Saturday for us and was very tidy."],
  ["x_matteo", "We used the camp maintenance team for a tap washer. It's free if it's a fitting they supply."],
  ["u_karim", "Check under the sink first. Ours was the isolation valve, a two-minute job."],
  ["x_wei", "Seconding Quickfix. Fair price and on time."],
  ["x_ibrahim", "Don't go with the company on the flyer at the gate. They charged us a call-out fee and never came."],
  ["u_grace", "If you log it with maintenance before Thursday they usually come on Saturday."],
  ["x_sofia", "We had the same drip. It was the cartridge, not the washer."],
  ["x_amara", "Happy to lend you a basin wrench if you want to try it yourself."],
  ["x_diego", "Ahmed again here. Very reliable."],
  ["x_kavya", "Ask for a quote first, prices vary a lot."],
  ["x_lucia", "Our tap brand was Grohe and the parts took a week to arrive, so order early."],
  ["x_hassan", "The hardware shop on the main road stocks cartridges."],
  ["x_zainab", "We used maintenance and they sorted it in twenty minutes."],
  ["x_rohan", "Plumber Pro charged us 150 AED for a call-out on a weekend."],
  ["x_emma", "Following, we have the same problem in our bathroom."],
  ["x_yusuf", "If it's a mixer tap, turn the hot side off first."],
  ["x_leila", "There's a guide on taps in the camp guide under Home and repairs."],
  ["x_meilin", "We had good luck with the maintenance request form, photo helps."],
  ["u_arjun", "Saturday visits are possible if you mark it urgent."],
  ["u_fatima", "Quickfix also fixed our water heater, recommended."],
  ["x_salma", "Thank you all, this thread is useful for us newcomers too."],
  ["u_daniel", "Maybe worth adding plumbers to the guide's local services page."],
];

function comments(): SeedComment[] {
  const list: SeedComment[] = [];
  answers.forEach(([authorId, body], i) =>
    list.push({
      id: `wc_${String(i + 1).padStart(2, "0")}`,
      postId: "wp_ladder",
      authorId,
      body,
      minutesAgo: 170 - i * 6,
      edited: i === 5,
      reactions: i === 0 ? { thumbs_up: ["u_priya", "x_wei", "x_diego"] } : i === 2 ? { thanks: ["u_priya"] } : {},
    }),
  );
  // A blocked person's comment (hidden from Noor), a deleted comment that has replies, and one more.
  list.push(
    { id: "wc_oliver", postId: "wp_ladder", authorId: OLIVER, body: "My cousin is a plumber, I can pass on his details.", minutesAgo: 30 },
    { id: "wc_deleted", postId: "wp_ladder", authorId: "x_tariq", body: "Removed by author.", minutesAgo: 25, deleted: true },
    { id: "wc_last", postId: "wp_ladder", authorId: "u_samir", body: "Adding a plumber list to the guide this week.", minutesAgo: 20 },
  );
  // Six replies on the first comment, two on the deleted one.
  const replies: [string, string][] = [
    ["u_priya", "Thank you, do you have his number?"],
    ["x_hannah", "I'll message it to you."],
    ["x_wei", "He's good with electrics too."],
    ["u_karim", "Booked him for next week, thanks."],
    ["x_amara", "Same here, very happy."],
    ["x_matteo", "Adding him to my contacts."],
  ];
  replies.forEach(([authorId, body], i) =>
    list.push({ id: `wr_${i + 1}`, postId: "wp_ladder", parentId: "wc_01", authorId, body, minutesAgo: 160 - i * 5 }),
  );
  list.push(
    { id: "wr_d1", postId: "wp_ladder", parentId: "wc_deleted", authorId: "x_hassan", body: "What was this about?", minutesAgo: 22 },
    {
      id: "wr_d2",
      postId: "wp_ladder",
      parentId: "wc_deleted",
      authorId: "x_tariq",
      body: "Wrong thread, sorry.",
      minutesAgo: 21,
      mentions: ["x_hassan"],
    },
  );
  // Short threads elsewhere.
  list.push(
    { id: "wc_ev1", postId: "wp_event", authorId: "u_daniel", body: "Count me in for the first shift.", minutesAgo: 7 * H },
    { id: "wc_ev2", postId: "wp_event", authorId: "x_lucia", body: "I can bring a gazebo.", minutesAgo: 6 * H },
  );
  return list;
}

export const seedComments: SeedComment[] = comments();

/** Accepted answer on the plumber question. */
export const seedAnswers: Record<string, string> = { wp_ladder: "wc_01" };

/** Seeded blocks: blocker → blocked. */
export const seedBlocks: { by: string; target: string; daysAgo: number }[] = [{ by: "u_noor", target: OLIVER, daysAgo: 12 }];

export type SeedReport = {
  id: string;
  campId: string;
  source: "wall" | "groups" | "feedback";
  targetType: "wall_post" | "wall_comment" | "group_message" | "feedback_idea";
  targetId: string;
  authorId: string;
  excerpt: string;
  reports: { reporterId: string; category: ReportCategory; details?: string; hoursAgo: number }[];
  status?: "kept" | "removed" | "escalated";
  decidedBy?: string;
  decidedHoursAgo?: number;
  reason?: string;
  /** Another moderator decides this item at the moment someone else submits (409 already_decided scenario). */
  race?: boolean;
};

export const seedReports: SeedReport[] = [
  {
    id: "mod_01",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_post",
    targetId: "wp_e06",
    authorId: "x_ibrahim",
    excerpt: "Has anyone used the new laundry service that came by last week? Wondering about turnaround times.",
    reports: [
      { reporterId: "x_hannah", category: "spam", hoursAgo: 30 },
      { reporterId: "x_wei", category: "spam", hoursAgo: 28 },
      { reporterId: "u_grace", category: "misinformation", details: "Looks like an advert for a business.", hoursAgo: 20 },
      { reporterId: "x_amara", category: "spam", hoursAgo: 10 },
    ],
  },
  {
    id: "mod_02",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_comment",
    targetId: "wc_05",
    authorId: "x_ibrahim",
    excerpt: "Don't go with the company on the flyer at the gate. They charged us a call-out fee and never came.",
    reports: [{ reporterId: "x_rohan", category: "harassment", details: "Naming a business unfairly.", hoursAgo: 2 }],
  },
  {
    id: "mod_03",
    campId: "camp_alder",
    source: "groups",
    targetType: "group_message",
    targetId: "gm_teen_88",
    authorId: "x_viktor",
    excerpt: "Message in Teen football: asking players to share their home addresses in a private chat.",
    reports: [{ reporterId: "u_marta", category: "safety", details: "Adult asking children for personal details.", hoursAgo: 1 }],
  },
  {
    id: "mod_04",
    campId: "camp_alder",
    source: "feedback",
    targetType: "feedback_idea",
    targetId: "fi_parking",
    authorId: "x_hassan",
    excerpt: "Ban visitor parking on weekends: the people in block C park badly every Friday.",
    reports: [{ reporterId: "x_zainab", category: "harassment", hoursAgo: 14 }],
  },
  {
    id: "mod_05",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_post",
    targetId: "wp_e26",
    authorId: "x_hannah",
    excerpt: "Paddle board for sale, barely used, with pump and paddle. Message me for details.",
    reports: [{ reporterId: "x_diego", category: "spam", details: "Selling items on the wall.", hoursAgo: 40 }],
  },
  {
    id: "mod_06",
    campId: "camp_alder",
    source: "groups",
    targetType: "group_message",
    targetId: "gm_runners_12",
    authorId: "x_diego",
    excerpt: "Message in Morning runners: a joke about another resident's weight.",
    reports: [
      { reporterId: "x_wei", category: "harassment", hoursAgo: 6 },
      { reporterId: "x_kavya", category: "inappropriate", hoursAgo: 5 },
    ],
  },
  {
    id: "mod_07",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_comment",
    targetId: "wc_14",
    authorId: "x_rohan",
    excerpt: "Plumber Pro charged us 150 AED for a call-out on a weekend.",
    reports: [{ reporterId: "x_lucia", category: "other", details: "Price claim might not be accurate.", hoursAgo: 3 }],
  },
  {
    id: "mod_08",
    campId: "camp_alder",
    source: "feedback",
    targetType: "feedback_idea",
    targetId: "fi_gym",
    authorId: "x_tariq",
    excerpt: "Open the gym 24 hours. The current staff clearly don't care about residents.",
    reports: [{ reporterId: "u_arjun", category: "inappropriate", hoursAgo: 22 }],
  },
  {
    id: "mod_09",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_post",
    targetId: "wp_e13",
    authorId: "x_lucia",
    excerpt: "Spare moving boxes, flat-packed, free to anyone who needs them. About 30 of them.",
    reports: [{ reporterId: "x_hassan", category: "spam", hoursAgo: 50 }],
    race: true,
  },
  {
    id: "mod_10",
    campId: "camp_alder",
    source: "groups",
    targetType: "group_message",
    targetId: "gm_parents_40",
    authorId: "x_kavya",
    excerpt: "Message in Parents of Grade 4: sharing a screenshot of a teacher's private message.",
    reports: [{ reporterId: "u_noor", category: "inappropriate", hoursAgo: 8 }],
  },
  {
    id: "mod_11",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_post",
    targetId: "wp_e10",
    authorId: "x_diego",
    excerpt: "Football this Saturday at 17:00 on the main field. We need two more for even teams.",
    reports: [{ reporterId: "x_sofia", category: "other", details: "Field is booked for the children's league then.", hoursAgo: 12 }],
  },
  {
    id: "mod_12",
    campId: "camp_alder",
    source: "feedback",
    targetType: "feedback_idea",
    targetId: "fi_noise",
    authorId: "x_matteo",
    excerpt: "Quiet hours should start at 21:00 because some families let their kids scream until late.",
    reports: [{ reporterId: "x_amara", category: "harassment", hoursAgo: 16 }],
  },
  // Resolved, with history.
  {
    id: "mod_r1",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_post",
    targetId: "wp_removed_old",
    authorId: "x_viktor",
    excerpt: "Crypto investment club, guaranteed returns. Message me for the link.",
    reports: [
      { reporterId: "x_hannah", category: "spam", hoursAgo: 200 },
      { reporterId: "u_daniel", category: "spam", hoursAgo: 198 },
    ],
    status: "removed",
    decidedBy: "u_aiko",
    decidedHoursAgo: 190,
    reason: "Promotes a financial scheme, which the wall rules don't allow.",
  },
  {
    id: "mod_r2",
    campId: "camp_alder",
    source: "wall",
    targetType: "wall_comment",
    targetId: "wc_10",
    authorId: "x_kavya",
    excerpt: "Ask for a quote first, prices vary a lot.",
    reports: [{ reporterId: "x_rohan", category: "other", hoursAgo: 120 }],
    status: "kept",
    decidedBy: "u_aiko",
    decidedHoursAgo: 110,
    reason: "Helpful advice. Nothing against the rules.",
  },
];

/** New posts the mock pushes on a timer (every 30 seconds while someone is reading). */
export const timerPosts: { campId: string; authorId: string; body: string }[] = [
  { campId: "camp_alder", authorId: "x_wei", body: "Sunset over the lake right now is something else. Worth stepping outside." },
  { campId: "camp_alder", authorId: "x_lucia", body: "Is the ice cream van coming tonight? The kids are asking." },
  { campId: "camp_alder", authorId: "u_grace", body: "Found Tobi's water bottle. Thank you to whoever left it by the gate." },
  { campId: "camp_alder", authorId: "x_amara", body: "Plant stall volunteers: we meet at 15:30 at the gazebo." },
  { campId: "camp_alder", authorId: "x_diego", body: "Football is on. Bring water, it's still warm." },
  { campId: "camp_birch", authorId: "u_tom", body: "More seedlings out on the bench. Courgettes this time." },
];
