import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { ResidentsScreen } from "@/features/admin/components/ResidentsScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, text, type Search } from "@/features/admin/params";
import { HeadcountCard } from "@/features/home/components/HeadcountCard";
import { ButtonLink } from "@/components/shared/ButtonLink";

export const metadata: Metadata = { title: "Residents and households" };

/** Every household for the add-resident and move pickers (the list endpoint pages by 20). */
async function allHouses(campId: string) {
  const out: { id: string; houseNumber: string }[] = [];
  for (let page = 1; page <= 15; page++) {
    const r = await load("adminHouseholds", campId, { status: "active", page });
    if (!r.ok) return r;
    out.push(...r.data.items.map((h) => ({ id: h.id, houseNumber: h.houseNumber })));
    if (out.length >= r.data.total) break;
  }
  return { ok: true as const, data: out };
}

/** ADM-04: households and residents with the live headcount. */
export default async function ResidentsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Residents and households", description: "Add, verify, move and deactivate. Changes update the headcount at once." };
  const gate = await adminGate(params, head, "members.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const tab = pick(sp.tab, ["households", "residents"] as const) ?? "households";
  const query = { tab, q: text(sp.q), status: pick(sp.status, ["active", "pending_verification", "inactive"] as const) };
  const list = { q: query.q, status: query.status, page: pageOf(sp.page) };
  const none = Promise.resolve({ ok: true as const, data: null });
  const result = await loadAll({
    headcount: load("adminHeadcount", camp.campId),
    households: tab === "households" ? load("adminHouseholds", camp.campId, list) : none,
    residents: tab === "residents" ? load("adminResidents", camp.campId, list) : none,
    houses: allHouses(camp.campId),
  });
  return (
    <>
      <AdminHeader base={base} {...head} actions={<ButtonLink href={`${base}/admin/residents/corrections`} variant="outline">Correction requests</ButtonLink>} />
      <PageState result={result}>
        {(d) => (
          <div className="space-y-6">
            <HeadcountCard initial={d.headcount} base={base} isAdmin />
            <ResidentsScreen campId={camp.campId} base={base} timeZone={camp.timeZone} tab={tab} households={d.households} residents={d.residents} houseOptions={d.houses} query={query} />
          </div>
        )}
      </PageState>
    </>
  );
}
