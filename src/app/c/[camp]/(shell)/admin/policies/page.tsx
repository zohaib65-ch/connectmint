import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { PoliciesScreen } from "@/features/admin/components/PoliciesScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, text, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Policies" };

/** ADM-11: policies with versions, revision dates and categories. */
export default async function PoliciesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Policies", description: "Every policy with its revision and the date it was revised." };
  const gate = await adminGate(params, head, "content.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const query = { categoryId: text(sp.categoryId), status: pick(sp.status, ["draft", "published", "archived"] as const) };
  const result = await loadAll({
    policies: load("adminArticles", camp.campId, { policies: true, categoryId: query.categoryId, status: query.status, page: pageOf(sp.page) }),
    categories: load("policyCategories", camp.campId),
  });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>
        {(d) => <PoliciesScreen campId={camp.campId} base={base} timeZone={camp.timeZone} data={d.policies} categories={d.categories} features={camp.features} query={query} />}
      </PageState>
    </>
  );
}
