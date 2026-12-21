import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { BusinessShellLoader } from "@/features/businesses/components/BusinessShellLoader";

export const metadata: Metadata = { title: { default: "BusinessConnect – CollabMint", template: "%s – BusinessConnect – CollabMint" } };

/** Standalone BusinessConnect shell (M4). The business resolves behind Suspense so the shell skeleton streams first. */
export default function BusinessLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <BusinessShellLoader params={params}>{children}</BusinessShellLoader>
    </Suspense>
  );
}
