import type { Metadata } from "next";
import { AwardIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { getStaffRecognition } from "@/features/home-connect/api";
import { RecognitionList } from "@/features/home-connect/components/HouseScreens";
import { getStaffSelfProfile } from "@/features/households/api";
import { StaffWorkGate, WorkProblem } from "@/features/households/components/StaffWork";
import { StaffProfileScreen } from "@/features/households/components/StaffWorkScreens";

export const metadata: Metadata = { title: "Profile" };

/** Profile: my role, hours and places of work, and Recognition (thank-yous and rewards from this household). */
export default function StaffWorkProfilePage({ params }: { params: Promise<{ household: string }> }) {
  return (
    <StaffWorkGate params={params} title="Profile">
      {async (ctx) => {
        const [p, rec] = await Promise.all([getStaffSelfProfile(ctx.workplace.householdId), getStaffRecognition(ctx.scope, ctx.workplace.householdId)]);
        if (!p.ok) return <WorkProblem problem={p.problem} title="Profile" base={ctx.base} />;
        return (
          <>
            <PageHeader title="Profile" description={`Your work with ${ctx.workplace.name}.`} />
            <div className="grid gap-4">
              <StaffProfileScreen profile={p.data} />
              <section id="recognition" aria-label="Recognition">
                <SectionCard title="Recognition">
                  {!rec.ok ? (
                    <p className="text-sm text-muted-foreground">Recognition couldn’t load. Try again in a moment.</p>
                  ) : rec.data.length ? (
                    <RecognitionList items={rec.data} showStaff={false} />
                  ) : (
                    <EmptyState icon={AwardIcon} title="No recognition yet" description="When the household thanks you or gives you a reward, it shows here." className="border-0" />
                  )}
                </SectionCard>
              </section>
            </div>
          </>
        );
      }}
    </StaffWorkGate>
  );
}
