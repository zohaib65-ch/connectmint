// Plan placement (docs/README.md § Plan gating). The camp's features[] from the API is the source of truth;
// this table only names the plan that unlocks a feature in PlanGate copy.

export type PlanKey = "starter" | "plus" | "premium" | "enterprise";

export const planLabel: Record<PlanKey, string> = { starter: "Starter", plus: "Plus", premium: "Premium", enterprise: "Enterprise" };

export const featurePlan = {
  portal: "starter",
  events: "starter",
  messaging: "starter",
  "committees.basic": "starter",
  wall: "starter",
  guide: "starter",
  map: "starter",
  directory: "starter",
  maintenance: "starter",
  documents: "starter",
  feedback: "starter",
  finance: "plus",
  facilities: "plus",
  school: "plus",
  bus: "plus",
  home_connect: "plus",
  rewards: "plus",
  marketplace: "plus",
  "reports.advanced": "premium",
  ai: "premium",
  integrations: "premium",
  automation: "premium",
  multi_camp: "enterprise",
  "reports.consolidated": "enterprise",
  sso: "enterprise",
  "policies.custom": "enterprise",
} as const satisfies Record<string, PlanKey>;

export type FeatureKey = keyof typeof featurePlan;

const order: PlanKey[] = ["starter", "plus", "premium", "enterprise"];

/** Default features for a plan (the API may add or remove per tenant). */
export function featuresForPlan(plan: PlanKey): FeatureKey[] {
  const rank = order.indexOf(plan);
  return (Object.keys(featurePlan) as FeatureKey[]).filter((f) => order.indexOf(featurePlan[f]) <= rank);
}
