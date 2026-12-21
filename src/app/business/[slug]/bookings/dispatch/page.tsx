import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getDispatch, getMembers, getResources } from "@/features/businesses/api";
import { BookingsNav, DispatchScreen } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Dispatch" };

/** Dispatch board for a day (`?date=`): staff and resources against jobs. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> }) {
  return (
    <BusinessGate params={params} title="Dispatch" permission="bookings.manage" module="bookings">
      {async ({ business, base, location }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const sp = await searchParams;
        const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
        const [board, members, resources] = await Promise.all([getDispatch(business.id, date, location), getMembers(business.id, location), getResources(business.id, location)]);
        if (!board.ok) return <BusinessProblem base={base} problem={board.problem} title="Dispatch" business={business} />;
        return (
          <div>
            <PageHeader title="Bookings" description="Who and what goes where, by day. Clashes are refused." />
            <BookingsNav business={business} active="dispatch" />
            <DispatchScreen business={business} board={board.data} members={members && members.ok ? members.data : []} resources={resources && resources.ok ? resources.data : []} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
