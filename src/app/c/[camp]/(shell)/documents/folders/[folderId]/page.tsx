import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { oneOf, pageParam, str, type SP } from "@/features/common/params";
import { PAGE_SIZE, getFolder } from "@/features/documents/api";
import { FolderView } from "@/features/documents/components/FolderView";

export const metadata: Metadata = { title: "Folder" };

const UNAVAILABLE = "This folder isn't available to you. Ask whoever shared it to give you access.";

/** DOC-02 Folder. `?q&sort&type&status&page`. */
export default function FolderPage({ params, searchParams }: { params: Promise<{ camp: string; folderId: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="documents">
      {async (ctx) => {
        const [{ folderId }, sp] = await Promise.all([params, searchParams]);
        const base = `/c/${ctx.camp.slug}`;
        const sort = oneOf(sp.sort, ["name", "updated", "size"] as const, "name");
        const q = { q: str(sp.q, 80), sort, type: str(sp.type, 20), status: oneOf(sp.status, ["active", "archived"] as const, "active"), page: pageParam(sp.page), limit: PAGE_SIZE };
        const res = await getFolder(ctx.camp.campId, folderId, q);
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Folder"
              breadcrumbs={[{ label: "Documents", href: `${base}/documents` }]}
              feature="documents"
              featureName="Documents"
              denied={UNAVAILABLE}
              notFound={UNAVAILABLE}
              errorTitle="We couldn't load this folder. Try again."
              backHref={`${base}/documents`}
              backLabel="Back to documents"
            />
          );
        return (
          <>
            <PageHeader title={res.data.folder.name} description={res.data.folder.description} />
            <FolderView
              ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone }}
              folder={res.data.folder}
              contents={res.data.children}
              parentName={res.data.parentName}
              query={{ page: q.page, pageSize: PAGE_SIZE, filtered: Boolean(q.q || q.type || sp.status), sort }}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
