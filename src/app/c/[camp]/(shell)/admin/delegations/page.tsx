import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { DelegationsList } from "@/features/admin/components/DelegationsList";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, text, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Delegations" };

/** ADM-13: coordinators and their delegations. */
export default async function DelegationsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Delegations", description: "Coordinators, their areas, tools, limits and end dates." };
  const gate = await adminGate(params, head, "delegations.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const query = { status: pick(sp.status, ["active", "scheduled", "expired", "revoked"] as const), area: text(sp.area), q: text(sp.q) };
  const result = await load("delegations", camp.campId, { ...query, page: pageOf(sp.page) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <DelegationsList base={base} timeZone={camp.timeZone} data={d} query={query} />}</PageState>
    </>
  );
}
