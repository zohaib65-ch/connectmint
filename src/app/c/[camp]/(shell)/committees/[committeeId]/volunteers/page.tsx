import type { Metadata } from "next";
import { getVolunteers } from "@/features/meetings/api";
import { LoadFailure, MeetingsGate } from "@/features/meetings/components/MeetingsGate";
import { Volunteers } from "@/features/meetings/components/Volunteers";

export const metadata: Metadata = { title: "Volunteers" };

const DENIED = "Volunteer planning is for committee members. Event volunteer sign-ups are on each event's page.";

type Params = Promise<{ camp: string; committeeId: string }>;
type Search = Promise<{ view?: string; range?: string; fy?: string; q?: string }>;

/** COM-10 Volunteers. */
export default function VolunteersPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <MeetingsGate params={params} title="Volunteers" deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const range = sp.range === "past" ? "past" : "upcoming";
        const view = sp.view === "volunteers" ? "volunteers" : "opportunities";
        const res = await getVolunteers(ctx.camp.campId, ctx.committeeId, range, sp.fy, sp.q);
        if (!res.ok) return <LoadFailure problem={res.problem} denied={DENIED} errorTitle="We couldn't load volunteers. Try again." backHref={ctx.committeeHref} />;
        const { opportunities, volunteers, events } = res.data;
        return (
          <Volunteers
            ctx={{ campId: ctx.camp.campId, committeeId: ctx.committeeId, timeZone: ctx.camp.timeZone, base: ctx.base }}
            view={view}
            range={range}
            opportunities={opportunities}
            volunteers={volunteers}
            events={events}
            fiscalYear={sp.fy && volunteers.fiscalYears.includes(sp.fy) ? sp.fy : (volunteers.fiscalYears[0] ?? "")}
          />
        );
      }}
    </MeetingsGate>
  );
}
