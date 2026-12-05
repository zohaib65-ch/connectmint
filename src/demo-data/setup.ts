// Seed for the setup wizard and resident onboarding (docs/screens.md SET-01..05, ONB-01..04 "Mock scenarios").
//
// Scenarios covered:
// - Plans: Starter, Plus, Premium (self-serve, 30-day trial, monthly and annual prices in minor units), Enterprise (contact).
// - Slug `palm-grove` is taken (suggestion `palm-grove-2`); every existing camp slug is taken too.
// - Alder Grove: a Plus draft camp with one facility, two planned committees, no policies, three held invitations,
//   one sent co-admin invitation and one held enrollment code; every publish requirement met.
// - Birch Hollow: already published (409 already_published), so its branding stays unchanged by Alder's setup.
// - Camps created in SET-01 start draft with no contact email (publish blocked) and no households (house error).
//   A created camp whose slug contains "retry" fails its first publish with 503 and succeeds on the retry.
// - Residents on first sign-in: Noor (guardian, two adults, two children), Priya (no children), Ama (Birch).
//   Karim has an open correction. Noor's checklist has 8 items with 3 done and 1 manual; Aiko's is fully done.

import type { PlanKey } from "@/lib/entitlements/plans";
import { featuresForPlan } from "@/lib/entitlements/plans";
import type {
  CampProfile,
  EnrollmentCode,
  HouseholdCorrection,
  Invitation,
  OnboardingStepKey,
  OnboardingStepStatus,
  Plan,
  PlannedCommittee,
  SetupFacility,
  SetupStepKey,
  SetupStepStatus,
  WelcomeChecklistItem,
} from "@/lib/api/domains/setup/types";

const price = (amountMinor: number) => ({ amountMinor, currency: "USD" });

export const planCatalog: Plan[] = [
  {
    key: "starter",
    name: "Starter",
    description: "The resident portal for smaller camps.",
    highlights: ["Resident portal and directory", "Events, wall and messaging", "Camp Guide and map", "Maintenance requests"],
    features: featuresForPlan("starter"),
    prices: [
      { cycle: "monthly", amount: price(9900) },
      { cycle: "annual", amount: price(99000) },
    ],
    trialDays: 30,
    selfServe: true,
  },
  {
    key: "plus",
    name: "Plus",
    description: "Everything in Starter, plus the tools busy camps run on.",
    highlights: ["Everything in Starter", "Facilities and bookings", "School bus duty", "Committee finance", "School information"],
    features: featuresForPlan("plus"),
    prices: [
      { cycle: "monthly", amount: price(24900) },
      { cycle: "annual", amount: price(249000) },
    ],
    trialDays: 30,
    selfServe: true,
  },
  {
    key: "premium",
    name: "Premium",
    description: "Everything in Plus, with Connect AI and advanced reports.",
    highlights: ["Everything in Plus", "Connect AI assistant", "Advanced reports", "Integrations and automation"],
    features: featuresForPlan("premium"),
    prices: [
      { cycle: "monthly", amount: price(44900) },
      { cycle: "annual", amount: price(449000) },
    ],
    trialDays: 30,
    selfServe: true,
  },
  {
    key: "enterprise",
    name: "Enterprise",
    description: "For operators running several camps, with single sign-on and custom policies.",
    highlights: ["Several camps under one account", "Single sign-on", "Custom policy categories"],
    features: featuresForPlan("enterprise"),
    prices: [],
    trialDays: 0,
    selfServe: false,
    contactUrl: "https://connectmint.example/contact",
  },
];

/** Slugs reserved in addition to existing camps. */
export const takenSlugs = ["palm-grove", "setup", "admin", "platform"];

export type SeedSetup = {
  plan?: PlanKey;
  status: "draft" | "published";
  publishedAt?: string;
  trialEndsAt: string;
  steps: Record<SetupStepKey, SetupStepStatus>;
  facilities: SetupFacility[];
  plannedCommittees: PlannedCommittee[];
  profile: Omit<CampProfile, "version">;
  invitations: Invitation[];
  codes: EnrollmentCode[];
};

const code = (campSlug: string, id: string, label: string, value: string, status: EnrollmentCode["status"]): EnrollmentCode => ({
  id,
  label,
  code: value,
  uses: 0,
  maxUses: 40,
  expiresAt: "2027-01-31",
  status,
  joinUrl: `/join#code=${value}`,
  qrImageUrl: `/mock/qr/${campSlug}-${id}.svg`,
  requireAdminVerification: true,
});

export const seedSetups: Record<string, SeedSetup> = {
  camp_alder: {
    status: "draft",
    trialEndsAt: "2026-12-24T00:00:00Z",
    steps: { brand: "complete", structure: "not_started", invite: "not_started" },
    facilities: [{ id: "fac_lagoon_pool", name: "Lagoon pool", type: "pool", capacity: 40, status: "inactive" }],
    plannedCommittees: [
      { name: "Social committee", type: "social", visibility: "public" },
      { name: "Welcome Wagon", type: "welcome", visibility: "public" },
    ],
    profile: {
      displayName: "Alder Grove",
      tagline: "A family community of 180 homes on the edge of Dubai's Al Barsha district.",
      about: "Alder Grove opened in 2019 and is home to families from more than 30 countries.",
      welcomeMessage: "Welcome to Alder Grove. Start with the community rules, then say hello on the wall.",
      contactEmail: "office@alder.example",
      address: "Alder Grove, Al Barsha South, Dubai",
    },
    invitations: [
      {
        id: "inv_a1",
        email: "lina.sabbagh@alder.example",
        role: "resident",
        roleLabel: "Resident",
        houseNumber: "214",
        status: "held",
        createdAt: "2026-11-20T09:12:00Z",
      },
      {
        id: "inv_a2",
        email: "hiroshi.sato@alder.example",
        role: "resident",
        roleLabel: "Resident",
        houseNumber: "305",
        status: "held",
        createdAt: "2026-11-20T09:12:00Z",
      },
      {
        id: "inv_a3",
        email: "chloe.martin@alder.example",
        role: "resident",
        roleLabel: "Resident",
        houseNumber: "118",
        status: "held",
        createdAt: "2026-11-21T14:40:00Z",
      },
      {
        id: "inv_a4",
        email: "yusuf.demir@alder.example",
        role: "camp_admin",
        roleLabel: "Camp admin",
        status: "sent",
        createdAt: "2026-11-19T08:05:00Z",
      },
    ],
    codes: [code("alder", "enc_a1", "Phase 2 households", "ALDER-7KQ2", "held")],
  },
  camp_birch: {
    status: "published",
    publishedAt: "2026-03-02T10:00:00Z",
    trialEndsAt: "2026-04-01T00:00:00Z",
    steps: { brand: "complete", structure: "complete", invite: "complete" },
    facilities: [],
    plannedCommittees: [],
    profile: {
      displayName: "Birch Hollow",
      tagline: "A quiet residential close of 64 homes in south-west London.",
      contactEmail: "hello@birch.example",
    },
    invitations: [],
    codes: [code("birch", "enc_b1", "Open enrolment", "BIRCH-3MZ8", "active")],
  },
};

/** Residents on their first sign-in; everyone else with a household has finished onboarding. */
export const pendingOnboarding = ["camp_alder:u_yusuf", "camp_birch:u_ama"];

export const doneOnboarding = (): Record<OnboardingStepKey, OnboardingStepStatus> => ({
  household: "complete",
  privacy: "complete",
  interests: "complete",
});

export const seedCorrections: Record<string, HouseholdCorrection[]> = {
  "camp_alder:u_karim": [
    {
      id: "cor_k1",
      field: "phone",
      requestedValue: "Update my mobile number",
      note: "I changed provider last month.",
      status: "open",
      createdAt: "2026-11-24T07:30:00Z",
    },
  ],
};

/** Hrefs are relative to the camp base (/c/[slug]). */
export const checklistTemplate: Omit<WelcomeChecklistItem, "done" | "doneAt">[] = [
  {
    key: "rules",
    label: "Read the community rules",
    description: "Quiet hours, pool times and parking in one place.",
    href: "/guide",
    manual: false,
  },
  { key: "map", label: "Find your way around", description: "Open the camp map to see facilities and gates.", href: "/map", manual: false },
  {
    key: "notifications",
    label: "Turn on notifications",
    description: "Get bus updates and urgent notices on this device.",
    href: "/account/notifications",
    manual: false,
  },
  {
    key: "groups",
    label: "Join a resident group",
    description: "Groups bring neighbours with the same interests together.",
    href: "/groups",
    manual: false,
  },
  { key: "wall", label: "Say hello on the wall", description: "Introduce your household to the community.", href: "/wall", manual: false },
  { key: "profile", label: "Add a photo and short bio", description: "Help neighbours recognise you.", href: "/account", manual: false },
  {
    key: "calendar",
    label: "Check what's on this week",
    description: "Events, meetings and bus duty in one calendar.",
    href: "/calendar",
    manual: false,
  },
  {
    key: "access_card",
    label: "Collect your access card",
    description: "Pick up your gate and facility card from the camp office.",
    href: "/guide",
    manual: true,
  },
];

export const seedChecklistDone: Record<string, Record<string, string>> = {
  "camp_alder:u_noor": { rules: "2026-11-25T08:00:00Z", calendar: "2026-11-25T08:10:00Z", profile: "2026-11-26T19:20:00Z" },
  "camp_alder:u_aiko": Object.fromEntries(checklistTemplate.map((i) => [i.key, "2026-10-02T09:00:00Z"])),
};
