import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("coordinator").title };

export default function CoordinatorPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="coordinator">
      {(ctx) => <PendingScreen section="coordinator" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
