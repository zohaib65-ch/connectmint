// M4 Batch 5 Connect Marketplace and cross-suite seed (docs/api-contract.md § Connect Marketplace). Day offsets (`d`)
// are relative to "today" when the mock store is built. Read only by src/lib/api (ESLint blocks it elsewhere).
//
// Four providers with different visibility:
// - Harbor & Pine Cleaning (on CollabMint, staffing agency, verified): CampConnect and HomeConnect.
// - Saffron Table Catering (contact-only): CampConnect; one resident report waiting at Stephanie camp.
// - Swift Coaches (on CollabMint, verification requested): CampConnect; runs the North loop bus route.
// - Bright Path Tutoring (contact-only, verified): HomeConnect, and waiting for approval at Stephanie camp.
//
// Workflows: an event vendor request at the quote stage (Samir, social coordinator, limit AED 2,000), a finished
// resident request (Noor), a weekly household clean in progress under an active grant (Asante household), a revoked
// grant (Varga household) and the North loop transport link (Lucas, bus coordinator).

import type { GrantScope, ListingVisibility, ModerationStatus, ProviderKind, RequestKind, RequestStatus, VerificationStatus } from "@/lib/api/domains/connect/types";

export const CONNECT_CATEGORIES = ["Cleaning", "Catering", "Transport", "Tutoring", "Photography", "Repairs", "Gardening", "Childcare", "Cooking"];

export const seedMarketProfiles: Record<string, { categories: string[]; visibility: ListingVisibility[]; photos: string[]; kind: ProviderKind; verification: VerificationStatus }> = {
  "harbor-pine": { categories: ["Cleaning"], visibility: ["campconnect", "homeconnect"], photos: ["Crew at Bay Square offices", "Rope-access window team", "Kitchen degrease, before and after"], kind: "agency", verification: "verified" },
  "saffron-table": { categories: ["Catering", "Cooking"], visibility: ["campconnect"], photos: ["Family buffet set-up", "BBQ station at a community fair"], kind: "company", verification: "none" },
  "swift-coaches": { categories: ["Transport"], visibility: ["campconnect"], photos: ["Coach 12 at the depot", "Driver safety briefing"], kind: "company", verification: "requested" },
  "bright-path-tutoring": { categories: ["Tutoring"], visibility: ["campconnect", "homeconnect"], photos: ["Maths session at home"], kind: "sole_trader", verification: "verified" },
};

/** Listing moderation per audience (a camp id, or "homeconnect"). Anything not listed is approved. */
export const seedModeration: [slug: string, audience: string, status: ModerationStatus, submittedD: number][] = [["bright-path-tutoring", "camp_alder", "pending", -2]];
export const seedListingReports: [id: string, slug: string, audience: string, reason: string, by: string, d: number][] = [["rep_1", "saffron-table", "camp_alder", "The prices on the listing look out of date.", "Priya S.", -1]];

export const seedProviderReviews: [id: string, slug: string, author: string, rating: 1 | 2 | 3 | 4 | 5, text: string, d: number, suite: ListingVisibility][] = [
  ["rv_1", "harbor-pine", "Elena N.", 5, "Spotless villa clean, on time and careful with our things.", -30, "homeconnect"],
  ["rv_2", "harbor-pine", "Karim B.", 4, "Good office clean after the committee open day. Slightly late arriving.", -55, "campconnect"],
  ["rv_4", "saffron-table", "Daniel O.", 5, "Fed 220 people at the spring fair. Great vegetarian options.", -120, "campconnect"],
  ["rv_5", "saffron-table", "Marta L.", 4, "Tasty food; the dessert table arrived a little late.", -80, "campconnect"],
  ["rv_6", "bright-path-tutoring", "Adjoa A.", 5, "Our son's maths confidence is back. Clear weekly notes.", -40, "homeconnect"],
  ["rv_7", "bright-path-tutoring", "Grace H.", 5, "Patient and well prepared.", -14, "homeconnect"],
  ["rv_8", "swift-coaches", "Lucas F.", 4, "Reliable school runs. Coach 14 was swapped once at short notice.", -25, "campconnect"],
];

export type SeedConnectRequest = {
  id: string;
  number: string;
  kind: RequestKind;
  providerSlug: string;
  suite: "campconnect" | "homeconnect";
  tenantId: string;
  requesterId: string;
  title: string;
  category: string;
  details: string;
  scope: string[];
  preferredD: number;
  recurring: "weekly" | "fortnightly" | "monthly" | null;
  address?: string;
  event?: { title: string; d: number; budgetMinor: number; committedMinor: number };
  status: RequestStatus;
  quote?: { amountMinor: number; note: string; validD: number; d: number };
  booking?: { d: number; start: string; end: string; staffIds: string[]; resourceIds: string[] };
  updates: [d: number, by: string, text: string, shared: boolean][];
  invoice?: { number: string; amountMinor: number; issuedD: number; status: "sent" | "paid"; paidD?: number; method?: string };
  review?: { id: string; author: string; rating: 1 | 2 | 3 | 4 | 5; text: string; d: number };
  grantId: string;
  createdD: number;
};

export const seedConnectRequests: SeedConnectRequest[] = [
  {
    id: "cr_evt_1",
    number: "CR-2101",
    kind: "event_vendor",
    providerSlug: "harbor-pine",
    suite: "campconnect",
    tenantId: "camp_alder",
    requesterId: "u_samir",
    title: "Winter family fair: set-up and clean-up",
    category: "Cleaning",
    details: "Clean the community hall and lawn before the fair (from 8:00) and after it closes at 21:00. About 300 guests.",
    scope: ["Community hall", "Lawn and play area", "Waste removal"],
    preferredD: 12,
    recurring: null,
    event: { title: "Winter family fair", d: 12, budgetMinor: 600000, committedMinor: 240000 },
    status: "requested",
    updates: [],
    grantId: "gr_evt_1",
    createdD: -1,
  },
  {
    id: "cr_res_1",
    number: "CR-2088",
    kind: "resident",
    providerSlug: "harbor-pine",
    suite: "campconnect",
    tenantId: "camp_alder",
    requesterId: "u_noor",
    title: "Deep clean before family visit",
    category: "Cleaning",
    details: "Three-bedroom house, kitchen and two bathrooms. Pets in the garden.",
    scope: ["Kitchen", "Two bathrooms", "Three bedrooms", "Living areas"],
    preferredD: -10,
    recurring: null,
    status: "paid",
    quote: { amountMinor: 85000, note: "Two technicians, about 4 hours. Materials included.", validD: -8, d: -15 },
    booking: { d: -10, start: "09:00", end: "13:00", staffIds: ["m_hp_sofia", "m_hp_rafael"], resourceIds: ["rs_hp_van1"] },
    updates: [
      [-10, "Harbor & Pine Cleaning", "Team on the way, arriving about 9:00.", true],
      [-10, "Marcus Lee", "Rafael to take the steam cleaner.", false],
      [-10, "Harbor & Pine Cleaning", "Finished. Photos of the kitchen and bathrooms attached to the job sheet.", true],
    ],
    invoice: { number: "INV-H-2088", amountMinor: 85000, issuedD: -9, status: "paid", paidD: -6, method: "Card" },
    review: { id: "rv_3", author: "Noor A.", rating: 5, text: "Thorough and friendly. The kitchen has never looked better.", d: -5 },
    grantId: "gr_res_1",
    createdD: -16,
  },
  {
    id: "cr_hh_1",
    number: "CR-2095",
    kind: "household",
    providerSlug: "harbor-pine",
    suite: "homeconnect",
    tenantId: "hhs_asante",
    requesterId: "u_adjoa",
    title: "Weekly home clean",
    category: "Cleaning",
    details: "Weekly clean on Tuesdays. Use the side gate; the dog stays in the garden.",
    scope: ["Kitchen", "Living areas", "Three bedrooms", "Two bathrooms", "Laundry (folding only)"],
    preferredD: 0,
    recurring: "weekly",
    address: "18 Mesa Road (side gate)",
    status: "in_progress",
    quote: { amountMinor: 38000, note: "Per visit, one technician, 3 hours. Weekly contract, cancel any time with a week's notice.", validD: -14, d: -20 },
    booking: { d: 0, start: "09:00", end: "12:00", staffIds: ["m_hp_lina"], resourceIds: [] },
    updates: [
      [-7, "Harbor & Pine Cleaning", "Visit 2 done. The oven needs a deep clean; we can add it next week.", true],
      [-7, "Ama Osei", "Lina covers this contract from Marina.", false],
      [0, "Harbor & Pine Cleaning", "Lina has arrived and started.", true],
    ],
    grantId: "gr_hh_1",
    createdD: -21,
  },
  {
    id: "cr_hh_2",
    number: "CR-2042",
    kind: "household",
    providerSlug: "harbor-pine",
    suite: "homeconnect",
    tenantId: "hhs_varga",
    requesterId: "u_petra",
    title: "One-off clean before guests",
    category: "Cleaning",
    details: "Two-bedroom flat, windows inside only.",
    scope: ["Two bedrooms", "Kitchen", "Bathroom", "Windows (inside)"],
    preferredD: -18,
    recurring: null,
    address: "Flat 4, 12 Király utca",
    status: "paid",
    quote: { amountMinor: 42000, note: "One technician, about 3 hours.", validD: -20, d: -24 },
    booking: { d: -18, start: "10:00", end: "13:00", staffIds: ["m_hp_sofia"], resourceIds: [] },
    updates: [[-18, "Harbor & Pine Cleaning", "All done.", true]],
    invoice: { number: "INV-H-2042", amountMinor: 42000, issuedD: -17, status: "paid", paidD: -15, method: "Bank transfer" },
    grantId: "gr_hh_2",
    createdD: -25,
  },
];

export type SeedGrant = {
  id: string;
  purpose: string;
  source: { suite: "campconnect" | "homeconnect"; tenantId: string };
  destination: { suite: "businessconnect"; tenantId: string };
  scopes: GrantScope[];
  authorisedBy: string;
  authorisedD: number;
  expiresD?: number;
  revoked?: { d: number; by: string; reason: string };
  requestIds: string[];
};

export const seedGrants: SeedGrant[] = [
  { id: "gr_evt_1", purpose: "Event vendor: Winter family fair", source: { suite: "campconnect", tenantId: "camp_alder" }, destination: { suite: "businessconnect", tenantId: "biz_harbor" }, scopes: ["event_details", "service_request", "status_updates", "invoices"], authorisedBy: "u_samir", authorisedD: -1, expiresD: 45, requestIds: ["cr_evt_1"] },
  { id: "gr_res_1", purpose: "Resident service request", source: { suite: "campconnect", tenantId: "camp_alder" }, destination: { suite: "businessconnect", tenantId: "biz_harbor" }, scopes: ["contact_name", "service_request", "status_updates", "invoices"], authorisedBy: "u_noor", authorisedD: -16, expiresD: 20, requestIds: ["cr_res_1"] },
  { id: "gr_hh_1", purpose: "Weekly home clean (recurring contract)", source: { suite: "homeconnect", tenantId: "hhs_asante" }, destination: { suite: "businessconnect", tenantId: "biz_harbor" }, scopes: ["service_address", "service_request", "schedule_updates", "invoices"], authorisedBy: "u_adjoa", authorisedD: -21, expiresD: 344, requestIds: ["cr_hh_1"] },
  { id: "gr_hh_2", purpose: "One-off clean", source: { suite: "homeconnect", tenantId: "hhs_varga" }, destination: { suite: "businessconnect", tenantId: "biz_harbor" }, scopes: ["service_address", "service_request", "schedule_updates", "invoices"], authorisedBy: "u_petra", authorisedD: -25, expiresD: 340, revoked: { d: -3, by: "Petra Varga", reason: "We don't need the service any more." }, requestIds: ["cr_hh_2"] },
  { id: "gr_tr_1", purpose: "Bus duty transport: North loop", source: { suite: "campconnect", tenantId: "camp_alder" }, destination: { suite: "businessconnect", tenantId: "biz_swift" }, scopes: ["route_stops", "pickup_times", "rider_counts", "driver_vehicle", "invoices"], authorisedBy: "u_lucas", authorisedD: -60, expiresD: 120, requestIds: [] },
];

/** Delegated spending limits for approving vendor quotes without a Camp Admin step (minor units, camp currency). */
export const connectSpendLimits: Record<string, number> = { u_samir: 200000, u_yasmin: 100000 };

export const seedTransportLinks: { id: string; campId: string; routeId: string; routeName: string; providerId: string; grantId: string; days: string; driverId?: string; vehicleId?: string; invoices: [string, string, number, "sent" | "paid"][] }[] = [
  {
    id: "tl_north",
    campId: "camp_alder",
    routeId: "route_north",
    routeName: "North loop",
    providerId: "biz_swift",
    grantId: "gr_tr_1",
    days: "Mon–Fri",
    driverId: "m_sw_bilal",
    vehicleId: "veh_c12",
    invoices: [
      ["SW-INV-0311", "Last month", 1400000, "paid"],
      ["SW-INV-0342", "This month", 1400000, "sent"],
    ],
  },
];

export const seedVehicles: { id: string; businessId: string; name: string; plate: string; seats: number; lastD: number; nextD: number; status: "ok" | "due" | "off_road"; log: [d: number, kind: string, note: string, by: string][] }[] = [
  { id: "veh_c12", businessId: "biz_swift", name: "Coach 12", plate: "Dubai N 48213", seats: 35, lastD: -40, nextD: 50, status: "ok", log: [[-40, "Service", "Full service, tyres rotated.", "Yusra Haddad"]] },
  { id: "veh_c14", businessId: "biz_swift", name: "Coach 14", plate: "Dubai K 10977", seats: 35, lastD: -170, nextD: 4, status: "due", log: [[-170, "Service", "Full service.", "Yusra Haddad"], [-25, "Defect", "Air conditioning weak at the back; swapped off the North loop for a day.", "Bilal Ahmed"]] },
  { id: "veh_m3", businessId: "biz_swift", name: "Minibus 3", plate: "Dubai R 55120", seats: 16, lastD: -3, nextD: -2, status: "off_road", log: [[-3, "Repair", "Brake pads replaced; waiting for the annual inspection.", "Yusra Haddad"]] },
];
