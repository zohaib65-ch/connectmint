import type { ReactNode } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { AuthBrandPanel } from "@/components/layout/AuthBrandPanel";

/** Public auth chrome: split screen with the shared brand panel on the left and the page content on the right. */
export function AuthFrame({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <OfflineBanner />
      <div className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <AuthBrandPanel />
        <main id="main" className="flex min-w-0 flex-col items-center px-4 py-6 md:px-8 lg:py-12">
          <header className="mb-6 self-start lg:hidden">
            <BrandLogo />
          </header>
          <div className="flex w-full max-w-[440px] flex-col gap-6 lg:my-auto [&>section]:lg:max-w-none">
            {children}
            {aside}
          </div>
        </main>
      </div>
    </div>
  );
}
