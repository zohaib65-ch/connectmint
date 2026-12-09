// Display names for plan features (BIL-01 entitlements, ADM-21 feature switches, PLT-03 overrides).

import type { FeatureKey } from "./plans";

export const featureLabels: Record<FeatureKey, string> = {
  portal: "Resident portal",
  events: "Events",
  messaging: "Messaging",
  "committees.basic": "Committees",
  wall: "Community wall",
  guide: "Camp Guide",
  map: "Camp map",
  directory: "Directory",
  maintenance: "Maintenance",
  documents: "Documents",
  feedback: "Feedback",
  finance: "Finance",
  facilities: "Facilities",
  school: "School",
  bus: "School bus",
  home_connect: "HomeConnect",
  rewards: "Rewards",
  marketplace: "Marketplace",
  "reports.advanced": "Advanced reports",
  ai: "Connect AI",
  integrations: "Integrations",
  automation: "Automation",
  multi_camp: "Multi-camp",
  "reports.consolidated": "Consolidated reports",
  sso: "Single sign-on",
  "policies.custom": "Custom policy categories",
};
