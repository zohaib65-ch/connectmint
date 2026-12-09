import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { ConsolidatedScreen } from "@/features/admin/components/ConsolidatedScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Consolidated report" };

/** ADM-24 (Enterprise): figures across every camp the operator administers. `?camps=` filters by camp id. */
export default async function ConsolidatedPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string }>;
  searchParams: Promise<{ camps?: string }>;
}) {
  const head = {
    title: "Consolidated report",
    description: "Residents, events, budgets, maintenance and bus occupancy across your camps.",
  };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const camps = typeof sp.camps === "string" ? sp.camps.slice(0, 500) : undefined;
  const result = await load("consolidatedReport", camp.campId, { camps });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result} plan={{ ...gate.ctx.plan, featureName: "Consolidated reports" }}>
        {(d) => <ConsolidatedScreen campId={camp.campId} report={d} />}
      </PageState>
    </>
  );
}
