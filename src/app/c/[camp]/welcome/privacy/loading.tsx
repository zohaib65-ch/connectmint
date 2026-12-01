import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={1} title="Privacy">
      <div role="status" aria-label="Loading" className="space-y-4">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-36 w-full" />
        ))}
      </div>
    </WizardShell>
  );
}
