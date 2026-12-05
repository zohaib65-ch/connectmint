import type { Metadata } from "next";
import { getDocuments } from "@/features/meetings/api";
import { Documents } from "@/features/meetings/components/Documents";
import { LoadFailure, MeetingsGate } from "@/features/meetings/components/MeetingsGate";

export const metadata: Metadata = { title: "Committee documents" };

const DENIED = "Committee documents are for members.";

type Params = Promise<{ camp: string; committeeId: string }>;

/** COM-12 Committee documents (DOC-01 scoped to the committee's folder). `?folder=` is a folder ID. */
export default function DocumentsPage({ params, searchParams }: { params: Params; searchParams: Promise<{ folder?: string }> }) {
  return (
    <MeetingsGate params={params} title="Committee documents" deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const folder = typeof sp.folder === "string" && sp.folder.length <= 80 ? sp.folder : undefined;
        const res = await getDocuments(ctx.camp.campId, ctx.committeeId, folder);
        const documentsHref = `${ctx.committeeHref}/documents`;
        if (!res.ok)
          return (
            <LoadFailure
              problem={res.problem}
              denied={DENIED}
              errorTitle="We couldn't load committee documents. Try again."
              backHref={res.problem.code === "out_of_scope" ? documentsHref : ctx.committeeHref}
              backLabel={res.problem.code === "out_of_scope" ? "Back to committee documents" : "Back to committee"}
            />
          );
        return (
          <Documents
            ctx={{ campId: ctx.camp.campId, committeeId: ctx.committeeId, timeZone: ctx.camp.timeZone, documentsHref, meetingsHref: `${ctx.committeeHref}/meetings` }}
            data={res.data}
          />
        );
      }}
    </MeetingsGate>
  );
}
