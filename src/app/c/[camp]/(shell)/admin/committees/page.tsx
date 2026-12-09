import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { CommitteesAdmin } from "@/features/admin/components/CommitteesAdmin";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, text, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Committees" };

/** ADM-10: committees overview with archive and restore. */
export default async function AdminCommitteesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Committees", description: "Every committee, public and private." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const query = { q: text(sp.q), status: pick(sp.status, ["active", "inactive", "archived"] as const), visibility: pick(sp.visibility, ["public", "private"] as const) };
  const result = await load("adminCommittees", camp.campId, { ...query, page: pageOf(sp.page) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <CommitteesAdmin campId={camp.campId} base={base} data={d} query={query} />}</PageState>
    </>
  );
}
