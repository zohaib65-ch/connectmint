import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { ContentScreen } from "@/features/admin/components/ContentScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, text, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Camp Guide and School" };

/** ADM-08: Camp Guide articles and School items. Publish, unpublish, archive. */
export default async function ContentPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Camp Guide and School", description: "What residents and school families read." };
  const gate = await adminGate(params, head, "content.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const tab = pick(sp.tab, ["guide", "school"] as const) ?? "guide";
  const query = { tab, q: text(sp.q), status: pick(sp.status, ["draft", "published", "archived"] as const), type: pick(sp.type, ["about", "contacts", "faqs", "rules", "local_resources"] as const) };
  const schoolEnabled = camp.features.includes("school");
  const none = Promise.resolve({ ok: true as const, data: null });
  const result = await loadAll({
    articles: tab === "guide" ? load("adminArticles", camp.campId, { q: query.q, status: query.status, type: query.type, page: pageOf(sp.page) }) : none,
    school: tab === "school" && schoolEnabled ? load("schoolItems", camp.campId, { status: query.status, page: pageOf(sp.page) }) : none,
    audiences: tab === "school" && schoolEnabled ? load("schoolAudiences", camp.campId) : Promise.resolve({ ok: true as const, data: [] as { id: string; label: string }[] }),
  });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result} plan={gate.ctx.plan}>
        {(d) => <ContentScreen campId={camp.campId} base={base} timeZone={camp.timeZone} tab={tab} articles={d.articles} school={d.school} audiences={d.audiences} schoolEnabled={schoolEnabled} features={camp.features} query={query} />}
      </PageState>
    </>
  );
}
