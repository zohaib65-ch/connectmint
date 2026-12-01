import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("documents").title };

export default function DocumentsPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="documents">
      {(ctx) => <PendingScreen section="documents" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
