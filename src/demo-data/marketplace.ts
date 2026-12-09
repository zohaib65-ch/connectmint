// Seed: Staff marketplace (MKT-01..03). Only verified, current listings and staff ever leave the mock. Nothing here
// names an employer household, house number, address, personal phone or email.
//
// Scenarios: 27 verified listings in Stephanie (two pages at 25), one unverified listing that never shows
// (lst_unverified), one whose verification lapses a few minutes after the server starts (lst_expiring), a listing
// withdrawn between list and detail (lst_withdrawn: listed, but its detail is 404), and House 214's requests in
// every status (one sent by Karim, one accepted with a conversation). Birch Hollow has no listings.

export type TimeOfDay = "morning" | "afternoon" | "evening";
export type VerificationCheck = "id_check" | "reference_check" | "right_to_work";

export const marketplaceServices = ["Housekeeping", "Cooking", "Childcare", "Elder care", "Gardening", "Driving", "Laundry and ironing", "Pet care", "Tutoring"] as const;
export const marketplaceLanguages = ["English", "Arabic", "Tagalog", "Hindi", "Swahili", "Urdu", "Malayalam", "French"] as const;
export const staffRoles = ["Housekeeper", "Cook", "Nanny", "Caregiver", "Gardener", "Driver"] as const;

export type StaffSeed = {
  id: string;
  campId: string;
  displayName: string;
  photoUrl?: string;
  roles: string[];
  languages: string[];
  verified: boolean;
  verifiedD: number;
  expiresD?: number;
  /** Minutes after the server starts when the verification lapses. */
  expiresInMinutes?: number;
  checks: VerificationCheck[];
};

export type ListingSeed = {
  id: string;
  staffId: string;
  headline: string;
  about: string;
  services: string[];
  experienceYears?: number;
  weekdays: number[];
  timesOfDay: TimeOfDay[];
  listedD: number;
  /** Shown in the list response that was already loaded, then 404 on the detail page. */
  withdrawnOnDetail?: boolean;
  active: boolean;
};

const NAMES = [
  "Ana Reyes", "Samuel Otieno", "Rosa Dela Cruz", "Grace Wanjiru", "Lina Haddad", "Mercy Achieng", "Priya Sharma", "Joseph Mutua",
  "Elena Cruz", "Fatou Diallo", "Hassan Ali", "Teresa Lim", "Nimmi Perera", "Daniel Kiprop", "Sunita Rao", "Maria Lopez",
  "Ahmed Saeed", "Jasmine Bautista", "Esther Njeri", "Ravi Pillai", "Amina Yusuf", "Carmen Diaz", "Wanjiku Kamau", "Kofi Asante",
  "Leah Mendoza", "Faisal Khan", "Irene Mwangi", "Bilal Siddiqui", "Gloria Santos", "Thomas Ouma", "Nadia Farouk", "Imran Qureshi",
];

const roleFor = (i: number) => [staffRoles[i % 6]!, ...(i % 3 === 0 ? [staffRoles[(i + 2) % 6]!] : [])];
const langsFor = (i: number) => ["English", marketplaceLanguages[1 + (i % 7)]!];
const servicesFor = (i: number) => [marketplaceServices[i % 9]!, marketplaceServices[(i + 3) % 9]!, ...(i % 2 === 0 ? [marketplaceServices[(i + 5) % 9]!] : [])];

export const staffSeeds: StaffSeed[] = NAMES.map((name, i) => ({
  id: i === 0 ? "stf_ana" : i === 1 ? "stf_samuel" : i === 2 ? "u_rosa" : `stf_${i}`,
  campId: "camp_alder",
  displayName: name,
  roles: roleFor(i),
  languages: langsFor(i),
  verified: i !== 29,
  verifiedD: -10 - i * 4,
  expiresD: 365 - i * 4,
  expiresInMinutes: i === 28 ? 5 : undefined,
  checks: i % 4 === 0 ? ["id_check", "reference_check", "right_to_work"] : i % 2 === 0 ? ["id_check", "reference_check"] : ["id_check"],
}));

const HEADLINES = [
  "Experienced caregiver for elderly family members",
  "Gardener and weekend driver",
  "Weekend cook for family dinners",
  "Nanny with first-aid training",
  "Housekeeping and laundry, mornings",
  "After-school childcare and homework help",
];

/** The first 30 staff have listings: 27 verified, plus the expiring one, the withdrawn one and the unverified one. */
export const listingSeeds: ListingSeed[] = NAMES.slice(0, 30).map((_, i) => ({
  id: i === 0 ? "lst_ana" : i === 1 ? "lst_samuel" : i === 2 ? "lst_rosa" : i === 28 ? "lst_expiring" : i === 29 ? "lst_unverified" : i === 27 ? "lst_withdrawn" : `lst_${i}`,
  staffId: i === 0 ? "stf_ana" : i === 1 ? "stf_samuel" : i === 2 ? "u_rosa" : `stf_${i}`,
  headline: i === 0 ? "Experienced caregiver for elderly family members" : i === 1 ? "Gardener and weekend driver" : i === 2 ? "Weekend cook for family dinners" : HEADLINES[i % 6]!,
  about:
    i === 0
      ? "I have cared for elderly people for eight years, including after hospital stays. I help with meals, medicines on schedule, short walks and company. I'm calm, patient and on time."
      : "I work carefully and keep to agreed times. I'm happy to meet first so we can agree the tasks and hours that suit your household.",
  services: i === 0 ? ["Elder care", "Cooking", "Housekeeping"] : i === 1 ? ["Gardening", "Driving"] : i === 2 ? ["Cooking"] : servicesFor(i),
  experienceYears: i % 5 === 4 ? undefined : 2 + (i % 9),
  weekdays: i % 2 === 0 ? [1, 2, 3, 4, 5] : [5, 6, 7],
  timesOfDay: i % 3 === 0 ? ["morning", "afternoon"] : i % 3 === 1 ? ["afternoon", "evening"] : ["morning"],
  listedD: -3 - i * 3,
  withdrawnOnDetail: i === 27,
  active: true,
}));

export type ContactRequestSeed = {
  id: string;
  householdId: string;
  listingId: string;
  service: string;
  weekdays?: number[];
  startD?: number;
  message: string;
  status: "sent" | "accepted" | "declined" | "withdrawn" | "expired";
  sentById: string;
  sentD: number;
  decidedD?: number;
  conversationId?: string;
};

export const contactRequestSeeds: ContactRequestSeed[] = [
  { id: "cr_ana", householdId: "hh_214", listingId: "lst_ana", service: "Elder care", weekdays: [1, 3, 5], startD: 10, message: "My father is staying with us for two months and needs help with meals and short walks on weekday mornings.", status: "sent", sentById: "u_karim", sentD: -2 },
  { id: "cr_rosa", householdId: "hh_214", listingId: "lst_rosa", service: "Cooking", weekdays: [6], message: "Could you cook for a family dinner of eight people on Saturday evenings this month?", status: "accepted", sentById: "u_noor", sentD: -9, decidedD: -8, conversationId: "cv_rosa" },
  { id: "cr_3", householdId: "hh_214", listingId: "lst_3", service: "Childcare", message: "Looking for after-school help two afternoons a week for our two children.", status: "declined", sentById: "u_noor", sentD: -20, decidedD: -18 },
  { id: "cr_4", householdId: "hh_214", listingId: "lst_4", service: "Housekeeping", message: "We need help with a deep clean before guests arrive next month.", status: "withdrawn", sentById: "u_noor", sentD: -25, decidedD: -24 },
  { id: "cr_5", householdId: "hh_214", listingId: "lst_5", service: "Gardening", message: "Our garden needs weekly care: watering, trimming and some planting.", status: "expired", sentById: "u_karim", sentD: -40, decidedD: -26 },
];
