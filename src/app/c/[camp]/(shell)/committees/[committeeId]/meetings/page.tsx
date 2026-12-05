import type { Metadata } from "next";
import { getMeetingCenter, PAST_PAGE_SIZE } from "@/features/meetings/api";
import { MeetingCenter } from "@/features/meetings/components/MeetingCenter";
import { LoadFailure, MeetingsGate } from "@/features/meetings/components/MeetingsGate";

export const metadata: Metadata = { title: "Meetings" };

const DENIED = "Meetings are for committee members.";

type Params = Promise<{ camp: string; committeeId: string }>;
type Search = Promise<{ tab?: string; page?: string }>;

/** COM-08 Meeting center. */
export default function MeetingsPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <MeetingsGate params={params} title="Meetings" deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const tab = sp.tab === "past" ? "past" : "upcoming";
        const page = Math.max(1, Math.floor(Number(sp.page) || 1));
        const res = await getMeetingCenter(ctx.camp.campId, ctx.committeeId, tab, page);
        if (!res.ok) return <LoadFailure problem={res.problem} denied={DENIED} errorTitle="We couldn't load meetings. Try again." backHref={ctx.committeeHref} />;
        return (
          <MeetingCenter
            campId={ctx.camp.campId}
            committeeId={ctx.committeeId}
            meetingsHref={`${ctx.committeeHref}/meetings`}
            timeZone={ctx.camp.timeZone}
            tab={tab}
            page={page}
            pageSize={PAST_PAGE_SIZE}
            data={res.data.meetings}
            actionItems={res.data.actionItems}
          />
        );
      }}
    </MeetingsGate>
  );
}
