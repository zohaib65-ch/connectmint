// Seed for My Account: profile extras, mutes, correction requests and signed-in devices.
// Times are offsets from "now" so the data stays fresh whenever the demo is reset.

import type { CorrectionField, CorrectionStatus, MuteTargetType, NotificationCategoryKey } from "@/lib/api/domains/account/types";

export const profileSeed: Record<string, { phone?: string; bio?: string }> = {
  u_noor: { phone: "+971 50 314 2286", bio: "Architect, early riser and keen baker. Happy to swap sourdough starter with neighbours." },
  u_daniel: { phone: "+971 55 902 1174", bio: "Chair of the Social committee. Ask me about the winter fair." },
  u_priya: { bio: "Data analyst. Usually at the padel courts on Friday mornings." },
  u_aiko: { phone: "+971 52 448 0931" },
  u_eleanor: { phone: "+44 7700 900 318", bio: "Gardener and Birch Hollow's camp admin." },
};

export const categoryLabels: Record<NotificationCategoryKey, string> = {
  announcements: "Announcements and notices",
  urgent: "Urgent and safety",
  events: "Events",
  messages: "Messages",
  groups: "Groups",
  wall: "Social wall",
  committees: "Committees",
  bus: "Bus duty",
  facilities: "Facilities",
  school: "School",
  maintenance: "Maintenance",
  finance: "Finance",
  home_connect: "HomeConnect",
};

export const MENTIONS_CATEGORIES: NotificationCategoryKey[] = ["messages", "groups", "wall"];

export const muteSeed: Record<string, { id: string; targetType: MuteTargetType; targetId: string; label: string; untilDays?: number }[]> = {
  u_noor: [
    { id: "mute_1", targetType: "group", targetId: "grp_padel", label: "Padel players group", untilDays: 6 },
    { id: "mute_2", targetType: "conversation", targetId: "conv_parents_g4", label: "Grade 4 parents chat" },
  ],
  u_daniel: [{ id: "mute_3", targetType: "event", targetId: "evt_quiz", label: "Quiz night" }],
};

export type SeedCorrection = {
  id: string;
  personId: string;
  field: CorrectionField;
  memberId?: string;
  requestedValue?: string;
  note?: string;
  status: CorrectionStatus;
  reason?: string;
  daysAgo: number;
  decidedDaysAgo?: number;
  /** Mock scenario: the admin decides this one just as the member tries to withdraw it (409 already_decided). */
  decideOnWithdraw?: boolean;
};

export const correctionSeed: SeedCorrection[] = [
  {
    id: "cor_1",
    personId: "u_noor",
    field: "phone",
    memberId: "u_karim",
    requestedValue: "+971 50 227 6610",
    status: "open",
    daysAgo: 2,
  },
  {
    id: "cor_2",
    personId: "u_noor",
    field: "adult_name",
    memberId: "u_noor",
    requestedValue: "Noor Haddad",
    status: "approved",
    daysAgo: 30,
    decidedDaysAgo: 28,
  },
  {
    id: "cor_3",
    personId: "u_noor",
    field: "house_number",
    requestedValue: "241",
    status: "rejected",
    reason: "The lease and gate records both show House 214, so we've kept it as it is.",
    daysAgo: 60,
    decidedDaysAgo: 57,
  },
  {
    id: "cor_4",
    personId: "u_noor",
    field: "other",
    note: "Our second parking bay is missing from the household record.",
    status: "open",
    daysAgo: 1,
    decideOnWithdraw: true,
  },
];

export const sessionSeed = [
  { id: "ses_laptop", device: "MacBook Air", browser: "Safari 19", location: "Dubai, UAE", minutesAgo: 0, current: true },
  { id: "ses_phone", device: "iPhone 16", browser: "ConnectMint app", location: "Dubai, UAE", minutesAgo: 95, current: false },
  {
    id: "ses_tablet",
    device: "Galaxy Tab S7",
    browser: "Chrome 128",
    location: "Abu Dhabi, UAE",
    minutesAgo: 60 * 24 * 41,
    current: false,
  },
];

/** Passwords that "appeared in a data breach" in the mock breach check. */
export const breachedPasswords = ["password1234", "qwertyuiop12", "123456789012", "iloveyou1234"];
