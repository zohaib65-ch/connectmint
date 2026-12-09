import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { CampShell } from "@/components/layout/CampShell";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { resolveCamp } from "@/lib/tenant/resolve";

/** Browser title "Page – Camp – CollabMint". */
export async function generateMetadata({ params }: { params: Promise<{ camp: string }> }): Promise<Metadata> {
  const r = await resolveCamp((await params).camp);
  const camp = r.ok ? r.ctx.camp.name : null;
  return { title: { default: camp ? `${camp} – CollabMint` : "CollabMint", template: camp ? `%s – ${camp} – CollabMint` : "%s – CollabMint" } };
}

/** App shell for every camp section (setup and welcome pages use the wizard chrome instead). Membership, branding and access resolve behind Suspense so the shell skeleton streams first. */
export default function CampLayout({ children, params }: { children: ReactNode; params: Promise<{ camp: string }> }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <CampShell params={params}>{children}</CampShell>
    </Suspense>
  );
}
