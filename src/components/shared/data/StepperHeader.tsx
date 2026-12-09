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
      <ol className="hidden items-start md:flex">
        {steps.map((step, index) => {
          const done = index < current;
          const isCurrent = index === current;
          return (
            <li
              key={step.id}
              className="relative flex min-w-0 flex-1 flex-col items-center gap-2 text-center"
              aria-current={isCurrent ? "step" : undefined}
            >
              {index > 0 ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-4 right-1/2 left-[-50%] -z-0 h-0.5 -translate-y-1/2",
                    index <= current ? "bg-primary" : "bg-border",
                  )}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 bg-card text-sm font-semibold tabular",
                  done && "border-primary bg-primary text-primary-foreground",
                  isCurrent && "border-primary text-primary ring-4 ring-primary/15",
                  !done && !isCurrent && "border-border text-muted-foreground",
                )}
              >
                {done ? <CheckIcon aria-hidden className="size-4" /> : index + 1}
              </span>
              <span
                className={cn(
                  "px-1 text-xs leading-tight text-balance",
                  isCurrent ? "font-semibold text-primary" : "text-muted-foreground",
                )}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
