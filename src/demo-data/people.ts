// Seed: camps, households, people and the staging test accounts (docs/api-contract.md § Staging seed).
// Realistic, varied names. Children never appear outside the guardian-filtered children endpoint.

import { BRAND } from "@/lib/brand-colors";
import type { PlanKey } from "@/lib/entitlements/plans";
import type { RoleKey } from "@/lib/api/types";
import { businessPeople } from "./businesses";
import { householdPeople } from "./households";

export type SeedCamp = {
  id: string;
  slug: string;
  name: string;
  initials: string;
  brandColor: string;
  timeZone: string;
  currency: string;
  locale: string;
  plan: PlanKey;
  mapImageUrl: string;
  mapVersionDate: string;
};

export const camps: SeedCamp[] = [
  {
    id: "camp_alder",
    slug: "alder",
    name: "Stephanie",
    initials: "AG",
    brandColor: BRAND.royal,
    timeZone: "Asia/Dubai",
    currency: "AED",
    locale: "en-GB",
    plan: "plus",
    mapImageUrl: "/mock/maps/alder.svg",
    mapVersionDate: "2026-02-14",
  },
  {
    id: "camp_birch",
    slug: "birch",
    name: "Birch Hollow",
    initials: "BH",
    brandColor: BRAND.harbor,
    timeZone: "Europe/London",
    currency: "GBP",
    locale: "en-GB",
    plan: "plus",
    mapImageUrl: "/mock/maps/birch.svg",
    mapVersionDate: "2026-01-09",
  },
  // A new camp with no published map yet (MAP-01 empty state; ADM-09 PDF preview processing after publish).
  {
    id: "camp_cedar",
    slug: "cedar",
    name: "Cedar Reach",
    initials: "CR",
    brandColor: BRAND.royal,
    timeZone: "Asia/Muscat",
    currency: "OMR",
    locale: "en-GB",
    plan: "plus",
    mapImageUrl: "",
    mapVersionDate: "",
  },
  // Plan demo camps (decision D-063): Starter shows every Plus and Premium lock; Premium shows the Premium states.
  {
    id: "camp_dune",
    slug: "dune",
    name: "Dune Ridge",
    initials: "DR",
    brandColor: BRAND.royal,
    timeZone: "Asia/Riyadh",
    currency: "SAR",
    locale: "en-GB",
    plan: "starter",
    mapImageUrl: "",
    mapVersionDate: "",
  },
  {
    id: "camp_elm",
    slug: "elm",
    name: "Elm Crossing",
    initials: "EC",
    brandColor: BRAND.royal,
    timeZone: "Asia/Dubai",
    currency: "AED",
    locale: "en-GB",
    plan: "premium",
    mapImageUrl: "",
    mapVersionDate: "",
  },
  // Enterprise demo camps (consolidated report, ADM-24): one operator runs both.
  {
    id: "camp_fir",
    slug: "fir",
    name: "Fir Point",
    initials: "FP",
    brandColor: BRAND.royal,
    timeZone: "Asia/Dubai",
    currency: "AED",
    locale: "en-GB",
    plan: "enterprise",
    mapImageUrl: "",
    mapVersionDate: "",
  },
  {
    id: "camp_juniper",
    slug: "juniper",
    name: "Juniper Bay",
    initials: "JB",
    brandColor: BRAND.harbor,
    timeZone: "Asia/Dubai",
    currency: "AED",
    locale: "en-GB",
    plan: "enterprise",
    mapImageUrl: "",
    mapVersionDate: "",
  },
];

export type SeedChild = {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  grade: string;
  school: string;
  visibleToNeighbours: boolean;
};

export type SeedHousehold = {
  id: string;
  campId: string;
  houseNumber: string;
  name: string;
  adultIds: string[];
  children: SeedChild[];
  /** Bus programme decision this term. `eligible_undecided`: school-age children, no decision yet (BUS-02 only). */
  busStatus: "enrolled" | "eligible_undecided" | "declined" | "private" | "not_eligible";
  status: "active" | "pending_verification" | "inactive";
};

export const households: SeedHousehold[] = [
  {
    id: "hh_214",
    campId: "camp_alder",
    houseNumber: "214",
    name: "Haddad household",
    adultIds: ["u_noor", "u_karim"],
    children: [
      {
        id: "ch_layla",
        firstName: "Layla",
        lastName: "Haddad",
        age: 9,
        grade: "Grade 4",
        school: "Greenfield International School",
        visibleToNeighbours: true,
      },
      {
        id: "ch_omar",
        firstName: "Omar",
        lastName: "Haddad",
        age: 6,
        grade: "Grade 1",
        school: "Greenfield International School",
        visibleToNeighbours: false,
      },
    ],
    busStatus: "enrolled",
    status: "active",
  },
  {
    id: "hh_118",
    campId: "camp_alder",
    houseNumber: "118",
    name: "Okafor household",
    adultIds: ["u_daniel", "u_grace"],
    children: [
      {
        id: "ch_tobi",
        firstName: "Tobi",
        lastName: "Okafor",
        age: 11,
        grade: "Grade 6",
        school: "Greenfield International School",
        visibleToNeighbours: true,
      },
    ],
    busStatus: "enrolled",
    status: "active",
  },
  {
    id: "hh_305",
    campId: "camp_alder",
    houseNumber: "305",
    name: "Nair household",
    adultIds: ["u_priya", "u_arjun"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_042",
    campId: "camp_alder",
    houseNumber: "42",
    name: "Al Mansoori household",
    adultIds: ["u_fatima"],
    children: [
      {
        id: "ch_hamdan",
        firstName: "Hamdan",
        lastName: "Al Mansoori",
        age: 13,
        grade: "Grade 8",
        school: "Dunes Academy",
        visibleToNeighbours: true,
      },
    ],
    busStatus: "declined",
    status: "active",
  },
  {
    id: "hh_221",
    campId: "camp_alder",
    houseNumber: "221",
    name: "Kowalski household",
    adultIds: ["u_marta"],
    children: [
      {
        id: "ch_zofia",
        firstName: "Zofia",
        lastName: "Kowalski",
        age: 8,
        grade: "Grade 3",
        school: "Greenfield International School",
        visibleToNeighbours: true,
      },
    ],
    busStatus: "enrolled",
    status: "active",
  },
  {
    id: "hh_156",
    campId: "camp_alder",
    houseNumber: "156",
    name: "Fernandes household",
    adultIds: ["u_lucas"],
    children: [
      {
        id: "ch_ines",
        firstName: "Inês",
        lastName: "Fernandes",
        age: 10,
        grade: "Grade 5",
        school: "Greenfield International School",
        visibleToNeighbours: false,
      },
    ],
    busStatus: "enrolled",
    status: "active",
  },
  {
    id: "hh_090",
    campId: "camp_alder",
    houseNumber: "90",
    name: "Tanaka household",
    adultIds: ["u_aiko", "u_samir"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_310",
    campId: "camp_alder",
    houseNumber: "310",
    name: "Mensah household",
    adultIds: ["u_kwame", "u_yusuf"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_b12",
    campId: "camp_birch",
    houseNumber: "12",
    name: "Whitfield household",
    adultIds: ["u_eleanor", "u_tom"],
    children: [
      {
        id: "ch_freya",
        firstName: "Freya",
        lastName: "Whitfield",
        age: 7,
        grade: "Year 3",
        school: "Birch Hollow Primary",
        visibleToNeighbours: true,
      },
    ],
    busStatus: "enrolled",
    status: "active",
  },
  {
    id: "hh_b27",
    campId: "camp_birch",
    houseNumber: "27",
    name: "Osei household",
    adultIds: ["u_ama"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_c4",
    campId: "camp_cedar",
    houseNumber: "4",
    name: "Al Balushi household",
    adultIds: ["u_hamad"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_c9",
    campId: "camp_cedar",
    houseNumber: "9",
    name: "Al Habsi household",
    adultIds: ["u_layan"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  // Private transport this term: Bus duty is hidden from this household (BUS business rule 2).
  {
    id: "hh_340",
    campId: "camp_alder",
    houseNumber: "340",
    name: "Petrova household",
    adultIds: ["u_elena"],
    children: [
      {
        id: "ch_mila",
        firstName: "Mila",
        lastName: "Petrova",
        age: 8,
        grade: "Grade 3",
        school: "Greenfield International School",
        visibleToNeighbours: false,
      },
    ],
    busStatus: "private",
    status: "active",
  },
  { id: "hh_d2", campId: "camp_dune", houseNumber: "2", name: "Haddad household", adultIds: ["u_rania"], children: [], busStatus: "not_eligible", status: "active" },
  { id: "hh_d7", campId: "camp_dune", houseNumber: "7", name: "Nasser household", adultIds: ["u_basil"], children: [], busStatus: "not_eligible", status: "active" },
  { id: "hh_e3", campId: "camp_elm", houseNumber: "3", name: "Okafor household", adultIds: ["u_chidi"], children: [], busStatus: "not_eligible", status: "active" },
  { id: "hh_e11", campId: "camp_elm", houseNumber: "11", name: "Lindqvist household", adultIds: ["u_ingrid"], children: [], busStatus: "not_eligible", status: "active" },
  {
    id: "hh_330",
    campId: "camp_alder",
    houseNumber: "330",
    name: "Saadi household",
    adultIds: ["u_reem", "u_zara"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_331",
    campId: "camp_alder",
    houseNumber: "331",
    name: "Adeyemi household",
    adultIds: ["u_olu"],
    children: [],
    busStatus: "not_eligible",
    status: "active",
  },
  {
    id: "hh_332",
    campId: "camp_alder",
    houseNumber: "332",
    name: "Rossi household",
    adultIds: ["u_sofia_rossi", "u_marco_rossi"],
    children: [
      {
        id: "ch_giulia_rossi",
        firstName: "Giulia",
        lastName: "Rossi",
        age: 7,
        grade: "Grade 2",
        school: "Greenfield International School",
        visibleToNeighbours: true,
      },
    ],
    busStatus: "eligible_undecided",
    status: "active",
  },
  // Connect AI demo (batch 9): Elm Crossing households for the finance chair, the coordinator and a resident without HomeConnect.
  { id: "hh_e9", campId: "camp_elm", houseNumber: "9", name: "Wren household", adultIds: ["u_elm_tobias"], children: [], busStatus: "not_eligible", status: "active" },
  { id: "hh_e15", campId: "camp_elm", houseNumber: "15", name: "Sato household", adultIds: ["u_elm_lina"], children: [], busStatus: "not_eligible", status: "active" },
  { id: "hh_e21", campId: "camp_elm", houseNumber: "21", name: "Silva household", adultIds: ["u_elm_mateo"], children: [], busStatus: "not_eligible", status: "active" },
  // Batch 10: COO-01/02 scenario coordinator (Yasmin Saleh).
  { id: "hh_344", campId: "camp_alder", houseNumber: "344", name: "Saleh household", adultIds: ["u_yasmin"], children: [], busStatus: "not_eligible", status: "active" },
];

export type SeedPerson = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  /** Per-camp membership: roles, household and role scopes. */
  memberships: {
    campId: string;
    roles: RoleKey[];
    householdId?: string;
    committeeIds?: string[];
    coordinatorArea?: "social" | "children" | "bus" | "maintenance" | "moderation" | "facilities";
    /** With coordinatorArea "bus": the assistant coordinator (dashboard, roster, approvals and notices; no term, rules or route changes). */
    busAssistant?: boolean;
    /** Authorised bus personnel (role bus_personnel): the buses whose manifests and live status they run. */
    busIds?: string[];
    /** Resident whose adult verification is still pending (flags.isVerifiedAdult false). */
    unverified?: boolean;
    employerHouseholdIds?: string[];
    /** Committees where a chair granted `finance.request` (submit spending requests and reimbursements). */
    financeRequestCommitteeIds?: string[];
    /** Waiting for a camp admin to verify the household; absent means active. */
    status?: "pending_verification";
  }[];
  directoryVisible: boolean;
};

export const people: SeedPerson[] = [
  {
    id: "u_noor",
    name: "Noor Haddad",
    email: "noor.haddad@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian"], householdId: "hh_214" }],
  },
  {
    id: "u_karim",
    name: "Karim Haddad",
    email: "karim.haddad@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian", "bus_volunteer"], householdId: "hh_214" }],
  },
  {
    id: "u_daniel",
    name: "Daniel Okafor",
    email: "daniel.okafor@alder.example",
    directoryVisible: true,
    memberships: [
      {
        campId: "camp_alder",
        roles: ["resident", "guardian", "committee_chair", "finance_officer"],
        householdId: "hh_118",
        committeeIds: ["cmt_social"],
      },
    ],
  },
  {
    id: "u_grace",
    name: "Grace Okafor",
    email: "grace.okafor@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian", "bus_volunteer"], householdId: "hh_118" }],
  },
  {
    id: "u_priya",
    name: "Priya Nair",
    email: "priya.nair@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident"], householdId: "hh_305" }],
  },
  {
    id: "u_arjun",
    name: "Arjun Nair",
    email: "arjun.nair@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["resident"], householdId: "hh_305" }],
  },
  {
    id: "u_fatima",
    name: "Fatima Al Mansoori",
    email: "fatima.almansoori@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian", "finance_officer"], householdId: "hh_042" }],
  },
  {
    id: "u_marta",
    name: "Marta Kowalski",
    email: "marta.kowalski@alder.example",
    directoryVisible: true,
    memberships: [
      { campId: "camp_alder", roles: ["resident", "guardian", "committee_chair"], householdId: "hh_221", committeeIds: ["cmt_children"] },
    ],
  },
  {
    id: "u_lucas",
    name: "Lucas Fernandes",
    email: "lucas.fernandes@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian", "coordinator"], householdId: "hh_156", coordinatorArea: "bus" }],
  },
  {
    id: "u_aiko",
    name: "Aiko Tanaka",
    email: "stephanie@admin.com",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "camp_admin"], householdId: "hh_090" }],
  },
  {
    id: "u_samir",
    name: "Samir Tanaka",
    email: "samir.tanaka@alder.example",
    directoryVisible: true,
    memberships: [
      {
        campId: "camp_alder",
        roles: ["resident", "coordinator"],
        householdId: "hh_090",
        coordinatorArea: "social",
        financeRequestCommitteeIds: ["cmt_social"],
      },
    ],
  },
  {
    id: "u_leila",
    name: "Leila Rahimi",
    email: "leila.rahimi@example.com",
    directoryVisible: false,
    memberships: [],
  },
  {
    id: "u_yusuf",
    name: "Yusuf Rahman",
    email: "yusuf.rahman@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["resident"], householdId: "hh_310" }],
  },
  {
    id: "u_kwame",
    name: "Kwame Mensah",
    email: "kwame.mensah@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "coordinator"], householdId: "hh_310", coordinatorArea: "children" }],
  },
  {
    id: "u_rosa",
    name: "Rosa Dela Cruz",
    email: "rosa.delacruz@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["household_staff"], employerHouseholdIds: ["hh_214"] }],
  },
  {
    id: "u_ravi",
    name: "Ravi Menon",
    email: "ravi.menon@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["maintenance_crew"] }],
  },
  {
    id: "u_eleanor",
    name: "Eleanor Whitfield",
    email: "eleanor.whitfield@birch.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_birch", roles: ["resident", "guardian", "camp_admin"], householdId: "hh_b12" }],
  },
  {
    id: "u_tom",
    name: "Tom Whitfield",
    email: "tom.whitfield@birch.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_birch", roles: ["resident", "guardian", "bus_volunteer"], householdId: "hh_b12" }],
  },
  {
    id: "u_ama",
    name: "Ama Osei",
    email: "ama.osei@birch.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_birch", roles: ["resident"], householdId: "hh_b27" }],
  },
  {
    id: "u_hana",
    name: "Hana Yilmaz",
    email: "hana.yilmaz@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["coordinator"], coordinatorArea: "maintenance" }],
  },
  {
    id: "crw_omar",
    name: "Omar Farouk",
    email: "omar.farouk@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["maintenance_crew"] }],
  },
  {
    id: "u_mei",
    name: "Mei Lin",
    email: "mei.lin@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["resident"], householdId: "hh_310", unverified: true }],
  },
  {
    id: "u_maribel",
    name: "Maribel Santos",
    email: "maribel.santos@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["household_staff"], employerHouseholdIds: ["hh_214", "hh_305"] }],
  },
  {
    id: "u_joy",
    name: "Joy Mwangi",
    email: "joy.mwangi@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["household_staff"], employerHouseholdIds: [] }],
  },
  {
    // HomeConnect: her employment with House 214 ended (kept as history); she has no active employer now.
    id: "u_amira",
    name: "Amira Yusuf",
    email: "amira.yusuf@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["household_staff"], employerHouseholdIds: [] }],
  },
  {
    id: "u_divya",
    name: "Divya Pillai",
    email: "divya.pillai@elm.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_elm", roles: ["household_staff"], employerHouseholdIds: ["hh_e11"] }],
  },
  {
    id: "u_hamad",
    name: "Hamad Al Balushi",
    email: "hamad.albalushi@cedar.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_cedar", roles: ["resident", "camp_admin"], householdId: "hh_c4" }],
  },
  {
    id: "u_layan",
    name: "Layan Al Habsi",
    email: "layan.alhabsi@cedar.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_cedar", roles: ["resident"], householdId: "hh_c9" }],
  },
  {
    id: "u_rania",
    name: "Rania Haddad",
    email: "rania.haddad@dune.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_dune", roles: ["resident", "camp_admin"], householdId: "hh_d2" }],
  },
  {
    id: "u_basil",
    name: "Basil Nasser",
    email: "basil.nasser@dune.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_dune", roles: ["resident"], householdId: "hh_d7" }],
  },
  {
    id: "u_chidi",
    name: "Chidi Okafor",
    email: "chidi.okafor@elm.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_elm", roles: ["resident", "camp_admin"], householdId: "hh_e3" }],
  },
  {
    id: "u_ingrid",
    name: "Ingrid Lindqvist",
    email: "ingrid.lindqvist@elm.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_elm", roles: ["resident"], householdId: "hh_e11" }],
  },
  {
    id: "u_nadia",
    name: "Nadia Farouk",
    email: "nadia.farouk@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["coordinator"], coordinatorArea: "moderation" }],
  },
  {
    id: "u_tariq",
    name: "Tariq Mansour",
    email: "tariq.mansour@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["coordinator"], coordinatorArea: "facilities" }],
  },
  {
    id: "u_reem",
    name: "Reem Saadi",
    email: "reem.saadi@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident"], householdId: "hh_330" }],
  },
  {
    id: "u_olu",
    name: "Olu Adeyemi",
    email: "olu.adeyemi@alder.example",
    directoryVisible: true,
    memberships: [
      {
        campId: "camp_alder",
        roles: ["resident", "committee_member"],
        householdId: "hh_331",
        committeeIds: ["cmt_social"],
        financeRequestCommitteeIds: ["cmt_social"],
      },
    ],
  },
  // Finance demo accounts (FIN-01..FIN-12): a second finance officer who can approve Fatima's own requests, and an
  // Environment committee treasurer (finance-request actions only, own committee figures).
  {
    id: "u_hiba",
    name: "Hiba Rahman",
    email: "hiba.rahman@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["finance_officer"] }],
  },
  {
    id: "u_zara",
    name: "Zara Saadi",
    email: "zara.saadi@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident"], householdId: "hh_330" }],
  },
  {
    id: "u_sofia_rossi",
    name: "Sofia Rossi",
    email: "sofia.rossi@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian"], householdId: "hh_332" }],
  },
  {
    id: "u_marco_rossi",
    name: "Marco Rossi",
    email: "marco.rossi@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian"], householdId: "hh_332" }],
  },
  // Bus duty (batch 6): assistant coordinator, authorised bus personnel and a private-transport guardian.
  {
    id: "u_sana",
    name: "Sana Malik",
    email: "sana.malik@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["coordinator"], coordinatorArea: "bus", busAssistant: true }],
  },
  {
    id: "u_joseph",
    name: "Joseph Mutua",
    email: "joseph.mutua@alder.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["bus_personnel"], busIds: ["bus_2"] }],
  },
  {
    id: "u_elena",
    name: "Elena Petrova",
    email: "elena.petrova@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "guardian"], householdId: "hh_340" }],
  },
  // Connect AI demo (batch 9), Elm Crossing.
  {
    id: "u_elm_tobias",
    name: "Tobias Wren",
    email: "tobias.wren@elm.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_elm", roles: ["resident", "finance_officer", "committee_chair"], householdId: "hh_e9" }],
  },
  {
    id: "u_elm_lina",
    name: "Lina Sato",
    email: "lina.sato@elm.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_elm", roles: ["resident", "coordinator"], householdId: "hh_e15", coordinatorArea: "social" }],
  },
  {
    id: "u_elm_mateo",
    name: "Mateo Silva",
    email: "mateo.silva@elm.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_elm", roles: ["resident"], householdId: "hh_e21" }],
  },
  // Batch 10: coordinator holding several delegations, and CollabMint platform staff (PLT-01…06).
  {
    id: "u_yasmin",
    name: "Yasmin Saleh",
    email: "yasmin.saleh@alder.example",
    directoryVisible: true,
    memberships: [{ campId: "camp_alder", roles: ["resident", "coordinator"], householdId: "hh_344", coordinatorArea: "social" }],
  },
  {
    id: "u_plt_ops",
    name: "Morgan Ellis",
    email: "morgan.ellis@collabmint.example",
    directoryVisible: false,
    memberships: [{ campId: "camp_alder", roles: ["platform_admin"] }],
  },
  // Enterprise operator: camp admin of Fir Point and Juniper Bay (consolidated report).
  {
    id: "u_operator",
    name: "Laila Mansour",
    email: "laila.mansour@fir.example",
    directoryVisible: false,
    memberships: [
      { campId: "camp_fir", roles: ["camp_admin"] },
      { campId: "camp_juniper", roles: ["camp_admin"] },
    ],
  },
  // M3 standalone HomeConnect (no camp): src/demo-data/households.ts
  ...householdPeople,
  // M4 standalone BusinessConnect (no camp): src/demo-data/businesses.ts
  ...businessPeople,
];

/** Account switcher entries (mock mode). Keys match docs/api-contract.md § Staging seed where they overlap. */
export const demoAccounts: { key: string; personId: string; description: string }[] = [
  { key: "bizOwner", personId: "u_biz_hassan", description: "BusinessConnect owner, Harbor & Pine Cleaning (no camp, Business Team, 2 locations): dashboard, team, plan and billing, modules, roles" },
  { key: "bizAdmin", personId: "u_biz_claire", description: "Business admin, Harbor & Pine: everything except plan and billing" },
  { key: "bizManager", personId: "u_biz_marcus", description: "Manager, Harbor & Pine Downtown: team, leave approvals, tasks and bookings for Downtown only" },
  { key: "bizEmployee", personId: "u_biz_sofia", description: "Employee, Harbor & Pine Downtown: My day, own profile, onboarding and training, leave requests" },
  { key: "bizContractor", personId: "u_biz_tomas", description: "Contractor, Harbor & Pine (both locations): own jobs, shifts and tasks only" },
  { key: "bizFinance", personId: "u_biz_priyanka", description: "Finance officer, Harbor & Pine: revenue, invoice status, finance and reports" },
  { key: "bizCustomer", personId: "u_biz_olivia", description: "Customer Portal, Grant Dental Group (client of Harbor & Pine): own bookings and invoices only" },
  { key: "bizSwitcher", personId: "u_ama", description: "One identity in three workspaces: Birch Hollow camp, Osei household and Harbor & Pine (Marina manager)" },
  { key: "bizTransport", personId: "u_biz_yusra", description: "BusinessConnect owner, Swift Coaches (transport provider): North loop bus route from Stephanie camp (rider counts only), drivers, vehicle maintenance, invoices" },
  { key: "bizSecond", personId: "u_biz_jonas", description: "BusinessConnect owner, Lumen Dental Studio (Business Starter trial; plan gates; isolation checks)" },
  { key: "hcOwner", personId: "u_adjoa", description: "HomeConnect owner, Asante household (no camp, Family plan, 2 properties): Find staff and hiring (Grace at checks, Amelia awaiting consent), payroll, budgets, maintenance, rewards, Household Assistant" },
  { key: "hcManager", personId: "u_kofi", description: "HomeConnect manager, Asante household: approves bonuses, sees payroll and budgets" },
  { key: "hcAdult", personId: "u_efua", description: "HomeConnect adult member, Asante household (no staff management, payroll or budgets; uses the Household Assistant)" },
  { key: "hcTeen", personId: "u_yaw", description: "HomeConnect teen, Asante household (tasks only)" },
  { key: "hcViewer", personId: "u_abena", description: "HomeConnect viewer, Asante household (read only)" },
  { key: "hcStaff", personId: "u_lucia", description: "Household staff login, Asante household (Staff workspace: Today, Schedule, Messages, Requests, Profile; offline check-ins and ticks)" },
  { key: "hcStaffTwo", personId: "u_zsofia", description: "Household staff for two households, Varga and Asante (switch between them in the Staff workspace)" },
  { key: "hcCampResident", personId: "u_ama", description: "Birch Hollow resident who owns the standalone Osei household: CampConnect sharing (staff times only) and planning around community events" },
  { key: "hcSecond", personId: "u_petra", description: "HomeConnect owner, Varga household (no camp, Home plan trial; payroll and assistant plan gates; privacy checks)" },
  { key: "resident", personId: "u_noor", description: "Resident and guardian, bus participant, House 214" },
  { key: "volunteerA", personId: "u_karim", description: "Bus volunteer, House 214" },
  { key: "multiRole", personId: "u_daniel", description: "Social committee chair and finance officer" },
  { key: "finance", personId: "u_fatima", description: "Finance officer, declined bus" },
  { key: "chair", personId: "u_marta", description: "Children's committee chair" },
  { key: "residentNoBus", personId: "u_priya", description: "Resident with no school-age children" },
  { key: "admin", personId: "u_aiko", description: "Camp admin, Stephanie" },
  { key: "socialCoord", personId: "u_samir", description: "Social coordinator, full control; finance spending limit AED 2,000" },
  { key: "childrenCoord", personId: "u_kwame", description: "Children's coordinator, custom permissions" },
  { key: "firstSignIn", personId: "u_yusuf", description: "Resident on first sign-in (welcome steps)" },
  { key: "newAdmin", personId: "u_leila", description: "Verified user with no camp (sets up a new camp)" },
  { key: "busCoord", personId: "u_lucas", description: "Bus duty coordinator" },
  { key: "busAssistant", personId: "u_sana", description: "Assistant bus coordinator (approvals, roster, notices; term, rules, routes and release read-only)" },
  { key: "busPersonnel", personId: "u_joseph", description: "Bus personnel, Bus 2 (manifest and live status)" },
  { key: "volunteerB", personId: "u_grace", description: "Bus volunteer, Tier 1 claim window, swap waiting for approval" },
  { key: "privateTransport", personId: "u_elena", description: "Guardian on private transport this term (Bus duty hidden)" },
  { key: "busVolunteerB", personId: "u_tom", description: "Bus volunteer, Birch Hollow (Camp B, late-notice policy)" },
  { key: "staff", personId: "u_rosa", description: "Household staff for House 214 (checked in today, shopper for the weekly list)" },
  { key: "crew", personId: "u_ravi", description: "Maintenance crew" },
  { key: "adminB", personId: "u_eleanor", description: "Camp admin, Birch Hollow" },
  { key: "residentB", personId: "u_ama", description: "Resident, Birch Hollow" },
  { key: "maintenanceCoord", personId: "u_hana", description: "Maintenance coordinator (maintenance.manage), not a resident" },
  { key: "crew2", personId: "crw_omar", description: "Second maintenance crew member" },
  { key: "unverifiedResident", personId: "u_mei", description: "Resident awaiting adult verification, House 310" },
  { key: "staffTwoHouseholds", personId: "u_maribel", description: "Household staff for Houses 214 and 305; on approved leave from House 214 today and tomorrow" },
  { key: "staffNoHousehold", personId: "u_joy", description: "Household staff not linked to a household yet" },
  { key: "householdOwner", personId: "u_noor", description: "HomeConnect Manager, House 214 (two staff: one checked in, one on leave)" },
  { key: "householdContributor", personId: "u_karim", description: "HomeConnect Contributor, House 214 (no staff, pay or review rights)" },
  { key: "householdB", personId: "u_priya", description: "HomeConnect Manager, House 305 (second household for privacy checks)" },
  { key: "staffEnded", personId: "u_amira", description: "Former household staff, House 214 (employment ended)" },
  { key: "staffPremium", personId: "u_divya", description: "Household staff, Elm Crossing House 11 (Premium: Household Assistant)" },
  { key: "adminC", personId: "u_hamad", description: "Camp admin, Cedar Reach (no published map yet; draft PDF map to publish)" },
  {
    key: "moderationCoord",
    personId: "u_nadia",
    description: "Moderation coordinator (moderation.manage); the delegation is revoked after their first decision",
  },
  { key: "residentC", personId: "u_layan", description: "Resident, Cedar Reach (no camp map, then PDF preview processing)" },
  { key: "adminStarter", personId: "u_rania", description: "Camp admin, Dune Ridge (Starter plan: budget, facility, bus and Premium report locks)" },
  { key: "residentStarter", personId: "u_basil", description: "Resident, Dune Ridge (Starter plan)" },
  { key: "adminPremium", personId: "u_chidi", description: "Camp admin, Elm Crossing (Premium plan: report trends and CSV export)" },
  { key: "residentPremium", personId: "u_ingrid", description: "Resident, Elm Crossing (Premium plan)" },
  { key: "facilityManager", personId: "u_tariq", description: "Facility manager (facility.manage), not a resident: hours, blocked dates, approvals, rules and equipment" },
  { key: "facilityReviewer", personId: "u_reem", description: "Facility approver for Stephanie events (facility review), House 330" },
  {
    key: "eventPlanner",
    personId: "u_olu",
    description: "Social committee member: plans events without publish rights; event staff (check-in); submits reimbursements (sees own only)",
  },
  { key: "waitlistResident", personId: "u_sofia_rossi", description: "Resident on the Quiz night waitlist (position 1), House 332" },
  { key: "committeeSecretary", personId: "u_grace", description: "Social committee secretary, Children's co-chair, Youth chair" },
  { key: "committeeRequester", personId: "u_arjun", description: "Pending request to join the private Environment committee" },
  { key: "financeOfficer", personId: "u_hiba", description: "Finance officer (not a resident): approvals, payments, allocations, audit reversals" },
  { key: "treasurer", personId: "u_zara", description: "Environment committee treasurer: finance requests and own committee figures" },
  { key: "privateNonMember", personId: "u_priya", description: "Social member; not a member of the private Environment or Welcome committees" },
  { key: "aiFinanceChair", personId: "u_elm_tobias", description: "Finance officer and committee chair, Elm Crossing (Connect AI: grouped agents, meeting transcription)" },
  { key: "aiCoordinator", personId: "u_elm_lina", description: "Social coordinator, Elm Crossing (Connect AI: spending limit AED 2,000; delegation revoked on first confirm)" },
  { key: "aiResident", personId: "u_elm_mateo", description: "Resident without HomeConnect, Elm Crossing (Connect AI: Camp Guide and Welcome only)" },
  { key: "multiCoordinator", personId: "u_yasmin", description: "Coordinator with Social and Bus Duty delegations (Bus Duty revoked 30 seconds after the coordinator dashboard opens)" },
  { key: "platform", personId: "u_plt_ops", description: "CollabMint platform staff: open /platform for the platform console" },
  { key: "enterpriseOperator", personId: "u_operator", description: "Enterprise operator, camp admin of Fir Point and Juniper Bay: Camp admin → Consolidated report" },
];

export const DEMO_PASSWORD = "collabmint-demo";
/** Accounts with their own password instead of DEMO_PASSWORD (the demo camp admin). */
export const demoPasswordOverrides: Record<string, string> = { u_aiko: "stephanie-admin" };
