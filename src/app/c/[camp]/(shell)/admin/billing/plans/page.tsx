import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { PlansScreen } from "@/features/admin/components/PlansScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Change plan" };

/** BIL-02: plans with an impact preview before upgrading or downgrading. */
export default async function PlansPage({ params }: { params: Promise<{ camp: string }> }) {
  const head = { title: "Change plan", description: "Compare plans. You see exactly what changes before you confirm." };
  const gate = await adminGate(params, head, "billing.manage", "Only camp admins can manage billing.");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await loadAll({ plans: load("billingPlans", camp.campId), summary: load("billingSummary", camp.campId) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <PlansScreen key={d.summary.subscription.version} campId={camp.campId} plans={d.plans} subscription={d.summary.subscription} />}</PageState>
    </>
  );
}
