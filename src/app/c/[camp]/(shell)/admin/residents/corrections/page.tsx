import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { CorrectionsScreen } from "@/features/admin/components/CorrectionsScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Correction requests" };

/** ADM-06: residents' household correction requests. */
export default async function CorrectionsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Correction requests", description: "Residents asked to fix their household details." };
  const gate = await adminGate(params, head, "members.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const status = pick(sp.status, ["approved", "rejected"] as const) ?? "open";
  const result = await load("corrections", camp.campId, { status, page: pageOf(sp.page) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <CorrectionsScreen campId={camp.campId} base={base} timeZone={camp.timeZone} data={d} status={status} />}</PageState>
    </>
  );
}
