"use client";

import { WizardShell } from "@/components/layout/WizardShell";
import { SectionError } from "@/components/layout/SectionStates";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={0} title="Your household">
      <SectionError {...props} />
    </WizardShell>
  );
}
