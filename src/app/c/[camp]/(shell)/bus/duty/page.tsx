import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getDuty } from "@/features/bus/api";
import { BusLiveRefresh } from "@/features/bus/components/BusClient";
import { BusGate, busProblem } from "@/features/bus/components/BusGate";
import { BusNav } from "@/features/bus/components/BusNav";
import { DutyCalendar } from "@/features/bus/components/duty/DutyCalendar";
import { addDaysToLocalDate, localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Bus duty shifts" };

type Search = Promise<{ from?: string; busId?: string; direction?: string; open?: string; mine?: string; layout?: string }>;

/** Monday on or before the date (two-week pages start on a Monday). */
function mondayOf(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDaysToLocalDate(date, day === 0 ? -6 : 1 - day);
}

/** BUS-04 Duty calendar. */
export default function DutyPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <BusGate params={params} need="programme" title="Duty">
      {async (ctx) => {
        const sp = await searchParams;
        const from = mondayOf(sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : localDateInZone(new Date(), ctx.timeZone));
        const to = addDaysToLocalDate(from, 13);
        const filters = {
          busId: ctx.bus.buses.some((b) => b.id === sp.busId) ? sp.busId : undefined,
          direction: sp.direction === "am" || sp.direction === "pm" ? sp.direction : undefined,
          open: sp.open === "1" || undefined,
          mine: sp.mine === "1" || undefined,
        };
        const r = await getDuty(ctx.campId, { from, to, ...filters });
        if (!r.ok) return busProblem(ctx, r.problem, "Duty", { errorTitle: "We couldn't load shifts" });
        return (
          <>
            <PageHeader title="Duty" description="Claim, release and swap bus duty shifts." />
            <BusNav ctx={ctx} active="duty" />
            <BusLiveRefresh topics={["bus:duty"]} />
            <div className="mt-6">
              <DutyCalendar
                ctx={{ campId: ctx.campId, busBase: ctx.busBase, timeZone: ctx.timeZone, buses: ctx.bus.buses }}
                {...r.data}
                range={{ from, to }}
                filters={{ ...filters, layout: sp.layout === "calendar" ? "calendar" : "list" }}
              />
            </div>
          </>
        );
      }}
    </BusGate>
  );
}
