import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { ImportScreen } from "@/features/admin/components/ImportScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { one, pageOf, pick, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Import residents" };

/** ADM-05: CSV import with a row-by-row preview before anything is written. */
export default async function ImportPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Import residents", description: "Upload a CSV, check the preview, then import." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const jobId = one(sp.job).slice(0, 60) || null;
  const filter = pick(sp.filter, ["ok", "warning", "error", "duplicate"] as const) ?? "all";
  const none = Promise.resolve({ ok: true as const, data: null });
  const result = await loadAll({
    history: load("residentImports", camp.campId),
    job: jobId ? load("residentImport", camp.campId, jobId) : none,
    rows: jobId ? load("residentImportRows", camp.campId, jobId, filter, pageOf(sp.page)) : none,
  });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>
        {(d) => <ImportScreen campId={camp.campId} base={base} timeZone={camp.timeZone} history={d.history} job={d.job} rows={d.rows} filter={filter} />}
      </PageState>
    </>
  );
}
