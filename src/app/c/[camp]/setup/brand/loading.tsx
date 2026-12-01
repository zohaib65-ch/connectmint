import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { SETUP_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={SETUP_STEPS} current={2} title="Brand and profile">
      <div role="status" aria-label="Loading" className="space-y-6">
        <div className="grid gap-6 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-11 w-56" />
          </div>
          <Skeleton className="h-48 w-full md:col-span-7" />
        </div>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
    </WizardShell>
  );
}
