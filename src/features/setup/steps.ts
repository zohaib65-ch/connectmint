import type { Step } from "@/components/shared/data/StepperHeader";

/** Setup wizard order (docs/screens.md § Auth and onboarding rule 10). */
export const SETUP_STEPS: Step[] = [
  { id: "account", label: "Create account" },
  { id: "camp", label: "Your camp" },
  { id: "brand", label: "Brand and profile" },
  { id: "structure", label: "Camp structure" },
  { id: "invite", label: "Invite residents" },
  { id: "publish", label: "Publish" },
];

export type CampSetupStep = "brand" | "structure" | "invite" | "publish";

export const setupStepIndex: Record<CampSetupStep, number> = { brand: 2, structure: 3, invite: 4, publish: 5 };

export const setupHref = (slug: string, step: CampSetupStep) => `/c/${slug}/setup/${step}`;

/** Resident onboarding order (rule 19). */
export const ONBOARDING_STEPS: Step[] = [
  { id: "household", label: "Household" },
  { id: "privacy", label: "Privacy" },
  { id: "interests", label: "Interests" },
  { id: "checklist", label: "Welcome" },
];
