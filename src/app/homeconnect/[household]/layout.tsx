import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { HouseholdShellLoader } from "@/features/households/components/HouseholdShellLoader";

export const metadata: Metadata = { title: { default: "HomeConnect – CollabMint", template: "%s – HomeConnect – CollabMint" } };

/** Standalone HomeConnect shell (M3). The household resolves behind Suspense so the shell skeleton streams first. */
export default function HouseholdLayout({ children, params }: { children: ReactNode; params: Promise<{ household: string }> }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <HouseholdShellLoader params={params}>{children}</HouseholdShellLoader>
    </Suspense>
  );
}
