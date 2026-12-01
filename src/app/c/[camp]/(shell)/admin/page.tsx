import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("admin").title };

export default function AdminPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="admin">
      {(ctx) => <PendingScreen section="admin" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
