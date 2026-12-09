import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { dateParam, oneOf, pageParam, str, type SP } from "@/features/common/params";
import { PAGE_SIZE, getLibrary } from "@/features/documents/api";
import { DocumentLibrary } from "@/features/documents/components/DocumentLibrary";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Documents" };

/** DOC-01 Document library. Search `?q`, filters `?type&folderId&from&to&status`, `?page`. */
export default function DocumentsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="documents">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const manager = can(ctx.access, "documents.manage");
        const q = str(sp.q, 80);
        const filters = { type: str(sp.type, 20), folderId: str(sp.folderId, 80), updatedFrom: dateParam(sp.from), updatedTo: dateParam(sp.to), status: manager ? oneOf(sp.status, ["active", "archived"] as const, "active") : undefined };
        const searching = Boolean(q || filters.type || filters.folderId || filters.updatedFrom || filters.updatedTo || sp.status);
        const page = pageParam(sp.page);
        const res = await getLibrary(ctx.camp.campId, searching ? { q, ...filters, page, limit: PAGE_SIZE } : null);
        if (!res.ok)
          return <ProblemView ctx={ctx} problem={res.problem} title="Documents" breadcrumbs={[]} feature="documents" featureName="Documents" denied="You don't have access to the document library. Ask your camp admin." errorTitle="We couldn't load the document library. Try again." />;
        return (
          <>
            <PageHeader title="Documents" description="Shared files for your camp." />
            <DocumentLibrary ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, manager }} root={res.data.root} results={res.data.results} query={{ q, page, pageSize: PAGE_SIZE, searching }} />
          </>
        );
      }}
    </SectionGate>
  );
}
