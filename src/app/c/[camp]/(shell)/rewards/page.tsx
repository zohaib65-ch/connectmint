import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ProblemView } from "@/features/common/ProblemView";
import { dateParam, oneOf, pageParam, type SP } from "@/features/common/params";
import { PAGE_SIZE, getRewards } from "@/features/rewards/api";
import { RewardsCenter } from "@/features/rewards/components/RewardsCenter";
import { can } from "@/lib/permissions/access";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("rewards").title };

const TYPES = ["", "earn", "redemption", "reversal", "adjustment"] as const;

/** RWD-01 Rewards center (RWD-02 redemption handling folded in for `rewards.manage`). `?tab=redeem|history|achievements`, history `?type&from&to&page`. */
export default function RewardsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="rewards">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const tab = oneOf(sp.tab, ["redeem", "history", "achievements"] as const, "redeem");
        const type = oneOf(sp.type, TYPES, "") || undefined;
        const from = dateParam(sp.from);
        const to = dateParam(sp.to);
        const page = pageParam(sp.page);
        const res = await getRewards(ctx.camp.campId, tab, { type, from, to, page }, can(ctx.access, "rewards.manage"));
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Rewards"
              breadcrumbs={[]}
              feature="rewards"
              featureName="Rewards"
              denied="Rewards are for residents."
              errorTitle="We couldn't load your rewards. Try again."
            />
          );
        return (
          <>
            <PageHeader title="Rewards" description="Points for verified help around camp." />
            <RewardsCenter ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone }} tab={tab} {...res.data} query={{ page, pageSize: PAGE_SIZE, filtered: Boolean(type || from || to) }} />
          </>
        );
      }}
    </SectionGate>
  );
}
