import { WizardShell } from "@/components/layout/WizardShell";
import { Skeleton } from "@/components/ui/skeleton";
import { SETUP_STEPS } from "@/features/setup/steps";

export default function Loading() {
  return (
    <WizardShell steps={SETUP_STEPS} current={5} title="Publish">
      <div role="status" aria-label="Loading" className="grid gap-6 md:grid-cols-12">
        <div className="space-y-2 md:col-span-7">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full md:col-span-5" />
      </div>
    </WizardShell>
  );
}
