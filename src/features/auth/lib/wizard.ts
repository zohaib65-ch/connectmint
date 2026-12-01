import type { Step } from "@/components/shared/data/StepperHeader";

/** Setup wizard order (business rule 10). AUTH-06 and AUTH-07 are step 1. */
export const SETUP_STEPS: Step[] = [
  { id: "account", label: "Create your account" },
  { id: "camp", label: "Camp and plan" },
  { id: "brand", label: "Brand and profile" },
  { id: "structure", label: "Facilities and policies" },
  { id: "invite", label: "Invite residents" },
  { id: "publish", label: "Publish" },
];

export const SETUP_START = "/setup/organization";
