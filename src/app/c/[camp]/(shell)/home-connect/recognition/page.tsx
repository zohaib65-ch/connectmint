import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcRecognition } from "@/features/home-connect/api";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { RecognitionScreen } from "@/features/home-connect/components/HouseScreens";

export const metadata: Metadata = { title: "Recognition" };

/** HCL-10 Recognition. `?staff=` filters; `&give=1` opens the form for that staff member. */
export default async function RecognitionPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ staff?: string; give?: string }> }) {
  const sp = await searchParams;
  return (
    <HcGate params={params} title="Recognition">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Recognition" }];
        const r = await getHcRecognition(ctx.campId, sp.staff || undefined);
        if (!r.ok) return hcProblem(ctx, r.problem, "Recognition", { breadcrumbs: crumbs, errorTitle: "We couldn’t load recognition" });
        return (
          <>
            <PageHeader title="Recognition" description="Say thank you to your staff. They see it in their workspace." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="recognition" />
            <RecognitionScreen ctx={{ campId: ctx.campId }} items={r.data.items} people={r.data.people} staffId={sp.staff || undefined} give={sp.give === "1"} />
          </>
        );
      }}
    </HcGate>
  );
}
