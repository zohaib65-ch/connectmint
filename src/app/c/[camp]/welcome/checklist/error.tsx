"use client";

import { WizardShell } from "@/components/layout/WizardShell";
import { SectionError } from "@/components/layout/SectionStates";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={3} title="Welcome">
      <SectionError {...props} />
    </WizardShell>
  );
}
