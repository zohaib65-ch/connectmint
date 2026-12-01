import { CheckIcon } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export type Step = { id: string; label: string };

export function StepperHeader({ steps, current }: { steps: Step[]; current: number }) {
  const active = steps[current];
  return (
    <nav aria-label="Progress" className="space-y-3">
      <div className="md:hidden">
        <p className="text-sm text-muted-foreground tabular">
          Step {current + 1} of {steps.length}
        </p>
        <p className="font-heading text-lg font-semibold">{active?.label}</p>
        <Progress value={((current + 1) / steps.length) * 100} className="mt-2" aria-label={`Step ${current + 1} of ${steps.length}`} />
      </div>
      <ol className="hidden items-center gap-2 md:flex">
        {steps.map((step, index) => {
          const done = index < current;
          const isCurrent = index === current;
          return (
            <li key={step.id} className="flex items-center gap-2" aria-current={isCurrent ? "step" : undefined}>
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border text-sm font-medium tabular",
                  done && "border-[var(--spruce)] bg-[var(--spruce)] text-white",
                  isCurrent && "border-[var(--spruce)] text-[var(--spruce)]",
                  !done && !isCurrent && "text-muted-foreground",
                )}
              >
                {done ? <CheckIcon aria-hidden className="size-4" /> : index + 1}
              </span>
              <span className={cn("text-sm", isCurrent ? "font-medium" : "text-muted-foreground")}>{step.label}</span>
              {index < steps.length - 1 ? <span aria-hidden className="mx-1 h-px w-6 bg-border" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
