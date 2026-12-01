import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { SETUP_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={SETUP_STEPS} current={1} title="Your camp">
      <div role="status" aria-label="Loading" className="space-y-6">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <div className="grid gap-3 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      </div>
    </WizardShell>
  );
}
