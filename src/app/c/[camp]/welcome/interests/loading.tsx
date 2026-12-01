import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={2} title="Interests">
      <div role="status" aria-label="Loading" className="space-y-4">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
    </WizardShell>
  );
}
