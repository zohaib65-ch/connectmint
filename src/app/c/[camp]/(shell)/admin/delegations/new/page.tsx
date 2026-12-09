import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { eligiblePeople, load, loadAll } from "@/features/admin/api";
import { AppointForm } from "@/features/admin/components/AppointForm";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { text, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Appoint a coordinator" };

/** ADM-14: appoint a coordinator: area, scope, limit, dates, assistants. */
export default async function AppointPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Appoint a coordinator", description: "Hand an area to a resident, with only the tools they need." };
  const gate = await adminGate(params, head, "delegations.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const result = await loadAll({ options: load("delegationOptions", camp.campId), people: eligiblePeople(camp.campId) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <AppointForm campId={camp.campId} base={base} options={d.options} people={d.people} preselect={text(sp.person)} />}</PageState>
    </>
  );
}
