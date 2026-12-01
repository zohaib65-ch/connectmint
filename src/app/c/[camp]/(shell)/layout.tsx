import type { ReactNode } from "react";
import { Suspense } from "react";
import { CampShell } from "@/components/layout/CampShell";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";

/** App shell for every camp section (setup and welcome pages use the wizard chrome instead). Membership, branding and access resolve behind Suspense so the shell skeleton streams first. */
export default function CampLayout({ children, params }: { children: ReactNode; params: Promise<{ camp: string }> }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <CampShell params={params}>{children}</CampShell>
    </Suspense>
  );
}
