import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";

/** Public auth chrome: lockup header, offline banner and a top-aligned (mobile) or centred (desktop) column. */
export function AuthFrame({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <OfflineBanner />
      <header className="px-4 py-5 md:px-8">
        <span className="inline-flex items-center gap-2 font-heading text-lg font-semibold">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-control bg-primary text-sm text-primary-foreground">
            CM
          </span>
          ConnectMint
        </span>
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-stretch gap-8 px-4 pb-12 md:px-8 lg:flex-row lg:items-start lg:justify-center lg:gap-12 lg:pt-8"
      >
        {children}
        {aside}
      </main>
    </div>
  );
}
