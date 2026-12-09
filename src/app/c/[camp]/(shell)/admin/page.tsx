import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { AdminOverview } from "@/features/admin/components/AdminOverview";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Camp admin" };

const head = { title: "Camp admin", description: "What needs you today, and every admin tool.", crumb: false };

/** ADM-01: overview with the waiting-for-action queues and the live headcount. */
export default async function AdminPage({ params }: { params: Promise<{ camp: string }> }) {
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await load("adminOverview", camp.campId);
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(data) => <AdminOverview data={data} base={base} features={camp.features} timeZone={camp.timeZone} />}</PageState>
    </>
  );
}
