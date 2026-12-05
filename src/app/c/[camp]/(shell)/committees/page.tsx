import type { Metadata } from "next";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { PageHeader } from "@/components/layout/PageHeader";
import { RetryError } from "@/features/committees/components/RetryError";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getCommitteeDirectory } from "@/features/committees/api";
import { Directory } from "@/features/committees/components/Directory";
import { CommitteesGate } from "@/features/committees/components/Gates";
import { committeeTypes, type CommitteeStatus, type CommitteeType } from "@/lib/api/domains/committees/types";

export const metadata: Metadata = { title: "Committees" };

type Search = Promise<{ q?: string; view?: string; type?: string; visibility?: string; status?: string; page?: string }>;

const statuses: CommitteeStatus[] = ["active", "paused", "archived"];

/** COM-01 Committee directory. */
export default function CommitteesPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <CommitteesGate params={params} title="Committees">
      {async (ctx) => {
        const sp = await searchParams;
        const page = Math.max(1, Number(sp.page) || 1);
        const type = (sp.type ?? "").split(",").filter((t): t is CommitteeType => (committeeTypes as readonly string[]).includes(t));
        const status = (sp.status ?? "").split(",").filter((s): s is CommitteeStatus => (statuses as string[]).includes(s));
        const visibility = sp.visibility === "public" || sp.visibility === "private" ? sp.visibility : undefined;
        const res = await getCommitteeDirectory(ctx.camp.campId, {
          q: sp.q,
          type,
          status,
          visibility,
          membership: sp.view === "mine" ? "mine" : undefined,
          cursor: String((page - 1) * 25),
        });
        const header = (canCreate: boolean) => (
          <PageHeader
            title="Committees"
            description="Volunteer committees that run camp life."
            actions={canCreate ? <ButtonLink href={`${ctx.base}/committees/new`}>Create committee</ButtonLink> : undefined}
          />
        );
        if (!res.ok)
          return (
            <>
              {header(false)}
              <RetryError
                title="We couldn't load committees"
                description="Check your connection and try again."
                requestId={res.problem.requestId}
              />
            </>
          );
        return (
          <div className="w-full">
            <OfflineBanner />
            {header(res.data.canCreate)}
            <Directory
              items={res.data.items}
              total={res.data.total}
              page={page}
              pageSize={25}
              base={ctx.base}
              campId={ctx.camp.campId}
              verified={ctx.access.flags.isVerifiedAdult}
              canCreate={res.data.canCreate}
              filtered={Boolean(sp.q || type.length || status.length || visibility)}
            />
          </div>
        );
      }}
    </CommitteesGate>
  );
}
