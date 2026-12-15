// M3 Batch 4 staff marketplace and hiring seed (docs/api-contract.md § Staff hiring). Day offsets (`d`) are relative to
// "today" in the hiring household's time zone. Read only by src/lib/api (ESLint blocks it elsewhere).
//
// - Providers: authorized agencies and independent workers verified by CollabMint. One provider is NOT authorized:
//   its listing is never returned, to show the directory lists authorized providers only.
// - Asante household: Grace Owusu is at reference and qualification checks (two references, one still pending);
//   Amelia Brooks has a contact request waiting for her consent.
// - Varga household: also considering Grace, with its own private notes. Asante never sees them (privacy check).

export type SeedProvider = { id: string; name: string; kind: "agency" | "independent"; city: string; authorized: boolean; verifiedD: number };

export const seedProviders: SeedProvider[] = [
  { id: "prv_hearth", name: "Hearth & Home Agency", kind: "agency", city: "San Francisco Bay Area", authorized: true, verifiedD: -400 },
  { id: "prv_carefirst", name: "CareFirst Nannies", kind: "agency", city: "Palo Alto, CA", authorized: true, verifiedD: -220 },
  { id: "prv_independent", name: "Independent, verified by CollabMint", kind: "independent", city: "Various", authorized: true, verifiedD: -90 },
  { id: "prv_unvetted", name: "QuickHelp Listings", kind: "agency", city: "Online", authorized: false, verifiedD: 0 },
];

export type SeedListing = {
  id: string;
  providerId: string;
  name: string;
  headline: string;
  jobRoles: ("housekeeper" | "cook" | "driver" | "gardener" | "nanny" | "caregiver" | "other")[];
  availability: "full_time" | "part_time" | "live_in" | "occasional";
  city: string;
  yearsExperience: number;
  languages: string[];
  skills: string[];
  about: string;
  rateFromMinor: number;
  listedD: number;
  /** Shared with a household only after the candidate consents. */
  contact: { email: string; phone: string };
  /** Offered for checks after consent: names only on the listing, answers recorded by the hiring household. */
  references: { name: string; relation: string }[];
  qualifications: string[];
};

export const seedListings: SeedListing[] = [
  {
    id: "lst_grace",
    providerId: "prv_hearth",
    name: "Grace Owusu",
    headline: "Private cook, West African and Mediterranean",
    jobRoles: ["cook"],
    availability: "part_time",
    city: "San Jose, CA",
    yearsExperience: 9,
    languages: ["English", "Twi"],
    skills: ["Meal planning", "Allergy-aware cooking", "Batch cooking", "Dinner parties"],
    about: "I cook for busy families: weekly meal prep, dinner parties and special diets. I plan menus with you and shop to a budget.",
    rateFromMinor: 3500,
    listedD: -60,
    contact: { email: "grace.owusu@workers.example", phone: "+1 408 555 0190" },
    references: [
      { name: "The Mensah family", relation: "Employer, 4 years" },
      { name: "Bayview Catering", relation: "Head chef, 2 years" },
    ],
    qualifications: ["Food handler certificate"],
  },
  {
    id: "lst_amelia",
    providerId: "prv_carefirst",
    name: "Amelia Brooks",
    headline: "Nanny for school-age children, first aid certified",
    jobRoles: ["nanny"],
    availability: "part_time",
    city: "Mountain View, CA",
    yearsExperience: 6,
    languages: ["English", "Spanish"],
    skills: ["School runs", "Homework help", "First aid", "Swimming"],
    about: "Calm, organised and outdoorsy. I've looked after children aged 4 to 14 and love helping with homework and sports.",
    rateFromMinor: 3000,
    listedD: -30,
    contact: { email: "amelia.b@workers.example", phone: "+1 650 555 0123" },
    references: [{ name: "The Park family", relation: "Employer, 3 years" }],
    qualifications: ["Paediatric first aid", "Driving licence"],
  },
  {
    id: "lst_marco",
    providerId: "prv_hearth",
    name: "Marco Silva",
    headline: "Family driver, 12 years without an incident",
    jobRoles: ["driver"],
    availability: "full_time",
    city: "Palo Alto, CA",
    yearsExperience: 12,
    languages: ["English", "Portuguese"],
    skills: ["School runs", "Airport transfers", "Vehicle care"],
    about: "Punctual and discreet. I look after the cars as well as the passengers.",
    rateFromMinor: 3200,
    listedD: -14,
    contact: { email: "marco.silva@workers.example", phone: "+1 650 555 0144" },
    references: [{ name: "The Lee family", relation: "Employer, 7 years" }],
    qualifications: ["Commercial driving licence"],
  },
  {
    id: "lst_hana",
    providerId: "prv_carefirst",
    name: "Hana Sato",
    headline: "Housekeeper for larger homes",
    jobRoles: ["housekeeper"],
    availability: "full_time",
    city: "Redwood City, CA",
    yearsExperience: 8,
    languages: ["English", "Japanese"],
    skills: ["Deep cleaning", "Laundry and ironing", "Organising", "Guest preparation"],
    about: "I run households with checklists and keep everything guest-ready.",
    rateFromMinor: 2800,
    listedD: -45,
    contact: { email: "hana.sato@workers.example", phone: "+1 650 555 0166" },
    references: [{ name: "The Gupta family", relation: "Employer, 5 years" }],
    qualifications: [],
  },
  {
    id: "lst_tomas",
    providerId: "prv_independent",
    name: "Tomás Rivera",
    headline: "Gardener and outdoor maintenance",
    jobRoles: ["gardener", "other"],
    availability: "occasional",
    city: "Lake Tahoe, CA",
    yearsExperience: 15,
    languages: ["English", "Spanish"],
    skills: ["Hedges and lawns", "Irrigation", "Snow clearing", "Dock upkeep"],
    about: "Seasonal and weekly garden care around Lake Tahoe.",
    rateFromMinor: 4000,
    listedD: -7,
    contact: { email: "tomas.r@workers.example", phone: "+1 530 555 0101" },
    references: [{ name: "Tahoe Shores HOA", relation: "Contractor, 6 years" }],
    qualifications: ["Pesticide applicator licence"],
  },
  {
    id: "lst_unvetted",
    providerId: "prv_unvetted",
    name: "Sam Taylor",
    headline: "Anything around the house",
    jobRoles: ["housekeeper", "driver"],
    availability: "occasional",
    city: "Online",
    yearsExperience: 1,
    languages: ["English"],
    skills: [],
    about: "Not shown: the provider isn't authorized.",
    rateFromMinor: 1500,
    listedD: -2,
    contact: { email: "sam@example.com", phone: "+1 555 0100" },
    references: [],
    qualifications: [],
  },
];

export type SeedApplication = {
  id: string;
  householdId: string;
  listingId: string;
  stage: "consent" | "interview" | "checks" | "offer" | "assignment";
  requestedD: number;
  requestedBy: string;
  message: string;
  consent?: { status: "pending" | "granted"; d?: number };
  interview?: { d: number; time: string; mode: "in_person" | "video" | "phone"; location?: string; outcome?: "passed"; notes?: string };
  checks?: { kind: "reference" | "qualification"; label: string; status: "pending" | "verified"; detail?: string; d?: number }[];
  notes: { by: string; body: string; d: number }[];
};

export const seedApplications: SeedApplication[] = [
  {
    id: "app_grace",
    householdId: "hhs_asante",
    listingId: "lst_grace",
    stage: "checks",
    requestedD: -12,
    requestedBy: "u_adjoa",
    message: "We're looking for a cook three evenings a week, mostly family dinners and the odd party.",
    consent: { status: "granted", d: -10 },
    interview: { d: -6, time: "17:30", mode: "in_person", location: "Main house", outcome: "passed", notes: "Cooked a tasting menu. Great with dietary needs; happy with Tue, Thu and Sat." },
    checks: [
      { kind: "reference", label: "The Mensah family (employer, 4 years)", status: "verified", detail: "Spoke to Mrs Mensah: reliable, creative, would hire again.", d: -4 },
      { kind: "reference", label: "Bayview Catering (head chef, 2 years)", status: "pending" },
      { kind: "qualification", label: "Food handler certificate", status: "verified", detail: "Certificate seen, valid until next year.", d: -5 },
    ],
    notes: [
      { by: "u_adjoa", body: "Samuel could use help on party nights; Grace could cover Saturdays at the lake house.", d: -6 },
      { by: "u_kofi", body: "Check she's fine driving to Tahoe some weekends.", d: -5 },
    ],
  },
  {
    id: "app_amelia",
    householdId: "hhs_asante",
    listingId: "lst_amelia",
    stage: "consent",
    requestedD: -1,
    requestedBy: "u_kofi",
    message: "Hi Amelia, we need after-school help for our son (16) twice a week while David is away.",
    consent: { status: "pending" },
    notes: [],
  },
  // Another household's private hiring record for the same candidate. Never returned to the Asante household.
  {
    id: "app_varga_grace",
    householdId: "hhs_varga",
    listingId: "lst_grace",
    stage: "interview",
    requestedD: -3,
    requestedBy: "u_petra",
    message: "Do you cook Hungarian food? Two days a week.",
    consent: { status: "granted", d: -2 },
    notes: [{ by: "u_petra", body: "Private: asked for a higher rate than listed; prefers weekends.", d: -2 }],
  },
];
