import type { Step } from "@/components/shared/data/StepperHeader";

/** Setup wizard order (business rule 10). AUTH-06 and AUTH-07 are step 1. */
export const SETUP_STEPS: Step[] = [
  { id: "account", label: "Create account" },
  { id: "camp", label: "Your camp" },
  { id: "brand", label: "Brand and profile" },
  { id: "structure", label: "Camp structure" },
  { id: "invite", label: "Invite residents" },
  { id: "publish", label: "Publish" },
];

export const SETUP_START = "/setup/organization";
