import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { SETUP_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={SETUP_STEPS} current={4} title="Invite residents">
      <div role="status" aria-label="Loading" className="space-y-4">
        <Skeleton className="h-11 w-full" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </WizardShell>
  );
}
