import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getMeeting } from "@/features/meetings/api";
import { MeetingDetail } from "@/features/meetings/components/MeetingDetail";
import { LoadFailure, MeetingsGate } from "@/features/meetings/components/MeetingsGate";

export const metadata: Metadata = { title: "Meeting" };

const DENIED = "Meetings are for committee members.";
const TABS = ["agenda", "attendance", "minutes", "actions"] as const;

type Params = Promise<{ camp: string; committeeId: string; meetingId: string }>;

/** COM-09 Meeting: agenda, attendance, minutes and action items. */
export default function MeetingPage({ params, searchParams }: { params: Params; searchParams: Promise<{ tab?: string }> }) {
  return (
    <MeetingsGate params={params} title="Meeting" deniedReason={DENIED}>
      {async (ctx) => {
        const [{ meetingId }, sp] = await Promise.all([params, searchParams]);
        const res = await getMeeting(ctx.camp.campId, ctx.committeeId, meetingId);
        const meetingsHref = `${ctx.committeeHref}/meetings`;
        if (!res.ok)
          return (
            <LoadFailure
              problem={res.problem}
              denied={DENIED}
              errorTitle="We couldn't load this meeting. Try again."
              backHref={res.problem.status === 404 ? meetingsHref : ctx.committeeHref}
              backLabel={res.problem.status === 404 ? "Back to meetings" : "Back to committee"}
            />
          );
        const tab = TABS.find((t) => t === sp.tab);
        return (
          <>
            <PageHeader
              title={res.data.title}
              breadcrumbs={[
                { label: res.data.viewer.committeeName, href: ctx.committeeHref },
                { label: "Meetings", href: meetingsHref },
                { label: res.data.title },
              ]}
            />
            <MeetingDetail ctx={{ campId: ctx.camp.campId, committeeId: ctx.committeeId, timeZone: ctx.camp.timeZone }} meeting={res.data} initialTab={tab} />
          </>
        );
      }}
    </MeetingsGate>
  );
}
