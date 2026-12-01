import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("facilities").title };

export default function FacilitiesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="facilities">
      {(ctx) => <PendingScreen section="facilities" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
