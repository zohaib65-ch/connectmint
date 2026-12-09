// Billing seed (BIL-01…03, PLT-04/05). Prices in USD minor units; day offsets are relative to store build.

import type { PlanKey } from "@/lib/entitlements/plans";

export const BILLING_CURRENCY = "USD";

export const planCatalog: { key: PlanKey; monthlyMinor: number; annualMinor: number; residents: number | null; storageGb: number; aiQuestions: number; admins: number; summary: string }[] = [
  { key: "starter", monthlyMinor: 4_900, annualMinor: 49_000, residents: 150, storageGb: 5, aiQuestions: 0, admins: 2, summary: "The resident portal, events, messaging, guide, map and maintenance." },
  { key: "plus", monthlyMinor: 14_900, annualMinor: 149_000, residents: 400, storageGb: 25, aiQuestions: 0, admins: 5, summary: "Adds finance, facilities, school, bus, HomeConnect, rewards and marketplace." },
  { key: "premium", monthlyMinor: 34_900, annualMinor: 349_000, residents: 1_000, storageGb: 100, aiQuestions: 5_000, admins: 10, summary: "Adds Connect AI, advanced reports, integrations and automation." },
  { key: "enterprise", monthlyMinor: 89_900, annualMinor: 899_000, residents: null, storageGb: 500, aiQuestions: 25_000, admins: 50, summary: "Adds single sign-on, multi-camp, consolidated reports and custom policies." },
];

export type SeedSubscription = {
  campId: string;
  status: "trialing" | "active" | "past_due" | "grace" | "suspended" | "cancelled";
  interval: "monthly" | "annual";
  renewsDay?: number;
  trialEndsDay?: number;
  autoRenew: boolean;
  coupon?: { code: string; percentOff: number; endsDay?: number };
  card?: { brand: string; last4: string; expMonth: number; expYear: number };
  scheduled?: { plan: PlanKey; interval: "monthly" | "annual"; day: number };
  usage: { residents: number; storageGb: number; aiQuestions: number; admins: number };
  /** Birch Hollow: the first retry fails, the second succeeds. */
  failRetries?: number;
};

export const subscriptions: SeedSubscription[] = [
  { campId: "camp_alder", status: "active", interval: "monthly", renewsDay: 11, autoRenew: true, card: { brand: "Visa", last4: "4242", expMonth: 8, expYear: 2028 }, usage: { residents: 380, storageGb: 26.4, aiQuestions: 0, admins: 3 } },
  { campId: "camp_birch", status: "grace", interval: "monthly", renewsDay: -2, autoRenew: true, card: { brand: "Mastercard", last4: "0341", expMonth: 11, expYear: 2026 }, usage: { residents: 96, storageGb: 2.1, aiQuestions: 0, admins: 1 }, failRetries: 1 },
  { campId: "camp_cedar", status: "trialing", interval: "monthly", trialEndsDay: 9, autoRenew: true, usage: { residents: 12, storageGb: 0.3, aiQuestions: 0, admins: 1 } },
  { campId: "camp_dune", status: "active", interval: "annual", renewsDay: 140, autoRenew: false, card: { brand: "Visa", last4: "1881", expMonth: 3, expYear: 2029 }, usage: { residents: 64, storageGb: 1.2, aiQuestions: 0, admins: 1 } },
  {
    campId: "camp_elm",
    status: "active",
    interval: "annual",
    renewsDay: 74,
    autoRenew: true,
    coupon: { code: "SPRING20", percentOff: 20, endsDay: 74 },
    card: { brand: "Amex", last4: "0005", expMonth: 5, expYear: 2027 },
    scheduled: { plan: "plus", interval: "annual", day: 74 },
    usage: { residents: 210, storageGb: 18, aiQuestions: 1_240, admins: 4 },
  },
];

export const coupons: Record<string, { percentOff: number; months?: number; expired?: boolean; plans?: PlanKey[] }> = {
  SPRING20: { percentOff: 20, months: 12 },
  WELCOME10: { percentOff: 10, months: 3 },
  OLDCODE: { percentOff: 15, expired: true },
  PREMIUM25: { percentOff: 25, months: 6, plans: ["premium", "enterprise"] },
};
