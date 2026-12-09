import type { Metadata } from "next";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { AiSourcesScreen } from "@/features/admin/components/AiSourcesScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "AI knowledge sources" };

/** ADM-17: Connect AI sources and retention (Premium). */
export default async function AiSourcesPage({ params }: { params: Promise<{ camp: string }> }) {
  const head = { title: "AI knowledge sources", description: "What Connect AI can read, and how long AI data is kept." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  if (!camp.features.includes("ai"))
    return (
      <>
        <AdminHeader base={base} {...head} />
        <PlanGate feature="ai" featureName="Connect AI" features={camp.features} isAdmin billingHref={`${base}/admin/billing`}>
          {null}
        </PlanGate>
      </>
    );
  const result = await loadAll({ sources: load("aiSources", camp.campId), candidates: load("aiSourceCandidates", camp.campId), retention: load("aiRetention", camp.campId) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result} plan={{ ...gate.ctx.plan, featureName: "Connect AI" }}>
        {(d) => <AiSourcesScreen key={d.retention.version} campId={camp.campId} timeZone={camp.timeZone} sources={d.sources.items} candidates={d.candidates.items} retention={d.retention} />}
      </PageState>
    </>
  );
}
