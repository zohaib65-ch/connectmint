import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getGroupCategories } from "@/features/groups/api";
import { CreateGroupForm } from "@/features/groups/components/CreateGroupForm";

export const metadata: Metadata = { title: "Create group" };

/** GRP-02 Create a group. Verified adult residents only; the API is the final check. */
export default function NewGroupPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const header = <PageHeader title="Create group" breadcrumbs={[{ label: "Groups", href: `${base}/groups` }, { label: "Create group" }]} />;
        if (!ctx.access.flags.isVerifiedAdult)
          return (
            <>
              {header}
              <PermissionDenied reason="Verify your household membership to create groups." backHref={`${base}/groups`} backLabel="Back to groups" />
            </>
          );
        const res = await getGroupCategories(ctx.camp.campId);
        return (
          <>
            {header}
            {res.ok ? (
              <CreateGroupForm campId={ctx.camp.campId} base={base} categories={res.data} />
            ) : res.problem.status === 403 ? (
              <PermissionDenied reason={res.problem.detail ?? "Groups are for verified adult residents."} backHref={`${base}/groups`} backLabel="Back to groups" />
            ) : (
              <ErrorState title="We couldn't load the form" description="Check your connection and try again." requestId={res.problem.requestId} />
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
