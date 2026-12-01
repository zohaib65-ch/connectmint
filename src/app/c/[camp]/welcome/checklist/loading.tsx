import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={3} title="Welcome">
      <div role="status" aria-label="Loading" className="space-y-4">
        <Skeleton className="h-2 w-full" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </WizardShell>
  );
}
