import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("staff").title };

export default function StaffPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="staff">
      {(ctx) => <PendingScreen section="staff" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
