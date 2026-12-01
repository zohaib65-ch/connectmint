"use client";

import { WizardShell } from "@/components/layout/WizardShell";
import { SectionError } from "@/components/layout/SectionStates";
import { SETUP_STEPS } from "@/features/setup/steps";

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <WizardShell steps={SETUP_STEPS} current={2} title="Brand and profile">
      <SectionError {...props} />
    </WizardShell>
  );
}
