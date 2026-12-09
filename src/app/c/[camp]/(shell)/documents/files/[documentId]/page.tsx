import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { oneOf, type SP } from "@/features/common/params";
import { getDocument } from "@/features/documents/api";
import { DocumentView } from "@/features/documents/components/DocumentView";

export const metadata: Metadata = { title: "Document" };

const UNAVAILABLE = "This document isn't available to you. Ask whoever shared it to give you access.";

/** DOC-03 Document detail. `?tab=versions|access|activity`. */
export default function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string; documentId: string }>;
  searchParams: Promise<SP>;
}) {
  return (
    <SectionGate params={params} section="documents">
      {async (ctx) => {
        const [{ documentId }, sp] = await Promise.all([params, searchParams]);
        const base = `/c/${ctx.camp.slug}`;
        const res = await getDocument(ctx.camp.campId, documentId);
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Document"
              breadcrumbs={[{ label: "Documents", href: `${base}/documents` }]}
              feature="documents"
              featureName="Documents"
              denied={UNAVAILABLE}
              notFound={UNAVAILABLE}
              errorTitle="We couldn't load this document. Try again."
              backHref={`${base}/documents`}
              backLabel="Back to documents"
            />
          );
        return (
          <DocumentView
            ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone }}
            tab={oneOf(sp.tab, ["versions", "access", "activity"] as const, "versions")}
            {...res.data}
          />
        );
      }}
    </SectionGate>
  );
}
