import type { ReactNode } from "react";
import { AuthBrandPanel } from "@/components/layout/AuthBrandPanel";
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
    <div className="grid min-h-svh bg-background lg:h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:overflow-hidden">
      <AuthBrandPanel />
      <main id="main" className="flex min-w-0 flex-col items-center px-4 py-6 md:px-8 lg:h-svh lg:py-8">
        <header className="mb-6 self-start lg:hidden">
          <BrandLogo />
        </header>
        <div className="w-full max-w-2xl space-y-6 lg:my-auto lg:flex lg:max-h-full lg:min-h-0 lg:flex-col">
          <div className="lg:shrink-0">
            <StepperHeader steps={steps} current={current} />
          </div>
          {/* On desktop only the white card scrolls; the stepper and brand panel stay put. */}
          <section className="rounded-card border bg-card shadow-card lg:flex lg:min-h-0 lg:flex-col lg:overflow-hidden">
            <div className="space-y-1 border-b px-4 pt-4 pb-4 md:px-6 md:pt-6 lg:shrink-0">
              <h1 className="text-2xl lg:text-[28px]">{title}</h1>
              {description ? <p className="text-muted-foreground">{description}</p> : null}
            </div>
            <div className="space-y-6 p-4 md:p-6 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">{children}</div>
          </section>
        </div>
      </main>
    </div>
  );
}
