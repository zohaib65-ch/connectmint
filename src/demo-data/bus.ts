// Bus duty demo data (docs/screens.md § Bus duty, mock scenarios). Records only: dates are day offsets from today in
// the camp's time zone and times are camp-local "HH:mm". The builder in src/lib/api/mock/seeds/bus.ts turns them into
// the bus domain store. Stephanie carries the full programme (Plus), Birch Hollow a small one (Camp B, tenant
// isolation, `late_notice` policy) and Elm Crossing a Premium one (Bus Duty Assistant).
//
// Accounts: Noor Haddad (guardian, two children on different buses), Fatima Al Mansoori (declined), Elena Petrova
// (private transport), Sofia Rossi (undecided, late enrollment open), Karim Haddad and Grace Okafor (volunteers),
// Lucas Fernandes (Bus Duty Coordinator), Sana Malik (assistant coordinator), Joseph Mutua (bus personnel, Bus 2).

import type { Weekday } from "@/lib/api/domains/bus/types";
import { schoolHolidays } from "./school";

// ---- Legacy core-store records (Home Today strip, Calendar, live-status timer) ----------------------------------

export const busTerm = {
  id: "term_spring",
  campId: "camp_alder",
  name: "Spring term",
  startsOn: "2026-01-05",
  endsOn: "2026-06-26",
  cutoffMinutesBefore: 55,
  afterCutoff: "block" as const,
};

export const busRoutes = [
  { id: "route_north", campId: "camp_alder", name: "North loop", stops: ["Gate 1", "Block A", "Block C"] },
  { id: "route_south", campId: "camp_alder", name: "South loop", stops: ["Gate 2", "Block D", "Block F"] },
];

export const buses = [
  { id: "bus_2", campId: "camp_alder", name: "Bus 2", routeId: "route_north", capacity: 32, school: "Greenfield International School" },
  { id: "bus_5", campId: "camp_alder", name: "Bus 5", routeId: "route_south", capacity: 28, school: "Greenfield International School" },
];

/** Daily rides: camp-local times. Riders are child ids. */
export const rides = [
  { id: "ride_bus2_am", busId: "bus_2", direction: "am" as const, depart: "07:25", arrive: "08:05", riderIds: ["ch_layla", "ch_tobi", "ch_zofia"] },
  { id: "ride_bus2_pm", busId: "bus_2", direction: "pm" as const, depart: "14:30", arrive: "15:10", riderIds: ["ch_layla", "ch_tobi", "ch_zofia"] },
  { id: "ride_bus5_am", busId: "bus_5", direction: "am" as const, depart: "07:20", arrive: "08:00", riderIds: ["ch_ines", "ch_omar"] },
  { id: "ride_bus5_pm", busId: "bus_5", direction: "pm" as const, depart: "14:30", arrive: "15:05", riderIds: ["ch_ines", "ch_omar"] },
];

export const shifts = [
  { id: "shift_bus2_am_today", busId: "bus_2", direction: "am" as const, dayOffset: 0, start: "07:15", end: "08:10", staffing: 2, volunteerIds: ["u_grace", "u_karim"] },
  { id: "shift_bus2_pm_today", busId: "bus_2", direction: "pm" as const, dayOffset: 0, start: "14:20", end: "15:15", staffing: 2, volunteerIds: ["u_karim"] },
  { id: "shift_bus5_pm_tomorrow", busId: "bus_5", direction: "pm" as const, dayOffset: 1, start: "14:20", end: "15:10", staffing: 2, volunteerIds: ["u_lucas"] },
];

/** Live status progression simulated by time of day (see mock/realtime.ts). */
export const liveStatusPlan = [
  { direction: "am" as const, atOffsetMin: -10, status: "departed" as const },
  { direction: "am" as const, atOffsetMin: 30, status: "five_minutes_away" as const },
  { direction: "am" as const, atOffsetMin: 40, status: "arrived" as const },
  { direction: "pm" as const, atOffsetMin: 0, status: "heading_home" as const },
  { direction: "pm" as const, atOffsetMin: 35, status: "five_minutes_away" as const },
  { direction: "pm" as const, atOffsetMin: 40, status: "arrived" as const },
];

// ---- Programme setup ----------------------------------------------------------------------------------------------

const ALL: Weekday[] = ["mon", "tue", "wed", "thu", "fri"];
const MTWT: Weekday[] = ["mon", "tue", "wed", "thu"];
const MTT: Weekday[] = ["mon", "tue", "thu"];
const MWF: Weekday[] = ["mon", "wed", "fri"];
const MON_ONLY: Weekday[] = ["mon"];

export const busSchools = [
  { id: "sch_greenfield", campId: "camp_alder", name: "Greenfield International School" },
  { id: "sch_marina", campId: "camp_alder", name: "Marina Primary" },
  { id: "sch_birch", campId: "camp_birch", name: "Birch Hollow Primary" },
  { id: "sch_elm", campId: "camp_elm", name: "Elm Crossing Academy" },
];

export const busGrades = ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"];

export type SeedBusTerm = {
  id: string;
  campId: string;
  name: string;
  status: "draft" | "published" | "closed";
  startOffset: number;
  endOffset: number;
  windowOpensOffset: number;
  windowClosesOffset: number;
  windowClosesAt: string;
  lateUntilOffset?: number;
  grades: string[];
  schools: string[];
  amCutoff: { dayOffset: -1 | 0; time: string };
  pmCutoff: { dayOffset: -1 | 0; time: string };
  afterCutoffPolicy: "block" | "late_notice";
  termsSlug: string;
};

export const busTerms: SeedBusTerm[] = [
  {
    id: "term_spring",
    campId: "camp_alder",
    name: "Spring 2027",
    status: "published",
    startOffset: -60,
    endOffset: 120,
    windowOpensOffset: -90,
    windowClosesOffset: -65,
    windowClosesAt: "17:00",
    lateUntilOffset: 30,
    grades: busGrades,
    schools: ["sch_greenfield", "sch_marina"],
    amCutoff: { dayOffset: -1, time: "20:00" },
    pmCutoff: { dayOffset: 0, time: "12:00" },
    afterCutoffPolicy: "block",
    termsSlug: "bus-programme-terms",
  },
  // A draft with no buses or release settings yet (BUS-10 readiness checklist).
  {
    id: "term_autumn",
    campId: "camp_alder",
    name: "Autumn 2027",
    status: "draft",
    startOffset: 140,
    endOffset: 260,
    windowOpensOffset: 100,
    windowClosesOffset: 125,
    windowClosesAt: "17:00",
    grades: busGrades,
    schools: ["sch_greenfield", "sch_marina"],
    amCutoff: { dayOffset: -1, time: "20:00" },
    pmCutoff: { dayOffset: 0, time: "12:00" },
    afterCutoffPolicy: "block",
    termsSlug: "bus-programme-terms",
  },
  {
    id: "term_b_spring",
    campId: "camp_birch",
    name: "Spring 2027",
    status: "published",
    startOffset: -40,
    endOffset: 110,
    windowOpensOffset: -70,
    windowClosesOffset: -45,
    windowClosesAt: "17:00",
    grades: ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6"],
    schools: ["sch_birch"],
    amCutoff: { dayOffset: -1, time: "20:00" },
    pmCutoff: { dayOffset: 0, time: "12:00" },
    afterCutoffPolicy: "late_notice",
    termsSlug: "bus-programme-terms",
  },
  {
    id: "term_e_spring",
    campId: "camp_elm",
    name: "Spring 2027",
    status: "published",
    startOffset: -30,
    endOffset: 120,
    windowOpensOffset: -60,
    windowClosesOffset: -35,
    windowClosesAt: "17:00",
    grades: busGrades,
    schools: ["sch_elm"],
    amCutoff: { dayOffset: -1, time: "20:00" },
    pmCutoff: { dayOffset: 0, time: "12:00" },
    afterCutoffPolicy: "block",
    termsSlug: "bus-programme-terms",
  },
];

export type SeedBusRoute = { id: string; campId: string; name: string; etaEnabled: boolean; stops: { id: string; name: string; amTime: string; pmTime: string; landmark?: string }[] };

export const busRouteSeed: SeedBusRoute[] = [
  {
    id: "route_north",
    campId: "camp_alder",
    name: "North loop",
    etaEnabled: true,
    stops: [
      { id: "stop_n1", name: "Gate 1", amTime: "07:25", pmTime: "15:10", landmark: "Security hut" },
      { id: "stop_n2", name: "Block A", amTime: "07:31", pmTime: "15:04" },
      { id: "stop_n3", name: "Block C", amTime: "07:38", pmTime: "14:58", landmark: "Playground" },
      { id: "stop_n4", name: "Clubhouse", amTime: "07:44", pmTime: "14:52" },
    ],
  },
  {
    id: "route_south",
    campId: "camp_alder",
    name: "South loop",
    etaEnabled: false,
    stops: [
      { id: "stop_s1", name: "Gate 2", amTime: "07:20", pmTime: "15:05" },
      { id: "stop_s2", name: "Block D", amTime: "07:27", pmTime: "14:58" },
      { id: "stop_s3", name: "Block F", amTime: "07:33", pmTime: "14:50", landmark: "Mosque car park" },
    ],
  },
  {
    id: "route_east",
    campId: "camp_alder",
    name: "East link",
    etaEnabled: false,
    stops: [
      { id: "stop_e1", name: "Palm Court", amTime: "07:15", pmTime: "15:15" },
      { id: "stop_e2", name: "Pool house", amTime: "07:22", pmTime: "15:08" },
    ],
  },
  {
    id: "route_b_village",
    campId: "camp_birch",
    name: "Village route",
    etaEnabled: false,
    stops: [
      { id: "stop_b1", name: "The Green", amTime: "08:05", pmTime: "15:40" },
      { id: "stop_b2", name: "Church Lane", amTime: "08:12", pmTime: "15:33" },
    ],
  },
  {
    id: "route_e_lake",
    campId: "camp_elm",
    name: "Lake road",
    etaEnabled: true,
    stops: [
      { id: "stop_el1", name: "Clubhouse", amTime: "07:30", pmTime: "14:55" },
      { id: "stop_el2", name: "Lakeside", amTime: "07:36", pmTime: "14:49" },
    ],
  },
];

export const busVehicles = [
  { id: "veh_coach32", campId: "camp_alder", name: "Coach 32", plate: "AG 3214", seats: 32, accessible: false, active: true },
  { id: "veh_mini28", campId: "camp_alder", name: "Minibus 28", plate: "AG 2810", seats: 28, accessible: true, active: true },
  { id: "veh_van12", campId: "camp_alder", name: "Van 12", plate: "AG 1207", seats: 12, accessible: true, active: true },
  { id: "veh_spare40", campId: "camp_alder", name: "Spare coach", plate: "AG 4001", seats: 40, accessible: false, active: false },
  { id: "veh_b_coach", campId: "camp_birch", name: "Village coach", plate: "BH21 VLG", seats: 24, accessible: true, active: true },
  { id: "veh_e_coach", campId: "camp_elm", name: "Lake coach", plate: "EC 3001", seats: 30, accessible: false, active: true },
];

export const busTermBuses = [
  { id: "bus_2", campId: "camp_alder", termId: "term_spring", name: "Bus 2", routeId: "route_north", vehicleId: "veh_coach32", depart: { am: "07:25", pm: "14:30" } },
  { id: "bus_5", campId: "camp_alder", termId: "term_spring", name: "Bus 5", routeId: "route_south", vehicleId: "veh_mini28", depart: { am: "07:20", pm: "14:30" } },
  { id: "bus_7", campId: "camp_alder", termId: "term_spring", name: "Bus 7", routeId: "route_east", vehicleId: "veh_van12", depart: { am: "07:15", pm: "14:35" } },
  { id: "bus_b1", campId: "camp_birch", termId: "term_b_spring", name: "Bus 1", routeId: "route_b_village", vehicleId: "veh_b_coach", depart: { am: "08:05", pm: "15:20" } },
  { id: "bus_e1", campId: "camp_elm", termId: "term_e_spring", name: "Bus 1", routeId: "route_e_lake", vehicleId: "veh_e_coach", depart: { am: "07:30", pm: "14:35" } },
];

/** Riders under `underAge` need `adults` volunteers on board. */
export const busSupervision = [
  { id: "sup_alder_7", campId: "camp_alder", underAge: 7, adults: 2 },
  { id: "sup_birch_6", campId: "camp_birch", underAge: 6, adults: 2 },
];

// ---- Enrollments ----------------------------------------------------------------------------------------------------

export type SeedEnrollmentChild = { childId: string; schoolId: string; grade: string; busId?: string; am: Weekday[]; pm: Weekday[]; amStopId?: string; pmStopId?: string };
export type SeedEnrollment = {
  householdId: string;
  campId: string;
  termId: string;
  status: "enrolled" | "pending_assignment" | "late_pending";
  children: SeedEnrollmentChild[];
  /** Emergency contacts point at household adults; the adapter reads names and phones from the people seed. */
  contacts: { personId: string; relationship: string }[];
  duty: { choice: "opt_in"; volunteerIds: string[] } | { choice: "exemption"; reasonCodeId: string; status: "approved" | "pending"; note?: string };
  submittedDaysAgo: number;
};

export const busEnrollments: SeedEnrollment[] = [
  {
    householdId: "hh_214",
    campId: "camp_alder",
    termId: "term_spring",
    status: "enrolled",
    children: [
      { childId: "ch_layla", schoolId: "sch_greenfield", grade: "Grade 4", busId: "bus_2", am: ALL, pm: ALL, amStopId: "stop_n2", pmStopId: "stop_n2" },
      { childId: "ch_omar", schoolId: "sch_greenfield", grade: "Grade 1", busId: "bus_5", am: ALL, pm: MTT, amStopId: "stop_s1", pmStopId: "stop_s1" },
    ],
    contacts: [
      { personId: "u_noor", relationship: "Mother" },
      { personId: "u_karim", relationship: "Father" },
    ],
    duty: { choice: "opt_in", volunteerIds: ["u_karim"] },
    submittedDaysAgo: 80,
  },
  {
    householdId: "hh_118",
    campId: "camp_alder",
    termId: "term_spring",
    status: "enrolled",
    children: [{ childId: "ch_tobi", schoolId: "sch_greenfield", grade: "Grade 6", busId: "bus_2", am: ALL, pm: MTWT, amStopId: "stop_n3", pmStopId: "stop_n3" }],
    contacts: [
      { personId: "u_grace", relationship: "Mother" },
      { personId: "u_daniel", relationship: "Father" },
    ],
    duty: { choice: "opt_in", volunteerIds: ["u_grace", "u_daniel"] },
    submittedDaysAgo: 85,
  },
  {
    householdId: "hh_221",
    campId: "camp_alder",
    termId: "term_spring",
    status: "enrolled",
    children: [{ childId: "ch_zofia", schoolId: "sch_greenfield", grade: "Grade 3", busId: "bus_2", am: ALL, pm: ALL, amStopId: "stop_n1", pmStopId: "stop_n1" }],
    contacts: [{ personId: "u_marta", relationship: "Mother" }],
    duty: { choice: "exemption", reasonCodeId: "rc_medical", status: "approved", note: "Medical exemption agreed with the coordinator." },
    submittedDaysAgo: 78,
  },
  {
    householdId: "hh_156",
    campId: "camp_alder",
    termId: "term_spring",
    status: "enrolled",
    children: [{ childId: "ch_ines", schoolId: "sch_marina", grade: "Grade 5", busId: "bus_5", am: ALL, pm: ALL, amStopId: "stop_s2", pmStopId: "stop_s2" }],
    contacts: [{ personId: "u_lucas", relationship: "Father" }],
    duty: { choice: "opt_in", volunteerIds: ["u_lucas"] },
    submittedDaysAgo: 88,
  },
  {
    householdId: "hh_b12",
    campId: "camp_birch",
    termId: "term_b_spring",
    status: "enrolled",
    children: [{ childId: "ch_freya", schoolId: "sch_birch", grade: "Grade 2", busId: "bus_b1", am: ALL, pm: ALL, amStopId: "stop_b1", pmStopId: "stop_b1" }],
    contacts: [
      { personId: "u_eleanor", relationship: "Mother" },
      { personId: "u_tom", relationship: "Father" },
    ],
    duty: { choice: "opt_in", volunteerIds: ["u_tom"] },
    submittedDaysAgo: 60,
  },
];

/** Households outside the login seed that fill the programme's counts. Child labels are first name and last initial. */
export type SeedRider = {
  id: string;
  campId: string;
  householdId: string;
  houseNumber: string;
  childLabel: string;
  age: number;
  grade: string;
  schoolId: string;
  busId?: string;
  am: Weekday[];
  pm: Weekday[];
  stopId: string;
};

export const busRiders: SeedRider[] = [
  { id: "rd_01", campId: "camp_alder", householdId: "xh_101", houseNumber: "101", childLabel: "Adam K.", age: 8, grade: "Grade 3", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: ALL, stopId: "stop_n1" },
  { id: "rd_02", campId: "camp_alder", householdId: "xh_101", houseNumber: "101", childLabel: "Lea K.", age: 6, grade: "Grade 1", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: ALL, stopId: "stop_n1" },
  { id: "rd_03", campId: "camp_alder", householdId: "xh_107", houseNumber: "107", childLabel: "Sami R.", age: 10, grade: "Grade 5", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: MTWT, stopId: "stop_n2" },
  { id: "rd_04", campId: "camp_alder", householdId: "xh_112", houseNumber: "112", childLabel: "Nora T.", age: 9, grade: "Grade 4", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: ALL, stopId: "stop_n2" },
  { id: "rd_05", campId: "camp_alder", householdId: "xh_112", houseNumber: "112", childLabel: "Yara T.", age: 12, grade: "Grade 7", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: ALL, stopId: "stop_n2" },
  { id: "rd_06", campId: "camp_alder", householdId: "xh_120", houseNumber: "120", childLabel: "Leo M.", age: 7, grade: "Grade 2", schoolId: "sch_marina", busId: "bus_2", am: MWF, pm: MWF, stopId: "stop_n3" },
  { id: "rd_07", campId: "camp_alder", householdId: "xh_126", houseNumber: "126", childLabel: "Mila S.", age: 11, grade: "Grade 6", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: ALL, stopId: "stop_n3" },
  { id: "rd_08", campId: "camp_alder", householdId: "xh_133", houseNumber: "133", childLabel: "Rami A.", age: 13, grade: "Grade 8", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: MTT, stopId: "stop_n4" },
  { id: "rd_09", campId: "camp_alder", householdId: "xh_133", houseNumber: "133", childLabel: "Ivy A.", age: 9, grade: "Grade 4", schoolId: "sch_greenfield", busId: "bus_2", am: ALL, pm: MTT, stopId: "stop_n4" },
  { id: "rd_10", campId: "camp_alder", householdId: "xh_141", houseNumber: "141", childLabel: "Kai O.", age: 8, grade: "Grade 3", schoolId: "sch_marina", busId: "bus_5", am: ALL, pm: ALL, stopId: "stop_s1" },
  { id: "rd_11", campId: "camp_alder", householdId: "xh_141", houseNumber: "141", childLabel: "Maya O.", age: 10, grade: "Grade 5", schoolId: "sch_marina", busId: "bus_5", am: ALL, pm: ALL, stopId: "stop_s1" },
  { id: "rd_12", campId: "camp_alder", householdId: "xh_149", houseNumber: "149", childLabel: "Ali H.", age: 7, grade: "Grade 2", schoolId: "sch_greenfield", busId: "bus_5", am: ALL, pm: MTWT, stopId: "stop_s2" },
  { id: "rd_13", campId: "camp_alder", householdId: "xh_162", houseNumber: "162", childLabel: "Zain D.", age: 12, grade: "Grade 7", schoolId: "sch_greenfield", busId: "bus_5", am: ALL, pm: ALL, stopId: "stop_s3" },
  { id: "rd_14", campId: "camp_alder", householdId: "xh_162", houseNumber: "162", childLabel: "Lina D.", age: 6, grade: "Grade 1", schoolId: "sch_greenfield", busId: "bus_5", am: ALL, pm: ALL, stopId: "stop_s3" },
  { id: "rd_15", campId: "camp_alder", householdId: "xh_170", houseNumber: "170", childLabel: "Ben C.", age: 9, grade: "Grade 4", schoolId: "sch_marina", busId: "bus_5", am: MWF, pm: MWF, stopId: "stop_s2" },
  // Bus 7 (Van 12): 13 riders on Monday mornings, one over its 12 seats (BUS-09 over-capacity scenario).
  { id: "rd_16", campId: "camp_alder", householdId: "xh_175", houseNumber: "175", childLabel: "Ava P.", age: 8, grade: "Grade 3", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: ALL, stopId: "stop_e1" },
  { id: "rd_17", campId: "camp_alder", householdId: "xh_175", houseNumber: "175", childLabel: "Eli P.", age: 10, grade: "Grade 5", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: ALL, stopId: "stop_e1" },
  { id: "rd_18", campId: "camp_alder", householdId: "xh_181", houseNumber: "181", childLabel: "Noah B.", age: 11, grade: "Grade 6", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: MTWT, stopId: "stop_e1" },
  { id: "rd_19", campId: "camp_alder", householdId: "xh_181", houseNumber: "181", childLabel: "Zoe B.", age: 7, grade: "Grade 2", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: MTWT, stopId: "stop_e1" },
  { id: "rd_20", campId: "camp_alder", householdId: "xh_188", houseNumber: "188", childLabel: "Omar F.", age: 9, grade: "Grade 4", schoolId: "sch_marina", busId: "bus_7", am: ALL, pm: ALL, stopId: "stop_e2" },
  { id: "rd_21", campId: "camp_alder", householdId: "xh_188", houseNumber: "188", childLabel: "Sara F.", age: 12, grade: "Grade 7", schoolId: "sch_marina", busId: "bus_7", am: ALL, pm: ALL, stopId: "stop_e2" },
  { id: "rd_22", campId: "camp_alder", householdId: "xh_195", houseNumber: "195", childLabel: "Hugo L.", age: 8, grade: "Grade 3", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: MWF, stopId: "stop_e2" },
  { id: "rd_23", campId: "camp_alder", householdId: "xh_195", houseNumber: "195", childLabel: "Iris L.", age: 10, grade: "Grade 5", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: MWF, stopId: "stop_e2" },
  { id: "rd_24", campId: "camp_alder", householdId: "xh_203", houseNumber: "203", childLabel: "Jude N.", age: 13, grade: "Grade 8", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: ALL, stopId: "stop_e1" },
  { id: "rd_25", campId: "camp_alder", householdId: "xh_203", houseNumber: "203", childLabel: "Tess N.", age: 6, grade: "Grade 1", schoolId: "sch_greenfield", busId: "bus_7", am: ALL, pm: ALL, stopId: "stop_e1" },
  { id: "rd_26", campId: "camp_alder", householdId: "xh_210", houseNumber: "210", childLabel: "Finn W.", age: 9, grade: "Grade 4", schoolId: "sch_greenfield", busId: "bus_7", am: MON_ONLY, pm: [], stopId: "stop_e2" },
  { id: "rd_27", campId: "camp_alder", householdId: "xh_218", houseNumber: "218", childLabel: "Ruby G.", age: 11, grade: "Grade 6", schoolId: "sch_marina", busId: "bus_7", am: MON_ONLY, pm: [], stopId: "stop_e2" },
  { id: "rd_28", campId: "camp_alder", householdId: "xh_225", houseNumber: "225", childLabel: "Max V.", age: 7, grade: "Grade 2", schoolId: "sch_greenfield", busId: "bus_7", am: MON_ONLY, pm: [], stopId: "stop_e1" },
  // Waiting for a bus (pending assignment): the four unplaced riders in the BUS-12 proposal.
  { id: "rd_29", campId: "camp_alder", householdId: "xh_231", houseNumber: "231", childLabel: "Dina Q.", age: 8, grade: "Grade 3", schoolId: "sch_greenfield", am: ALL, pm: ALL, stopId: "stop_e1" },
  { id: "rd_30", campId: "camp_alder", householdId: "xh_231", houseNumber: "231", childLabel: "Sam Q.", age: 10, grade: "Grade 5", schoolId: "sch_greenfield", am: ALL, pm: ALL, stopId: "stop_e1" },
  { id: "rd_31", campId: "camp_alder", householdId: "xh_237", houseNumber: "237", childLabel: "Lara Y.", age: 9, grade: "Grade 4", schoolId: "sch_marina", am: ALL, pm: MTWT, stopId: "stop_e2" },
  { id: "rd_32", campId: "camp_alder", householdId: "xh_244", houseNumber: "244", childLabel: "Theo J.", age: 12, grade: "Grade 7", schoolId: "sch_greenfield", am: MWF, pm: MWF, stopId: "stop_e2" },
  // Elm Crossing (Premium)
  { id: "rd_e1", campId: "camp_elm", householdId: "xh_e05", houseNumber: "5", childLabel: "Ada M.", age: 8, grade: "Grade 3", schoolId: "sch_elm", busId: "bus_e1", am: ALL, pm: ALL, stopId: "stop_el1" },
  { id: "rd_e2", campId: "camp_elm", householdId: "xh_e05", houseNumber: "5", childLabel: "Joel M.", age: 11, grade: "Grade 6", schoolId: "sch_elm", busId: "bus_e1", am: ALL, pm: ALL, stopId: "stop_el1" },
  { id: "rd_e3", campId: "camp_elm", householdId: "xh_e08", houseNumber: "8", childLabel: "Nia K.", age: 9, grade: "Grade 4", schoolId: "sch_elm", busId: "bus_e1", am: ALL, pm: MTWT, stopId: "stop_el2" },
  { id: "rd_e4", campId: "camp_elm", householdId: "xh_e14", houseNumber: "14", childLabel: "Leon S.", age: 7, grade: "Grade 2", schoolId: "sch_elm", busId: "bus_e1", am: ALL, pm: ALL, stopId: "stop_el2" },
  // Birch Hollow
  { id: "rd_b1", campId: "camp_birch", householdId: "xh_b03", houseNumber: "3", childLabel: "Alfie P.", age: 8, grade: "Grade 3", schoolId: "sch_birch", busId: "bus_b1", am: ALL, pm: ALL, stopId: "stop_b2" },
  { id: "rd_b2", campId: "camp_birch", householdId: "xh_b09", houseNumber: "9", childLabel: "Isla R.", age: 5, grade: "Grade 1", schoolId: "sch_birch", busId: "bus_b1", am: ALL, pm: MTWT, stopId: "stop_b2" },
];

/** Volunteers from households outside the login seed (staffing, swap candidates and the assistant's suggestions). */
export const busExtraVolunteers = [
  { id: "bv_amara", campId: "camp_alder", name: "Amara Nwosu", houseNumber: "101", householdId: "xh_101" },
  { id: "bv_diego", campId: "camp_alder", name: "Diego Ramos", houseNumber: "107", householdId: "xh_107" },
  { id: "bv_hannah", campId: "camp_alder", name: "Hannah Schmidt", houseNumber: "112", householdId: "xh_112" },
  { id: "bv_wei", campId: "camp_alder", name: "Wei Chen", houseNumber: "126", householdId: "xh_126" },
  { id: "bv_tariq", campId: "camp_alder", name: "Tariq Aziz", houseNumber: "141", householdId: "xh_141" },
  { id: "bv_kavya", campId: "camp_alder", name: "Kavya Iyer", houseNumber: "175", householdId: "xh_175" },
  { id: "bv_rohan", campId: "camp_alder", name: "Rohan Mehta", houseNumber: "188", householdId: "xh_188" },
  { id: "bv_laura", campId: "camp_alder", name: "Laura Gómez", houseNumber: "203", householdId: "xh_203" },
  { id: "bv_e_mira", campId: "camp_elm", name: "Mira Kovač", houseNumber: "5", householdId: "xh_e05" },
  { id: "bv_e_sean", campId: "camp_elm", name: "Seán Byrne", houseNumber: "8", householdId: "xh_e08" },
  { id: "bv_e_priti", campId: "camp_elm", name: "Priti Shah", houseNumber: "14", householdId: "xh_e14" },
  { id: "bv_b_harriet", campId: "camp_birch", name: "Harriet Price", houseNumber: "3", householdId: "xh_b03" },
];

// ---- Duty rules, release and roster ----------------------------------------------------------------------------------

export const busRuleSeed = [
  {
    termId: "term_spring",
    requiredShifts: 6,
    tiers: [
      { condition: "children_1" as const, shifts: 4 },
      { condition: "children_2" as const, shifts: 6 },
      { condition: "children_3plus" as const, shifts: 8 },
    ],
    reducedAmount: 2,
    additionalAmount: 2,
    credits: { am: 1, pm: 1, other: 1.5 },
    minStaffing: 2,
    replacementDeadlineHours: 48 as const,
    reminders: ["24h" as const, "1h" as const],
    notRidingReasons: ["Sick", "Family drop-off or pickup", "Appointment", "Travel", "Other"],
    hardshipAllowance: 3,
    claimLimitPerWindow: 3,
    eligibleVolunteersPerHousehold: 2,
    householdParticipation: "every_household" as const,
  },
  {
    termId: "term_autumn",
    requiredShifts: 6,
    tiers: [
      { condition: "children_1" as const, shifts: 4 },
      { condition: "children_2" as const, shifts: 6 },
    ],
    reducedAmount: 2,
    additionalAmount: 2,
    credits: { am: 1, pm: 1, other: 1.5 },
    minStaffing: 2,
    replacementDeadlineHours: 48 as const,
    reminders: ["24h" as const],
    notRidingReasons: ["Sick", "Family drop-off or pickup", "Appointment", "Travel", "Other"],
    hardshipAllowance: 3,
    claimLimitPerWindow: 3,
    eligibleVolunteersPerHousehold: 2,
    householdParticipation: "every_household" as const,
  },
  {
    termId: "term_b_spring",
    requiredShifts: 4,
    tiers: [{ condition: "children_1" as const, shifts: 4 }],
    reducedAmount: 1,
    additionalAmount: 1,
    credits: { am: 1, pm: 1, other: 1 },
    minStaffing: 1,
    replacementDeadlineHours: 24 as const,
    reminders: ["24h" as const],
    notRidingReasons: ["Sick", "Family drop-off or pickup", "Appointment", "Other"],
    hardshipAllowance: 2,
    claimLimitPerWindow: 4,
    eligibleVolunteersPerHousehold: 2,
    householdParticipation: "every_household" as const,
  },
  {
    termId: "term_e_spring",
    requiredShifts: 5,
    tiers: [{ condition: "children_1" as const, shifts: 4 }],
    reducedAmount: 2,
    additionalAmount: 1,
    credits: { am: 1, pm: 1, other: 1 },
    minStaffing: 2,
    replacementDeadlineHours: 48 as const,
    reminders: ["24h" as const, "1h" as const],
    notRidingReasons: ["Sick", "Appointment", "Travel", "Other"],
    hardshipAllowance: 2,
    claimLimitPerWindow: 3,
    eligibleVolunteersPerHousehold: 2,
    householdParticipation: "every_household" as const,
  },
];

export const busReasonCodes = [
  { id: "rc_medical", campId: "camp_alder", name: "Medical", appliesTo: ["exemption" as const, "hardship" as const], validityDays: 180, active: true },
  { id: "rc_hardship", campId: "camp_alder", name: "Financial or family hardship", appliesTo: ["hardship" as const], validityDays: 90, active: true },
  { id: "rc_work", campId: "camp_alder", name: "Shift work", appliesTo: ["exemption" as const], validityDays: 120, active: true },
  { id: "rc_capacity", campId: "camp_alder", name: "Bus at capacity", appliesTo: ["decision" as const], validityDays: 365, active: true },
  { id: "rc_rules", campId: "camp_alder", name: "Outside programme rules", appliesTo: ["decision" as const], validityDays: 365, active: true },
  { id: "rc_single", campId: "camp_alder", name: "Single-parent household", appliesTo: ["exemption" as const], validityDays: 180, active: false },
  { id: "rc_b_medical", campId: "camp_birch", name: "Medical", appliesTo: ["exemption" as const, "hardship" as const], validityDays: 180, active: true },
  { id: "rc_e_medical", campId: "camp_elm", name: "Medical", appliesTo: ["exemption" as const, "hardship" as const], validityDays: 180, active: true },
];

export const busExemptions = [
  { id: "ex_1", campId: "camp_alder", householdId: "hh_221", houseNumber: "221", type: "full" as const, reasonCodeId: "rc_medical", grantedBy: "Lucas Fernandes", grantedDaysAgo: 70, expiresOffset: 90, status: "active" as const },
  { id: "ex_2", campId: "camp_alder", householdId: "xh_133", houseNumber: "133", type: "reduced" as const, amount: 2, reasonCodeId: "rc_hardship", grantedBy: "Lucas Fernandes", grantedDaysAgo: 95, expiresOffset: -5, status: "expired" as const },
  { id: "ex_3", campId: "camp_alder", householdId: "xh_120", houseNumber: "120", type: "additional" as const, amount: 1, reasonCodeId: "rc_rules", grantedBy: "Aiko Tanaka", grantedDaysAgo: 40, expiresOffset: 60, status: "revoked" as const, revokeReason: "Missed shifts were made up." },
  // Privilege: an earlier claim window (Grace's household can claim in the Tier 1 window).
  { id: "ex_4", campId: "camp_alder", householdId: "hh_118", houseNumber: "118", type: "early_window" as const, reasonCodeId: "rc_work", grantedBy: "Lucas Fernandes", grantedDaysAgo: 20, expiresOffset: 45, status: "active" as const, note: "Shift work: needs to plan duty early." },
];

/** Household tiers for staggered windows (Tier 1 opens first). */
export const busHouseholdTiers: Record<string, "tier_1" | "tier_2"> = {
  hh_214: "tier_1",
  hh_118: "tier_2",
  hh_221: "tier_2",
  hh_156: "tier_1",
};

export const busReleaseSeed = [
  {
    termId: "term_spring",
    mode: "staggered" as const,
    windows: [
      { id: "win_t1", group: "tier_1" as const, opensOffset: -10, opensAt: "19:00", closesOffset: 4, closesAt: "21:00", maxClaims: 3 },
      { id: "win_early", group: "early" as const, opensOffset: -10, opensAt: "19:00", closesOffset: 4, closesAt: "21:00", maxClaims: 3 },
      { id: "win_t2", group: "tier_2" as const, opensOffset: 3, opensAt: "19:00", closesOffset: 10, closesAt: "21:00", maxClaims: 3 },
    ],
    conflictRules: { blockOverlap: true as const, blockTwoBuses: true, blockBlackouts: true as const, maxPerWeek: 3, minHoursBetween: 4 },
  },
  { termId: "term_b_spring", mode: "fcfs" as const, windows: [], conflictRules: { blockOverlap: true as const, blockTwoBuses: true, blockBlackouts: true as const, minHoursBetween: 0 } },
  { termId: "term_e_spring", mode: "coordinator" as const, windows: [], conflictRules: { blockOverlap: true as const, blockTwoBuses: true, blockBlackouts: true as const, minHoursBetween: 6 } },
];

export const busShiftTemplates = [
  { id: "st_am", termId: "term_spring", name: "Morning run", direction: "am" as const, start: "07:05", end: "08:15", staffing: 2 },
  { id: "st_pm", termId: "term_spring", name: "Afternoon run", direction: "pm" as const, start: "14:20", end: "15:20", staffing: 2 },
  { id: "st_trip", termId: "term_spring", name: "Field trip", direction: "other" as const, start: "09:00", end: "13:00", staffing: 3 },
  { id: "st_b_am", termId: "term_b_spring", name: "Morning run", direction: "am" as const, start: "07:55", end: "08:45", staffing: 1 },
  { id: "st_b_pm", termId: "term_b_spring", name: "Afternoon run", direction: "pm" as const, start: "15:10", end: "15:55", staffing: 1 },
  { id: "st_e_am", termId: "term_e_spring", name: "Morning run", direction: "am" as const, start: "07:20", end: "08:10", staffing: 2 },
  { id: "st_e_pm", termId: "term_e_spring", name: "Afternoon run", direction: "pm" as const, start: "14:25", end: "15:10", staffing: 2 },
];

/** School holidays from the school calendar (read-only in BUS-14). The builder moves weekend offsets to Monday. */
/** School holidays block bus-duty dates; the School hub calendar is the source (src/demo-data/school.ts). */
export const busHolidays = schoolHolidays;

/** Coordinator blackouts: one from a holiday and one extra date with claimed shifts. */
export const busBlackouts = [
  { id: "bo_1", termId: "term_spring", dayOffset: 9, reason: "School holiday: Founders' Day" },
  { id: "bo_2", termId: "term_spring", dayOffset: 26, reason: "School holiday: Mid-term break" },
];

/** Explicit shift staffing (by bus, direction and day offset); every other shift is filled by rotation. */
export const busShiftOverrides = [
  { busId: "bus_2", direction: "am" as const, dayOffset: 0, volunteerIds: ["u_grace", "u_karim"], checkedIn: ["u_grace"] },
  // One place left: Karim is on it; Grace and Daniel are eligible (tests 6 and 41).
  { busId: "bus_2", direction: "pm" as const, dayOffset: 0, volunteerIds: ["u_karim"] },
  { busId: "bus_5", direction: "pm" as const, dayOffset: 0, volunteerIds: ["bv_tariq"] },
  { busId: "bus_5", direction: "am" as const, dayOffset: 0, volunteerIds: ["u_lucas", "bv_tariq"] },
  { busId: "bus_5", direction: "pm" as const, dayOffset: 1, volunteerIds: ["u_lucas"] },
  // Full shift.
  { busId: "bus_2", direction: "am" as const, dayOffset: 1, volunteerIds: ["bv_amara", "bv_diego"] },
  // Karim's own future shifts, all claimed in the open window (quota cap reached).
  { busId: "bus_2", direction: "am" as const, dayOffset: 3, volunteerIds: ["u_karim", "bv_hannah"], claimedInWindow: ["u_karim"] },
  { busId: "bus_5", direction: "pm" as const, dayOffset: 4, volunteerIds: ["u_karim", "bv_tariq"], claimedInWindow: ["u_karim"] },
  { busId: "bus_2", direction: "pm" as const, dayOffset: 6, volunteerIds: ["u_karim"], claimedInWindow: ["u_karim"] },
  // Grace's future shift with a swap waiting for the coordinator.
  { busId: "bus_2", direction: "pm" as const, dayOffset: 5, volunteerIds: ["u_grace", "bv_wei"] },
  // Daniel covers Bus 5 on the morning Grace looks at Bus 2 (bus conflict for the household).
  { busId: "bus_5", direction: "am" as const, dayOffset: 2, volunteerIds: ["u_daniel"] },
  { busId: "bus_2", direction: "am" as const, dayOffset: 2, volunteerIds: ["bv_laura"] },
  // Understaffed shifts in the next 14 days (BUS-09).
  { busId: "bus_7", direction: "am" as const, dayOffset: 2, volunteerIds: [] },
  { busId: "bus_7", direction: "pm" as const, dayOffset: 3, volunteerIds: ["bv_kavya"] },
  // Past shifts: Grace's completed one yesterday waits for verification; Karim missed one last week.
  { busId: "bus_2", direction: "pm" as const, dayOffset: -1, volunteerIds: ["u_grace", "bv_wei"], completed: ["u_grace", "bv_wei"], creditPending: true },
  { busId: "bus_2", direction: "am" as const, dayOffset: -7, volunteerIds: ["u_karim", "bv_amara"], completed: ["bv_amara"], missed: ["u_karim"] },
  { busId: "bus_2", direction: "am" as const, dayOffset: -4, volunteerIds: ["u_karim", "u_grace"], completed: ["u_karim", "u_grace"] },
  { busId: "bus_2", direction: "pm" as const, dayOffset: -11, volunteerIds: ["u_grace", "bv_hannah"], completed: ["u_grace", "bv_hannah"] },
  { busId: "bus_5", direction: "am" as const, dayOffset: -8, volunteerIds: ["u_karim", "bv_tariq"], completed: ["u_karim", "bv_tariq"] },
  // Birch: Tom's shifts.
  { busId: "bus_b1", direction: "am" as const, dayOffset: 0, volunteerIds: ["u_tom"] },
  { busId: "bus_b1", direction: "pm" as const, dayOffset: 1, volunteerIds: [] },
  // Elm: gaps for the Bus Duty Assistant.
  { busId: "bus_e1", direction: "am" as const, dayOffset: 1, volunteerIds: ["bv_e_mira"] },
  { busId: "bus_e1", direction: "pm" as const, dayOffset: 2, volunteerIds: [] },
];

/** Rotation pool per camp: volunteers who fill shifts without an override. Login volunteers stay out of rotation. */
export const busRotation: Record<string, string[]> = {
  camp_alder: ["bv_amara", "bv_diego", "bv_hannah", "bv_wei", "bv_tariq", "bv_kavya", "bv_rohan", "bv_laura"],
  camp_birch: ["bv_b_harriet"],
  camp_elm: ["bv_e_mira", "bv_e_sean", "bv_e_priti"],
};

export const busRosterVersions = [
  { termId: "term_spring", version: 1, daysAgo: 64, actor: "Lucas Fernandes", summary: "First roster: 3 buses, AM and PM, Mon–Fri." },
  { termId: "term_spring", version: 2, daysAgo: 58, actor: "Lucas Fernandes", summary: "Assignment confirmed for 41 riders. Bus 7 added on East link." },
  { termId: "term_spring", version: 3, daysAgo: 12, actor: "Sana Malik", summary: "Founders' Day and mid-term break blocked. 12 shifts cancelled." },
  { termId: "term_b_spring", version: 1, daysAgo: 42, actor: "Eleanor Whitfield", summary: "First roster: Bus 1, AM and PM." },
  { termId: "term_e_spring", version: 1, daysAgo: 31, actor: "Chidi Okafor", summary: "First roster: Bus 1, AM and PM." },
];

// ---- Change requests, swaps and approvals ----------------------------------------------------------------------

export const busChangeRequests = [
  { id: "cr_1", householdId: "hh_214", type: "stop" as const, childId: "ch_omar", summary: "Morning stop from Gate 2 to Block D", effectiveOffset: 7, reason: "We're moving to Block D next week.", status: "pending" as const, submittedDaysAgo: 2, submittedBy: "Noor Haddad" },
  { id: "cr_2", householdId: "hh_214", type: "rides" as const, childId: "ch_layla", summary: "Afternoon rides every weekday", effectiveOffset: -18, reason: "Layla's club moved to Saturdays.", status: "approved" as const, decisionReason: "Fits Bus 2 capacity.", submittedDaysAgo: 22, submittedBy: "Karim Haddad" },
  { id: "cr_3", householdId: "hh_214", type: "bus" as const, childId: "ch_omar", summary: "Move Omar to Bus 2", effectiveOffset: -25, reason: "Both children on one bus would help.", status: "denied" as const, decisionReason: "Bus 2 is at capacity on Thursdays.", submittedDaysAgo: 30, submittedBy: "Noor Haddad" },
];

export const busSwaps = [
  // Karim asks Grace to take his shift in 3 days: waiting for Grace (incoming for her).
  { id: "sw_1", campId: "camp_alder", busId: "bus_2", direction: "am" as const, dayOffset: 3, requesterId: "u_karim", replacementId: "u_grace", note: "Work trip that morning. Thank you!", state: "awaiting_replacement" as const, createdDaysAgo: 1 },
  // Grace's swap with Karim: accepted, waiting for the coordinator (test 7).
  { id: "sw_2", campId: "camp_alder", busId: "bus_2", direction: "pm" as const, dayOffset: 5, requesterId: "u_grace", replacementId: "u_karim", note: "Dentist appointment.", state: "awaiting_coordinator" as const, createdDaysAgo: 2 },
];

export const busApprovals = [
  { id: "ap_swap2", campId: "camp_alder", type: "swap" as const, requesterId: "u_grace", houseNumber: "118", summary: "Swap Bus 2 PM with Karim Haddad", swapId: "sw_2", submittedDaysAgo: 2, state: "pending" as const },
  { id: "ap_swap1", campId: "camp_alder", type: "swap" as const, requesterId: "u_karim", houseNumber: "214", summary: "Swap Bus 2 AM with Grace Okafor", swapId: "sw_1", submittedDaysAgo: 1, state: "awaiting_replacement" as const },
  { id: "ap_change1", campId: "camp_alder", type: "change" as const, requesterId: "u_noor", houseNumber: "214", summary: "Stop change: Gate 2 to Block D (1 child)", changeRequestId: "cr_1", submittedDaysAgo: 2, state: "pending" as const },
  { id: "ap_late1", campId: "camp_alder", type: "late_enrollment" as const, requesterName: "Rana Saleh", houseNumber: "250", summary: "Late enrollment: 1 child, Grade 2, East link", submittedDaysAgo: 3, state: "pending" as const, overCapacity: true },
  { id: "ap_join1", campId: "camp_alder", type: "join" as const, requesterName: "Victor Dumas", houseNumber: "162", summary: "Join Bus 5 from next Monday: 1 child", submittedDaysAgo: 4, state: "pending" as const },
  { id: "ap_leave1", campId: "camp_alder", type: "leave" as const, requesterName: "Jonas Berg", houseNumber: "133", summary: "Leave the bus programme at the end of the month", submittedDaysAgo: 5, state: "pending" as const },
  { id: "ap_exc1", campId: "camp_alder", type: "exception" as const, requesterId: "u_daniel", houseNumber: "118", summary: "Hardship: reduce to 4 shifts until the end of term", submittedDaysAgo: 6, state: "pending" as const },
  { id: "ap_rel1", campId: "camp_alder", type: "release" as const, requesterName: "Amara Nwosu", houseNumber: "101", summary: "Release Bus 2 AM tomorrow inside the 48-hour deadline", submittedDaysAgo: 0, state: "pending" as const },
  { id: "ap_roster1", campId: "camp_alder", type: "roster_adjustment" as const, requesterId: "u_sana", houseNumber: "", summary: "Bus 5 PM: start at 14:40 on Thursdays", submittedDaysAgo: 1, state: "pending" as const },
  { id: "ap_old1", campId: "camp_alder", type: "change" as const, requesterId: "u_karim", houseNumber: "214", summary: "Afternoon rides every weekday (1 child)", submittedDaysAgo: 22, state: "approved" as const, decidedBy: "Lucas Fernandes", decisionNote: "Fits Bus 2 capacity." },
  { id: "ap_old2", campId: "camp_alder", type: "change" as const, requesterId: "u_noor", houseNumber: "214", summary: "Move 1 child to Bus 2", submittedDaysAgo: 30, state: "denied" as const, decidedBy: "Sana Malik", decisionNote: "Bus 2 is at capacity on Thursdays." },
];

// ---- Manifests, discrepancies, live status and channel -----------------------------------------------------------

/** Today's statuses on Bus 2 AM (every status represented). Keys are rider ids or child ids. */
export const busManifestStatuses: { busId: string; direction: "am" | "pm"; dayOffset: number; riderId: string; status: "boarded" | "absent" | "dropped_off" | "not_riding"; by: string; minutesAfterDepart: number; reason?: string }[] = [
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "ch_layla", status: "dropped_off", by: "Grace Okafor", minutesAfterDepart: 38 },
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "ch_tobi", status: "boarded", by: "Grace Okafor", minutesAfterDepart: 12 },
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "ch_zofia", status: "absent", by: "Karim Haddad", minutesAfterDepart: 1 },
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "rd_01", status: "boarded", by: "Grace Okafor", minutesAfterDepart: 1 },
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "rd_02", status: "boarded", by: "Grace Okafor", minutesAfterDepart: 1 },
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "rd_04", status: "not_riding", by: "Parent", minutesAfterDepart: -720, reason: "Sick" },
  { busId: "bus_2", direction: "am", dayOffset: 0, riderId: "rd_07", status: "dropped_off", by: "Karim Haddad", minutesAfterDepart: 40 },
  { busId: "bus_2", direction: "pm", dayOffset: 0, riderId: "rd_04", status: "not_riding", by: "Parent", minutesAfterDepart: -300, reason: "Sick" },
  { busId: "bus_2", direction: "pm", dayOffset: 1, riderId: "ch_layla", status: "not_riding", by: "Noor Haddad", minutesAfterDepart: -900, reason: "Appointment" },
];

/** Bus 2 PM today: the roster moves from v8 to v9 on the next status write (409 roster_changed). */
export const busRosterBumps = [{ busId: "bus_2", direction: "pm" as const, dayOffset: 0, from: 8, to: 9, summary: "1 rider added, 1 removed. Block C pickup moved to 15:00.", added: ["Mila S."], removed: ["Leo M."], changed: ["Block C pickup 14:58 → 15:00"] }];
export const busRosterVersionByBus: Record<string, number> = { bus_2: 8, bus_5: 4, bus_7: 2, bus_b1: 2, bus_e1: 1 };

export const busCancelledRuns = [{ busId: "bus_7", direction: "pm" as const, dayOffset: 0, by: "Lucas Fernandes", at: "06:55", reason: "Driver unwell. Families on Bus 7 have been told." }];

export const busDiscrepancies = [
  { id: "dc_1", campId: "camp_alder", busId: "bus_2", direction: "am" as const, dayOffset: 0, type: "unlisted_rider" as const, note: "A Grade 2 boy got on at Block A and said his mum told him to. Not on today's list.", reporter: "Grace Okafor", minutesAfterDepart: 6, status: "open" as const },
  { id: "dc_2", campId: "camp_alder", busId: "bus_5", direction: "pm" as const, dayOffset: -1, type: "headcount_mismatch" as const, note: "Counted 9 on board, 10 marked Boarded.", reporter: "Tariq Aziz", minutesAfterDepart: 20, status: "resolved" as const, resolution: "One child was marked twice by mistake. Corrected on the manifest." },
];

/** Today's live posts, timed from each run's departure (only those whose time has passed are shown). */
export const busLivePosts = [
  { id: "ls_1", busId: "bus_2", direction: "am" as const, type: "departed" as const, minutesAfterDepart: -2, actorId: "u_grace", message: "Bus 2 has left Gate 1." },
  { id: "ls_2", busId: "bus_2", direction: "am" as const, type: "delay" as const, minutesAfterDepart: 10, actorId: "u_grace", message: "Traffic at the main gate. About 10 minutes late.", delayMinutes: 10, corrected: { minutesAfterDepart: 14, by: "Grace Okafor", original: "Traffic at the main gate. About 15 minutes late." } },
  { id: "ls_3", busId: "bus_2", direction: "am" as const, type: "five_minutes" as const, minutesAfterDepart: 30, actorId: "u_karim", message: "Bus 2 is 5 minutes from school." },
  { id: "ls_4", busId: "bus_2", direction: "am" as const, type: "arrived" as const, minutesAfterDepart: 44, actorId: "u_grace", message: "Bus 2 arrived at school." },
  { id: "ls_5", busId: "bus_2", direction: "pm" as const, type: "heading_home" as const, minutesAfterDepart: 0, actorId: "u_karim", message: "Bus 2 is heading home." },
  { id: "ls_6", busId: "bus_2", direction: "pm" as const, type: "five_minutes" as const, minutesAfterDepart: 8, actorId: "u_karim", message: "Bus 2 is 5 minutes from Block C.", retracted: { minutesAfterDepart: 10, by: "Karim Haddad", reason: "Posted too early: we're still at school." } },
  { id: "ls_7", busId: "bus_2", direction: "pm" as const, type: "five_minutes" as const, minutesAfterDepart: 30, actorId: "u_karim", message: "Bus 2 is 5 minutes from Block C." },
  { id: "ls_8", busId: "bus_5", direction: "am" as const, type: "departed" as const, minutesAfterDepart: 0, actorId: "u_lucas", message: "Bus 5 has left Gate 2." },
  { id: "ls_9", busId: "bus_5", direction: "am" as const, type: "arrived" as const, minutesAfterDepart: 38, actorId: "u_lucas", message: "Bus 5 arrived at school." },
  { id: "ls_10", busId: "bus_7", direction: "pm" as const, type: "cancelled" as const, minutesAfterDepart: -455, actorId: "u_lucas", message: "Bus 7 won't run this afternoon. Please collect your children from school." },
  { id: "ls_11", busId: "bus_b1", direction: "am" as const, type: "departed" as const, minutesAfterDepart: 0, actorId: "u_tom", message: "Bus 1 has left The Green." },
];

/** People who agreed to share location for ETA (BUS-07 ConsentGate) and runs with sharing on today. */
export const busEtaConsents = ["u_grace"];
export const busEtaSharing = [{ busId: "bus_2", direction: "am" as const, userId: "u_grace" }];

export const busStatusTemplates = [
  { id: "tpl_heading", campId: "camp_alder", type: "heading_home" as const, message: "{bus} is heading home." },
  { id: "tpl_five", campId: "camp_alder", type: "five_minutes" as const, message: "{bus} is 5 minutes from {stop}." },
  { id: "tpl_delay", campId: "camp_alder", type: "delay" as const, message: "{bus} is running about {minutes} minutes late." },
  { id: "tpl_departed", campId: "camp_alder", type: "departed" as const, message: "{bus} has left {stop}." },
  { id: "tpl_arrived", campId: "camp_alder", type: "arrived" as const, message: "{bus} arrived at school." },
  { id: "tpl_route", campId: "camp_alder", type: "route_change" as const, message: "{bus} is taking a different route today. Pickup at {stop} may be a few minutes later." },
  { id: "tpl_cancel", campId: "camp_alder", type: "cancelled" as const, message: "{bus} won't run on this trip. Please make other arrangements." },
  { id: "tpl_emergency", campId: "camp_alder", type: "emergency" as const, message: "Emergency on {bus}. All children are safe with the volunteers. The coordinator will call you." },
  { id: "tpl_b_heading", campId: "camp_birch", type: "heading_home" as const, message: "{bus} is heading home." },
  { id: "tpl_e_heading", campId: "camp_elm", type: "heading_home" as const, message: "{bus} is heading home." },
];

export const busChannelPosts = [
  { id: "cp_1", busId: "bus_2", kind: "roster_change" as const, version: 6, daysAgo: 10, summary: "3 riders added. Clubhouse stop added at 07:44." },
  { id: "cp_2", busId: "bus_2", kind: "roster_change" as const, version: 7, daysAgo: 5, summary: "1 rider removed. Block A pickup moved to 07:31." },
  { id: "cp_3", busId: "bus_2", kind: "announcement" as const, daysAgo: 3, authorId: "u_lucas", body: "Reminder: children need their bus card every day from next week. Spare cards are at the camp office.", urgent: false },
  { id: "cp_4", busId: "bus_2", kind: "roster_change" as const, version: 8, daysAgo: 1, summary: "2 riders added, 1 removed. Stop 4 pickup moved to 07:45." },
  { id: "cp_5", busId: "bus_2", kind: "announcement" as const, daysAgo: 0, authorId: "u_lucas", body: "Road works at Gate 1 tomorrow morning. Please use the Block A stop instead.", urgent: true },
  { id: "cp_6", busId: "bus_5", kind: "roster_change" as const, version: 4, daysAgo: 6, summary: "1 rider added. Block F pickup moved to 07:33." },
  { id: "cp_7", busId: "bus_5", kind: "announcement" as const, daysAgo: 4, authorId: "u_sana", body: "Bus 5 has a new driver from Monday. He'll introduce himself at the morning pickup.", urgent: false },
  { id: "cp_8", busId: "bus_b1", kind: "roster_change" as const, version: 2, daysAgo: 7, summary: "1 rider added." },
];

export const busNoticesSent = [
  { id: "bn_1", campId: "camp_alder", title: "Bus cards from Monday", audienceSummary: "All buses · households and volunteers", daysAgo: 4, sender: "Lucas Fernandes", urgency: "normal" as const, delivered: { households: 34, volunteers: 12, push: 29, email: 34 } },
  { id: "bn_2", campId: "camp_alder", title: "Bus 7 cancelled this afternoon", audienceSummary: "Bus 7 · PM · households", daysAgo: 0, sender: "Lucas Fernandes", urgency: "urgent" as const, delivered: { households: 8, volunteers: 0, push: 8, email: 0 } },
];

export const busAuditSeed = [
  { id: "ba_1", campId: "camp_alder", subject: "rules" as const, actor: "Lucas Fernandes", action: "Saved rules v3: claim limit per window 3 (was 4)", daysAgo: 15 },
  { id: "ba_2", campId: "camp_alder", subject: "exemptions" as const, actor: "Lucas Fernandes", action: "Granted full exemption to House 221 (Medical) until the end of term", daysAgo: 70 },
  { id: "ba_3", campId: "camp_alder", subject: "exemptions" as const, actor: "Aiko Tanaka", action: "Revoked additional shifts for House 120", reason: "Missed shifts were made up.", daysAgo: 12 },
  { id: "ba_4", campId: "camp_alder", subject: "exemptions" as const, actor: "Lucas Fernandes", action: "Granted early claim window to House 118 (Shift work)", daysAgo: 20 },
  { id: "ba_5", campId: "camp_alder", subject: "assignments" as const, actor: "Sana Malik", action: "Assigned Kavya Iyer to Bus 7 PM", daysAgo: 3 },
];

/** Rides changed by guardians this term (BUS-01 ride history). Keyed by child, day offset and direction. */
export const busRideHistory = [
  { childId: "ch_layla", dayOffset: 1, direction: "am" as const, status: "riding" as const, actor: "Noor Haddad", minutesAgo: 2000 },
  { childId: "ch_layla", dayOffset: 1, direction: "pm" as const, status: "not_riding" as const, reason: "Appointment", note: "Dentist at 15:00.", actor: "Noor Haddad", minutesAgo: 900 },
  { childId: "ch_omar", dayOffset: -3, direction: "am" as const, status: "not_riding" as const, reason: "Sick", actor: "Karim Haddad", minutesAgo: 5200, late: true },
];
