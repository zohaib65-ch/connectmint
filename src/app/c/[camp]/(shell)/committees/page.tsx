import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("committees").title };

export default function CommitteesPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="committees">
      {(ctx) => <PendingScreen section="committees" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
