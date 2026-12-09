// Seed: Feedback (FBK-01..03). Day offsets are relative to today in the camp's time zone.
//
// Scenarios: 30 ideas in Stephanie across every status, including a duplicate pair (fb_shade_2 was merged into
// fb_shade), a declined idea with a reason, one pending review and one hidden (both by Noor, seen only by her), and
// fb_bikes where an edit races a status change. Voting is per household with 10 open votes: House 214 has used 3
// (one by Karim), so Noor has 7 left and sees "Someone in your household already voted" on fb_library. Polls: open
// single choice, open multiple choice (max 2, no vote change), closed with results, and one the mock closes just
// before the vote arrives. Surveys in every status, one outside Noor's audience.

export type IdeaStatus = "open" | "under_review" | "planned" | "in_progress" | "done" | "declined" | "merged" | "withdrawn";

export const feedbackSettingsSeed: Record<string, { voteType: "up_only" | "up_down"; unit: "person" | "household"; maxOpenVotes: number | null; allowVoteChange: boolean; allowSelfVote: boolean; closeOnStatuses: IdeaStatus[]; moderation: { ideas: "post_then_review" | "review_first"; comments: "post_then_review" | "review_first" }; categories: string[] }> = {
  camp_alder: {
    voteType: "up_only",
    unit: "household",
    maxOpenVotes: 10,
    allowVoteChange: true,
    allowSelfVote: false,
    closeOnStatuses: ["planned", "in_progress", "done", "declined", "merged"],
    moderation: { ideas: "post_then_review", comments: "post_then_review" },
    categories: ["Facilities", "Events", "Safety", "Children", "Environment", "Other"],
  },
  camp_birch: {
    voteType: "up_down",
    unit: "person",
    maxOpenVotes: null,
    allowVoteChange: true,
    allowSelfVote: true,
    closeOnStatuses: ["done", "declined", "merged"],
    moderation: { ideas: "review_first", comments: "post_then_review" },
    categories: [],
  },
};

export type IdeaSeed = {
  id: string;
  campId: string;
  title: string;
  description: string;
  category?: string;
  status: IdeaStatus;
  authorId: string;
  d: number;
  editedD?: number;
  moderation?: "published" | "pending_review" | "hidden";
  hiddenReason?: string;
  mergedInto?: string;
  /** Other voters' households (counted, never shown). */
  extraVotes: number;
  updates?: { status: IdeaStatus; comment: string; actorName: string; roleLabel: string; d: number }[];
  /** The mock changes the status to this just before the author's first edit lands (409 not_editable). */
  raceStatusOnEdit?: IdeaStatus;
};

const GENERIC: [string, string, string][] = [
  ["Weekly farmers' market at the clubhouse", "Local growers could sell fruit and vegetables on Saturday mornings in the clubhouse car park.", "Events"],
  ["Speed bumps on Palm Avenue", "Cars drive fast past the school bus stop in the mornings. Two speed bumps would slow them down.", "Safety"],
  ["Recycling bins for glass", "There is no glass recycling in camp. A bin next to the clubhouse would help.", "Environment"],
  ["Outdoor gym equipment", "A few pull-up bars and benches near the running track would get a lot of use.", "Facilities"],
  ["Monthly movie night for teens", "Teenagers would enjoy a film night with their own choice of films.", "Children"],
  ["Book swap shelf", "A small shelf in the clubhouse where residents leave and take books.", "Other"],
  ["Water fountains on the running track", "It gets very hot. Drinking fountains every 500 m would help runners.", "Facilities"],
  ["Community vegetable garden", "Raised beds that households can rent for a season.", "Environment"],
  ["Longer pool hours in summer", "Open the family pool until 22:00 from June to August.", "Facilities"],
  ["First-aid course for parents", "A Saturday course run by a certified trainer, with a certificate.", "Safety"],
  ["Board games evening", "Monthly games night in the clubhouse with games for all ages.", "Events"],
  ["Covered bike parking at the school stop", "Children who cycle to the bus have nowhere shaded to leave their bikes.", "Children"],
  ["Solar lights on the beach path", "The path to the beach is dark after sunset.", "Safety"],
  ["Composting for garden waste", "A shared compost area for grass and hedge cuttings.", "Environment"],
  ["Yoga on the lawn", "Free sunrise yoga on Fridays led by a resident instructor.", "Events"],
  ["Lost and found box at the gate", "A box at the security gate for things found around camp.", "Other"],
  ["Dog waste bins", "More dog waste bins along the main walking loop.", "Environment"],
  ["Holiday craft workshop for children", "A craft morning during the school holidays.", "Children"],
  ["Tennis court booking online", "Let us book the tennis court in the app like other facilities.", "Facilities"],
  ["Welcome walk for new families", "A monthly walk that shows new families around camp.", "Events"],
];

const GENERIC_STATUS: IdeaStatus[] = ["open", "open", "under_review", "open", "planned", "open", "in_progress", "open", "open", "done", "open", "under_review", "open", "open", "open", "done", "open", "open", "planned", "open"];
const AUTHORS = ["u_priya", "u_fatima", "u_marta", "u_lucas", "u_daniel", "u_grace", "u_arjun", "u_kwame", "u_yusuf", "u_samir"];

export const ideaSeeds: IdeaSeed[] = [
  {
    id: "fb_shade",
    campId: "camp_alder",
    title: "Shade sails over the playground",
    description: "The playground slides and swings get too hot to touch after 10:00. Shade sails over the main play area would let children play safely through the day. Other camps nearby have them and they last for years.",
    category: "Children",
    status: "under_review",
    authorId: "u_marta",
    d: -30,
    extraVotes: 41,
    updates: [{ status: "under_review", comment: "Thanks, everyone. We've asked two suppliers for quotes and will share them at the next residents' meeting.", actorName: "Aiko Tanaka", roleLabel: "Camp admin", d: -12 }],
  },
  {
    id: "fb_shade_2",
    campId: "camp_alder",
    title: "More shade at the playground",
    description: "Please add shade to the playground. It's too hot for the children in the afternoon.",
    category: "Children",
    status: "merged",
    authorId: "u_grace",
    d: -22,
    mergedInto: "fb_shade",
    extraVotes: 0,
    updates: [{ status: "merged", comment: "This is the same as 'Shade sails over the playground', so we merged them. Your votes moved there.", actorName: "Aiko Tanaka", roleLabel: "Camp admin", d: -20 }],
  },
  { id: "fb_noor", campId: "camp_alder", title: "Evening bus for after-school clubs", description: "Children in after-school clubs miss the 15:00 bus. A second bus at 17:00 on club days would save many parents a drive.", category: "Children", status: "open", authorId: "u_noor", d: -6, editedD: -5, extraVotes: 18 },
  { id: "fb_bikes", campId: "camp_alder", title: "Bike racks at the clubhouse", description: "There's nowhere to lock a bike at the clubhouse. Four or five racks by the entrance would be enough.", category: "Facilities", status: "open", authorId: "u_noor", d: -3, extraVotes: 4, raceStatusOnEdit: "planned" },
  { id: "fb_pending", campId: "camp_alder", title: "Quiet hours on Friday mornings", description: "Could we agree on no construction or landscaping noise before 10:00 on Fridays?", category: "Other", status: "open", authorId: "u_noor", d: 0, moderation: "pending_review", extraVotes: 0 },
  { id: "fb_hidden", campId: "camp_alder", title: "Ban the neighbours' parties", description: "House 118 is always loud at weekends.", category: "Other", status: "open", authorId: "u_noor", d: -15, moderation: "hidden", hiddenReason: "It names a household. Please describe the issue without naming anyone.", extraVotes: 0 },
  {
    id: "fb_library",
    campId: "camp_alder",
    title: "Children's library corner",
    description: "A small reading corner in the clubhouse with donated children's books, open when the clubhouse is open.",
    category: "Children",
    status: "open",
    authorId: "u_priya",
    d: -18,
    extraVotes: 22,
  },
  {
    id: "fb_padel",
    campId: "camp_alder",
    title: "Padel court next to the tennis court",
    description: "Padel is very popular. The empty plot by the tennis court would fit one court.",
    category: "Facilities",
    status: "declined",
    authorId: "u_daniel",
    d: -60,
    extraVotes: 15,
    updates: [{ status: "declined", comment: "The plot is reserved for the new water tank in the camp plan, so we can't build a court there. We'll look again when the plan is reviewed next year.", actorName: "Aiko Tanaka", roleLabel: "Camp admin", d: -40 }],
  },
  {
    id: "fb_planned",
    campId: "camp_alder",
    title: "Benches along the beach path",
    description: "Older residents would walk to the beach more often if there were places to rest.",
    category: "Facilities",
    status: "planned",
    authorId: "u_fatima",
    d: -45,
    extraVotes: 33,
    updates: [{ status: "planned", comment: "Approved in the facilities budget. Six benches will be installed next month.", actorName: "Hana Saleh", roleLabel: "Maintenance coordinator", d: -10 }],
  },
  ...GENERIC.map<IdeaSeed>(([title, description, category], i) => ({
    id: `fb_g${i + 1}`,
    campId: "camp_alder",
    title,
    description,
    category,
    status: GENERIC_STATUS[i]!,
    authorId: AUTHORS[i % AUTHORS.length]!,
    d: -2 - i * 3,
    extraVotes: (i * 7) % 29,
  })),
];

/** House-level votes already cast (the household unit counts each house once). */
export const voteSeeds: { ideaId: string; personId: string; householdId: string; value: "up" | "down" }[] = [
  { ideaId: "fb_shade", personId: "u_noor", householdId: "hh_214", value: "up" },
  { ideaId: "fb_library", personId: "u_karim", householdId: "hh_214", value: "up" },
  { ideaId: "fb_g1", personId: "u_noor", householdId: "hh_214", value: "up" },
  { ideaId: "fb_planned", personId: "u_noor", householdId: "hh_214", value: "up" },
];

export const ideaCommentSeeds: { id: string; ideaId: string; parentId?: string; authorId: string; body: string; d: number; edited?: boolean; deleted?: boolean; moderation?: "published" | "pending_review" | "hidden" }[] = [
  { id: "fc_1", ideaId: "fb_noor", authorId: "u_grace", body: "Yes please. Our son does football until 16:30 twice a week.", d: -5 },
  { id: "fc_2", ideaId: "fb_noor", parentId: "fc_1", authorId: "u_noor", body: "Same for us on Tuesdays and Thursdays. I'll ask the school for numbers.", d: -5, edited: true },
  { id: "fc_3", ideaId: "fb_noor", authorId: "u_lucas", body: "I can check whether Bus 2 is free at that time.", d: -4 },
  { id: "fc_4", ideaId: "fb_noor", parentId: "fc_3", authorId: "u_priya", body: "Removed", d: -4, deleted: true },
  { id: "fc_5", ideaId: "fb_noor", parentId: "fc_3", authorId: "u_noor", body: "Thank you, Lucas.", d: -3 },
  { id: "fc_6", ideaId: "fb_noor", authorId: "u_arjun", body: "This is a waste of money, nobody needs it.", d: -2, moderation: "hidden" },
  { id: "fc_7", ideaId: "fb_shade", authorId: "u_noor", body: "Could the sails be in camp colours?", d: -8 },
  { id: "fc_8", ideaId: "fb_shade", authorId: "u_fatima", body: "Whatever is cheapest to maintain gets my vote.", d: -7 },
];

export type PollSeed = { id: string; campId: string; question: string; options: { id: string; label: string; votes: number }[]; multiple: boolean; maxChoices?: number; anonymous: boolean; allowVoteChange: boolean; resultsVisibility: "always" | "after_vote" | "after_close"; opensD: number; closesD: number; closed?: boolean; closeBeforeVote?: boolean };

export const pollSeeds: PollSeed[] = [
  { id: "fp_bbq", campId: "camp_alder", question: "Which evening suits the end-of-term barbecue?", options: [{ id: "thu", label: "Thursday", votes: 14 }, { id: "fri", label: "Friday", votes: 31 }, { id: "sat", label: "Saturday", votes: 22 }], multiple: false, anonymous: true, allowVoteChange: true, resultsVisibility: "after_vote", opensD: -4, closesD: 5 },
  { id: "fp_classes", campId: "camp_alder", question: "Which classes should the clubhouse add? Pick up to two.", options: [{ id: "yoga", label: "Yoga", votes: 18 }, { id: "art", label: "Art for children", votes: 25 }, { id: "arabic", label: "Arabic for beginners", votes: 20 }, { id: "chess", label: "Chess club", votes: 9 }], multiple: true, maxChoices: 2, anonymous: false, allowVoteChange: false, resultsVisibility: "after_vote", opensD: -2, closesD: 9 },
  { id: "fp_race", campId: "camp_alder", question: "Should the gym open at 05:30 on weekdays?", options: [{ id: "yes", label: "Yes", votes: 12 }, { id: "no", label: "No, 06:00 is fine", votes: 10 }], multiple: false, anonymous: true, allowVoteChange: true, resultsVisibility: "after_vote", opensD: -1, closesD: 1, closeBeforeVote: true },
  { id: "fp_scheduled", campId: "camp_alder", question: "Which film should the outdoor cinema show next month?", options: [{ id: "a", label: "An animated family film", votes: 0 }, { id: "b", label: "A classic musical", votes: 0 }, { id: "c", label: "A nature documentary", votes: 0 }], multiple: false, anonymous: true, allowVoteChange: true, resultsVisibility: "after_close", opensD: 2, closesD: 12 },
  { id: "fp_closed", campId: "camp_alder", question: "Should the main gate close at midnight?", options: [{ id: "yes", label: "Yes", votes: 48 }, { id: "no", label: "No", votes: 19 }], multiple: false, anonymous: true, allowVoteChange: false, resultsVisibility: "always", opensD: -30, closesD: -16, closed: true },
];

export type SurveyQuestionSeed = { id: string; type: "single" | "multiple" | "scale" | "text"; prompt: string; required: boolean; options?: { id: string; label: string }[]; maxChoices?: number; scale?: "1-5" | "0-10"; scaleLabels?: [string, string] };

export type SurveySeed = {
  id: string;
  campId: string;
  title: string;
  intro: string;
  anonymous: boolean;
  audience: { kind: "all" } | { kind: "committee"; committeeId: string; label: string };
  opensD: number;
  closesD: number;
  status: "draft" | "open" | "closed";
  estimatedMinutes: number;
  questions: SurveyQuestionSeed[];
  respondedBy?: string[];
  /** Responses from residents the mock doesn't model individually (FBK-04 counts and results). */
  extraResponses?: number;
  /** The mock closes the survey just before the first response arrives (409 survey_closed). */
  closeOnSubmit?: boolean;
};

const SATISFACTION: SurveyQuestionSeed[] = [
  { id: "q1", type: "scale", prompt: "Overall, how satisfied are you with life in camp?", required: true, scale: "1-5", scaleLabels: ["Not at all satisfied", "Very satisfied"] },
  { id: "q2", type: "single", prompt: "How long have you lived in camp?", required: true, options: [{ id: "lt1", label: "Less than a year" }, { id: "1to3", label: "1 to 3 years" }, { id: "gt3", label: "More than 3 years" }] },
  { id: "q3", type: "multiple", prompt: "Which services do you use most? Pick up to three.", required: true, maxChoices: 3, options: [{ id: "bus", label: "School bus" }, { id: "pool", label: "Pool" }, { id: "gym", label: "Gym" }, { id: "events", label: "Camp events" }, { id: "maint", label: "Maintenance requests" }] },
  { id: "q4", type: "scale", prompt: "How likely are you to recommend the camp to a colleague?", required: true, scale: "0-10", scaleLabels: ["Not likely", "Very likely"] },
  { id: "q5", type: "single", prompt: "How quickly are maintenance requests fixed?", required: false, options: [{ id: "fast", label: "Usually within a day" }, { id: "ok", label: "Within a week" }, { id: "slow", label: "It often takes longer" }, { id: "na", label: "I haven't made a request" }] },
  { id: "q6", type: "scale", prompt: "How safe do you feel walking in camp after dark?", required: true, scale: "1-5", scaleLabels: ["Not safe", "Very safe"] },
  { id: "q7", type: "text", prompt: "What is one thing we should improve?", required: false },
  { id: "q8", type: "text", prompt: "Anything else you'd like to tell the camp team?", required: false },
];

export const surveySeeds: SurveySeed[] = [
  { id: "fs_satisfaction", campId: "camp_alder", title: "Resident satisfaction survey 2026", intro: "Help us plan next year. The survey takes about 4 minutes and every answer is read by the camp team.", anonymous: true, audience: { kind: "all" }, opensD: -3, closesD: 11, status: "open", estimatedMinutes: 4, questions: SATISFACTION, extraResponses: 42 },
  {
    id: "fs_events",
    campId: "camp_alder",
    title: "Events feedback: Spring fair",
    intro: "Tell the social committee how the Spring fair went.",
    anonymous: false,
    audience: { kind: "all" },
    opensD: -5,
    closesD: 6,
    status: "open",
    estimatedMinutes: 2,
    questions: [
      { id: "e1", type: "scale", prompt: "How much did you enjoy the fair?", required: true, scale: "1-5", scaleLabels: ["Not at all", "A lot"] },
      { id: "e2", type: "multiple", prompt: "Which parts did you visit?", required: false, options: [{ id: "food", label: "Food stalls" }, { id: "games", label: "Children's games" }, { id: "music", label: "Live music" }] },
      { id: "e3", type: "text", prompt: "What should we change next time?", required: false },
    ],
  },
  { id: "fs_bus", campId: "camp_alder", title: "School bus survey", intro: "Quick check on the new bus timetable.", anonymous: true, audience: { kind: "all" }, opensD: -20, closesD: 4, status: "open", estimatedMinutes: 1, questions: [{ id: "b1", type: "scale", prompt: "How well does the new timetable work for you?", required: true, scale: "1-5", scaleLabels: ["Badly", "Very well"] }], respondedBy: ["u_noor"], extraResponses: 2 },
  { id: "fs_gym", campId: "camp_alder", title: "Gym equipment survey", intro: "Which equipment should we replace first?", anonymous: true, audience: { kind: "all" }, opensD: -2, closesD: 1, status: "open", estimatedMinutes: 1, questions: [{ id: "g1", type: "single", prompt: "Replace first:", required: true, options: [{ id: "tread", label: "Treadmills" }, { id: "bikes", label: "Bikes" }, { id: "weights", label: "Free weights" }] }], closeOnSubmit: true },
  { id: "fs_old", campId: "camp_alder", title: "Ramadan timings survey", intro: "Closed.", anonymous: true, audience: { kind: "all" }, opensD: -90, closesD: -70, status: "closed", estimatedMinutes: 2, questions: [{ id: "o1", type: "text", prompt: "Comments", required: false }] },
  {
    id: "fs_draft",
    campId: "camp_alder",
    title: "Pool and gym opening hours",
    intro: "We're reviewing opening hours for next term. Tell us when you use the pool and gym.",
    anonymous: true,
    audience: { kind: "all" },
    opensD: 3,
    closesD: 17,
    status: "draft",
    estimatedMinutes: 2,
    questions: [
      { id: "d1", type: "single", prompt: "How often do you use the pool?", required: true, options: [{ id: "weekly", label: "Every week" }, { id: "monthly", label: "A few times a month" }, { id: "never", label: "Rarely or never" }] },
      { id: "d2", type: "multiple", prompt: "When would you like the gym to open?", required: true, maxChoices: 2, options: [{ id: "early", label: "Before 06:00" }, { id: "late", label: "After 22:00" }, { id: "fri", label: "Friday mornings" }] },
      { id: "d3", type: "scale", prompt: "How happy are you with the current hours?", required: true, scale: "1-5", scaleLabels: ["Unhappy", "Very happy"] },
      { id: "d4", type: "scale", prompt: "How crowded is the gym at your usual time?", required: false, scale: "0-10", scaleLabels: ["Empty", "Packed"] },
      { id: "d5", type: "text", prompt: "Anything else about opening hours?", required: false },
    ],
  },
  { id: "fs_children", campId: "camp_alder", title: "Children's committee volunteers survey", intro: "For Children's committee members only.", anonymous: false, audience: { kind: "committee", committeeId: "cmt_children", label: "Children's committee" }, opensD: -1, closesD: 10, status: "open", estimatedMinutes: 2, questions: [{ id: "c1", type: "text", prompt: "Which weekends can you help?", required: true }] },
];
