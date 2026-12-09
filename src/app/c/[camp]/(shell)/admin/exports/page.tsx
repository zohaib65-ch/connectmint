import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { ExportsScreen } from "@/features/admin/components/ExportsScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Data exports" };

/** ADM-18: data exports. Stays available while the camp is suspended. */
export default async function ExportsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Data exports", description: "Download your camp's data as CSV or JSON." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const result = await load("exports", camp.campId, { page: pageOf(sp.page) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result} plan={gate.ctx.plan}>{(d) => <ExportsScreen campId={camp.campId} base={base} timeZone={camp.timeZone} data={d} features={camp.features} />}</PageState>
    </>
  );
}
