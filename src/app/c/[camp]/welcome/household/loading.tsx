import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { ONBOARDING_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={ONBOARDING_STEPS} current={0} title="Your household">
      <div role="status" aria-label="Loading" className="space-y-4">
        <Skeleton className="h-8 w-24" />
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
        <Skeleton className="h-11 w-64" />
      </div>
    </WizardShell>
  );
}
