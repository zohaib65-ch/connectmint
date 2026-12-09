import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { InvoicesScreen } from "@/features/admin/components/InvoicesScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Invoices" };

/** BIL-03: invoices. */
export default async function InvoicesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Invoices", description: "Every invoice, with a PDF for your records." };
  const gate = await adminGate(params, head, "billing.manage", "Only camp admins can manage billing.");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const query = { status: pick(sp.status, ["paid", "open", "failed", "void"] as const) };
  const result = await load("invoices", camp.campId, { ...query, page: pageOf(sp.page) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <InvoicesScreen base={base} timeZone={camp.timeZone} data={d} query={query} />}</PageState>
    </>
  );
}
