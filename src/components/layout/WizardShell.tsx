import type { ReactNode } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { StepperHeader, type Step } from "@/components/shared/data/StepperHeader";

/** Chrome for the setup wizard and resident onboarding: no app navigation, just progress and the step. */
export function WizardShell({
  steps,
  current,
  title,
  description,
  children,
}: {
  steps: Step[];
  current: number;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card px-4 py-4 md:px-8">
        <BrandLogo />
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 md:px-8">
        <StepperHeader steps={steps} current={current} />
        <div className="space-y-1">
          <h1 className="text-2xl lg:text-[28px]">{title}</h1>
          {description ? <p className="text-muted-foreground">{description}</p> : null}
        </div>
        {children}
      </main>
    </div>
  );
}
