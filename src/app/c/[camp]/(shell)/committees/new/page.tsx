import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getCommitteeFormOptions } from "@/features/committees/api";
import { CommitteeForm } from "@/features/committees/components/CommitteeForm";
import { CommitteesGate } from "@/features/committees/components/Gates";
import { RetryError } from "@/features/committees/components/RetryError";

export const metadata: Metadata = { title: "Create committee" };

/** COM-02 Create committee. There is no limit on the number of committees. */
export default function NewCommitteePage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <CommitteesGate params={params} title="Create committee">
      {async (ctx) => {
        const res = await getCommitteeFormOptions(ctx.camp.campId);
        const header = (
          <PageHeader
            title="Create committee"
            breadcrumbs={[{ label: "Committees", href: `${ctx.base}/committees` }, { label: "Create" }]}
          />
        );
        if (!res.ok)
          return (
            <>
              {header}
              <RetryError title="We couldn't load the form" description="Try again in a moment." requestId={res.problem.requestId} />
            </>
          );
        if (!res.data.allowedTypes.length)
          return (
            <>
              {header}
              <PermissionDenied
                reason="Only camp admins and coordinators with committee rights can create committees."
                backHref={`${ctx.base}/committees`}
                backLabel="Back to committees"
              />
            </>
          );
        return (
          <>
            <OfflineBanner />
            {header}
            <CommitteeForm campId={ctx.camp.campId} base={ctx.base} options={res.data} />
          </>
        );
      }}
    </CommitteesGate>
  );
}
