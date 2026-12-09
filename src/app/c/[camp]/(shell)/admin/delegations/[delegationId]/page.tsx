import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { eligiblePeople, load, loadAll } from "@/features/admin/api";
import { DelegationDetail } from "@/features/admin/components/DelegationDetail";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Delegation" };

/** ADM-15: one delegation with its actions and audit history. */
export default async function DelegationPage({ params }: { params: Promise<{ camp: string; delegationId: string }> }) {
  const { delegationId } = await params;
  const head = { title: "Delegation" };
  const gate = await adminGate(params, head, "delegations.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await loadAll({ d: load("delegation", camp.campId, delegationId), people: eligiblePeople(camp.campId) });
  return (
    <>
      <AdminHeader
        base={base}
        title={result.ok ? `${result.data.d.person.name}: ${result.data.d.areaLabel}` : "Delegation"}
        description={result.ok ? (result.data.d.mode === "full" ? "Full control" : `${result.data.d.keys.length} tools`) : undefined}
      />
      <PageState result={result}>{(x) => <DelegationDetail key={x.d.version} campId={camp.campId} base={base} timeZone={camp.timeZone} d={x.d} people={x.people} />}</PageState>
    </>
  );
}
