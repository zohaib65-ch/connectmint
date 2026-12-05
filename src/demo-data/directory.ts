// Directory seed. Profile details for people in src/demo-data/people.ts (keyed by person id), plus
// directory-only neighbours and households so Alder Grove has 30 opted-in adults over 20 houses.
// Contact details are fictional: emails on example domains, phone numbers in reserved drama ranges (555, 7700 900).

import type { VisibleField } from "@/lib/api/domains/privacy/types";
import type { MembershipStatus } from "@/lib/api/domains/directory/types";

export type DirectoryProfile = {
  bio?: string;
  phone?: string;
  memberSince: string;
  /** Accepts introduction requests (default true). */
  introductions?: boolean;
  /** "Who can invite me" is nobody (DIRECTORY-8). */
  invitesOff?: boolean;
};

export const profiles: Record<string, DirectoryProfile> = {
  u_noor: {
    bio: "Moved here from Amman in 2023. I run most mornings before the school bus and I'm always happy to swap recipes.",
    phone: "+971 55 555 0142",
    memberSince: "2023-08-20",
  },
  u_karim: {
    bio: "Civil engineer, weekend padel player and Thursday bus volunteer.",
    phone: "+971 55 555 0143",
    memberSince: "2023-08-20",
  },
  u_daniel: {
    bio: "Chair of the Social committee. Ask me about the spring fair, five-a-side on Fridays or anything to do with spreadsheets.",
    phone: "+971 55 555 0118",
    memberSince: "2022-01-09",
  },
  u_grace: { bio: "I organise the Morning runners. All paces welcome, we start at the north gate at 05:45.", memberSince: "2022-01-09" },
  u_priya: { bio: "Book circle host and yoga teacher. New to the camp? Come and say hello.", memberSince: "2021-10-02" },
  u_arjun: { memberSince: "2021-10-02" },
  u_fatima: {
    bio: "Finance officer for the camp committees. I prefer to be introduced before a chat.",
    memberSince: "2020-05-14",
  },
  u_marta: { bio: "Children's committee chair. Painter, baker and mum of one.", memberSince: "2024-02-11" },
  u_lucas: {
    bio: "Bus duty coordinator. If your child's seat or stop changes, I'm the one to tell.",
    memberSince: "2023-09-01",
    invitesOff: false,
  },
  u_aiko: { bio: "Camp admin. Photographer in my spare time.", phone: "+971 55 555 0190", memberSince: "2019-11-30" },
  u_samir: { bio: "Social coordinator. Film nights on the first Saturday of every month.", memberSince: "2019-11-30" },
  u_kwame: { bio: "Children's coordinator and homework club volunteer.", memberSince: "2022-06-18" },
  u_eleanor: { bio: "Camp admin at Birch Hollow.", phone: "+44 7700 900412", memberSince: "2021-03-01" },
  u_tom: { bio: "Garden club chair. Spare courgettes most of the summer.", memberSince: "2021-03-01" },
  u_ama: { bio: "Allotment swaps organiser.", memberSince: "2024-04-22" },
};

/** Who has blocked whom (by → target). The viewer sees Message disabled with a reason. */
export const blocks: { by: string; target: string }[] = [{ by: "x_viktor", target: "u_noor" }];

/** Introductions already in the system. `decidedDaysAgo` sets the 30-day cooldown after a decline. */
export const seededIntroductions: { from: string; to: string; status: "pending" | "declined"; decidedDaysAgo?: number }[] = [
  { from: "u_noor", to: "u_kwame", status: "pending" },
  { from: "u_noor", to: "x_hassan", status: "declined", decidedDaysAgo: 9 },
];

/** Membership requests and invitations to groups and committees (DIR-03 viewer status). */
export const seededGroupStatus: { personId: string; type: "group" | "committee"; id: string; status: "pending" | "invited" }[] = [
  { personId: "u_noor", type: "group", id: "grp_book", status: "pending" },
  { personId: "u_noor", type: "committee", id: "cmt_welcome", status: "invited" },
];

export const groupDescriptions: Record<string, string> = {
  cmt_social: "Plans the spring fair, film nights and community dinners.",
  cmt_children: "Activities, safety and events for the camp's children.",
  cmt_welcome: "Welcomes new households and helps them settle in.",
  cmt_birch_garden: "Looks after the shared beds and the autumn bulb planting.",
  grp_runners: "Easy 5 km loops before the heat. All paces welcome.",
  grp_book: "One book a month, discussed over coffee on the last Sunday.",
  grp_parents: "Homework tips, class news and playdates for Grade 4 families.",
  grp_allotment: "Swap seedlings, tools and surplus vegetables.",
};

/** Households added for the directory demo (Alder Grove), with natural-sort house numbers. */
export const extraHouseholds: { id: string; houseNumber: string; status: MembershipStatus; memberSince: string }[] = [
  { id: "hh_002", houseNumber: "2", status: "active", memberSince: "2020-02-03" },
  { id: "hh_010", houseNumber: "10", status: "active", memberSince: "2022-09-12" },
  { id: "hh_12b", houseNumber: "12-B", status: "active", memberSince: "2021-06-28" },
  { id: "hh_017", houseNumber: "17", status: "active", memberSince: "2020-11-15" },
  { id: "hh_033", houseNumber: "33", status: "active", memberSince: "2024-01-08" },
  { id: "hh_058", houseNumber: "58", status: "active", memberSince: "2023-03-19" },
  { id: "hh_064", houseNumber: "64", status: "moving_out", memberSince: "2019-07-01" },
  { id: "hh_101", houseNumber: "101", status: "active", memberSince: "2022-04-04" },
  { id: "hh_132", houseNumber: "132", status: "active", memberSince: "2021-12-01" },
  { id: "hh_187", houseNumber: "187", status: "active", memberSince: "2023-10-22" },
  { id: "hh_240", houseNumber: "240", status: "active", memberSince: "2024-05-30" },
  { id: "hh_275", houseNumber: "275", status: "pending_verification", memberSince: "2026-11-02" },
];

export type ExtraPerson = {
  id: string;
  name: string;
  householdId: string;
  listed: boolean;
  /** A teenager with their own account: never listed, never a message or invite target. */
  minor?: boolean;
  email: string;
  fields: VisibleField[];
  messageAudience: "everyone" | "groups" | "admins";
  interests: string[];
  profile: DirectoryProfile;
};

const every: VisibleField[] = ["photo", "houseNumber", "phone", "email", "bio", "interests"];
const basic: VisibleField[] = ["houseNumber", "bio", "interests"];

export const extraPeople: ExtraPerson[] = [
  {
    id: "x_yusuf",
    name: "Yusuf Karimi",
    householdId: "hh_002",
    listed: true,
    email: "yusuf.karimi@alder.example",
    fields: every,
    messageAudience: "everyone",
    interests: ["int_cycling", "int_desert_trips", "int_photography"],
    profile: { bio: "Desert cycling most Fridays. Happy to lend a bike pump.", phone: "+971 55 555 0102", memberSince: "2020-02-03" },
  },
  {
    id: "x_leila",
    name: "Leila Karimi",
    householdId: "hh_002",
    listed: true,
    email: "leila.karimi@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_languages", "int_cooking"],
    profile: { bio: "I teach Farsi and Arabic conversation on Tuesday evenings.", memberSince: "2020-02-03" },
  },
  {
    id: "x_hannah",
    name: "Hannah Becker",
    householdId: "hh_010",
    listed: true,
    email: "hannah.becker@alder.example",
    fields: ["houseNumber", "email", "interests"],
    messageAudience: "everyone",
    interests: ["int_swimming", "int_baking"],
    profile: { memberSince: "2022-09-12" },
  },
  {
    id: "x_matteo",
    name: "Matteo Rossi",
    householdId: "hh_010",
    listed: true,
    email: "matteo.rossi@alder.example",
    fields: basic,
    messageAudience: "groups",
    interests: ["int_football", "int_cooking", "int_community_dinners"],
    profile: { bio: "Pizza oven on the terrace. Ask about the next community dinner.", memberSince: "2022-09-12" },
  },
  {
    id: "x_wei",
    name: "Chen Wei",
    householdId: "hh_12b",
    listed: true,
    email: "chen.wei@alder.example",
    fields: every,
    messageAudience: "everyone",
    interests: ["int_tech_help", "int_birdwatching"],
    profile: {
      bio: "Software developer. I help neighbours with routers and printers.",
      phone: "+971 55 555 0112",
      memberSince: "2021-06-28",
    },
  },
  {
    id: "x_meilin",
    name: "Mei Lin Chen",
    householdId: "hh_12b",
    listed: true,
    email: "meilin.chen@alder.example",
    fields: ["houseNumber"],
    messageAudience: "everyone",
    interests: [],
    profile: { memberSince: "2021-06-28" },
  },
  {
    id: "x_jun",
    name: "Jun Chen",
    householdId: "hh_12b",
    listed: true,
    minor: true,
    email: "jun.chen@alder.example",
    fields: ["houseNumber", "bio"],
    messageAudience: "everyone",
    interests: ["int_football"],
    profile: { bio: "Football and robotics.", memberSince: "2021-06-28" },
  },
  {
    id: "x_ibrahim",
    name: "Ibrahim Saleh",
    householdId: "hh_017",
    listed: false,
    email: "ibrahim.saleh@alder.example",
    fields: [],
    messageAudience: "admins",
    interests: ["int_gardening"],
    profile: { bio: "Retired pilot.", phone: "+971 55 555 0117", memberSince: "2020-11-15" },
  },
  {
    id: "x_sofia",
    name: "Sofia Russo",
    householdId: "hh_033",
    listed: true,
    email: "sofia.russo@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_yoga", "int_painting", "int_music"],
    profile: { bio: "Cellist. I'm not joining new groups for now, but say hello.", memberSince: "2024-01-08", invitesOff: true },
  },
  {
    id: "x_hassan",
    name: "Hassan Rahimi",
    householdId: "hh_058",
    listed: true,
    email: "hassan.rahimi@alder.example",
    fields: basic,
    messageAudience: "groups",
    interests: ["int_padel", "int_volunteering"],
    profile: { bio: "Volunteer first-aider at camp events.", memberSince: "2023-03-19" },
  },
  {
    id: "x_zainab",
    name: "Zainab Rahimi",
    householdId: "hh_058",
    listed: true,
    email: "zainab.rahimi@alder.example",
    fields: ["houseNumber", "interests"],
    messageAudience: "everyone",
    interests: ["int_playdates", "int_parenting_talks"],
    profile: { memberSince: "2023-03-19" },
  },
  {
    id: "x_oliver",
    name: "Oliver Grant",
    householdId: "hh_064",
    listed: true,
    email: "oliver.grant@alder.example",
    fields: every,
    messageAudience: "everyone",
    interests: ["int_film_nights", "int_running"],
    profile: { bio: "Moving back to Leeds in December. Giving away a barbecue.", phone: "+971 55 555 0164", memberSince: "2019-07-01" },
  },
  {
    id: "x_emma",
    name: "Emma Grant",
    householdId: "hh_064",
    listed: true,
    email: "emma.grant@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_book_club", "int_gardening"],
    profile: { bio: "Book circle regular until we move.", memberSince: "2019-07-01" },
  },
  {
    id: "x_viktor",
    name: "Viktor Petrov",
    householdId: "hh_101",
    listed: true,
    email: "viktor.petrov@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_cycling"],
    profile: { bio: "Road cyclist.", memberSince: "2022-04-04" },
  },
  {
    id: "x_amara",
    name: "Amara Nwosu",
    householdId: "hh_132",
    listed: true,
    email: "amara.nwosu@alder.example",
    fields: basic,
    messageAudience: "admins",
    interests: ["int_photography", "int_desert_trips"],
    profile: { bio: "Landscape photographer.", memberSince: "2021-12-01", introductions: false },
  },
  {
    id: "x_diego",
    name: "Diego Morales",
    householdId: "hh_187",
    listed: true,
    email: "diego.morales@alder.example",
    fields: every,
    messageAudience: "everyone",
    interests: ["int_football", "int_music"],
    profile: { bio: "Guitar lessons for beginners, any age.", phone: "+971 55 555 0187", memberSince: "2023-10-22" },
  },
  {
    id: "x_lucia",
    name: "Lucia Morales",
    householdId: "hh_187",
    listed: true,
    email: "lucia.morales@alder.example",
    fields: ["houseNumber", "bio"],
    messageAudience: "everyone",
    interests: [],
    profile: { bio: "Pastry chef. Birthday cakes to order.", memberSince: "2023-10-22" },
  },
  {
    id: "x_kavya",
    name: "Kavya Reddy",
    householdId: "hh_240",
    listed: true,
    email: "kavya.reddy@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_yoga", "int_languages", "int_school_runs"],
    profile: { bio: "Shares school runs with House 221.", memberSince: "2024-05-30" },
  },
  {
    id: "x_rohan",
    name: "Rohan Reddy",
    householdId: "hh_240",
    listed: true,
    email: "rohan.reddy@alder.example",
    fields: ["houseNumber"],
    messageAudience: "everyone",
    interests: [],
    profile: { memberSince: "2024-05-30" },
  },
  {
    id: "x_tariq",
    name: "Tariq Aziz",
    householdId: "hh_275",
    listed: true,
    email: "tariq.aziz@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_padel"],
    profile: { bio: "Just arrived from Lahore.", memberSince: "2026-11-02" },
  },
  {
    id: "x_salma",
    name: "Salma Aziz",
    householdId: "hh_275",
    listed: true,
    email: "salma.aziz@alder.example",
    fields: basic,
    messageAudience: "everyone",
    interests: ["int_cooking", "int_community_dinners"],
    profile: { bio: "Looking forward to meeting everyone.", memberSince: "2026-11-02" },
  },
];
