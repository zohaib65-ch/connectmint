import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { StaffWorkShellLoader } from "@/features/households/components/StaffWork";

export const metadata: Metadata = { title: { default: "My work – CollabMint", template: "%s – My work – CollabMint" } };

/** M3 Batch 4 Household Staff workspace shell: Today, Schedule, Messages, Requests, Profile for one household. */
export default function StaffWorkLayout({ children, params }: { children: ReactNode; params: Promise<{ household: string }> }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <StaffWorkShellLoader params={params}>{children}</StaffWorkShellLoader>
    </Suspense>
  );
}
