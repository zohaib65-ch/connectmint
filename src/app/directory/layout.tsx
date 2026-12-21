import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ButtonLink } from "@/components/shared/ButtonLink";

/** Public directory: no sign-in. Light header; Batch 5's marketplace reuses it. */
export default function DirectoryLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/directory" aria-label="CollabMint business directory">
            <BrandLogo />
          </Link>
          <ButtonLink href="/login" variant="outline" size="sm">
            Sign in
          </ButtonLink>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-6 md:py-8">{children}</main>
    </div>
  );
}
