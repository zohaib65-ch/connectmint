import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("maintenance").title };

export default function MaintenancePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="maintenance">
      {(ctx) => <PendingScreen section="maintenance" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
