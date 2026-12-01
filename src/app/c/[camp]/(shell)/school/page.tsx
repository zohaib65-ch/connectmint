import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("school").title };

export default function SchoolPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="school">
      {(ctx) => <PendingScreen section="school" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
