import type { Metadata } from "next";
import { PendingScreen } from "@/components/layout/PendingScreen";
import { SectionGate } from "@/components/layout/SectionGate";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("finance").title };

export default function FinancePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="finance">
      {(ctx) => <PendingScreen section="finance" base={`/c/${ctx.camp.slug}`} />}
    </SectionGate>
  );
}
