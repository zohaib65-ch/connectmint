import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getAppointments, getBookings, getClients, getMembers } from "@/features/businesses/api";
import { BookingsCalendar, BookingsNav } from "@/features/businesses/components/JobScreens";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { BookingsScreen } from "@/features/businesses/components/WorkScreens";
import { can } from "@/features/businesses/labels";
import { addDays } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";

const monday = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

export const metadata: Metadata = { title: "Bookings" };

/** Client bookings and jobs. `?new=1` opens the booking dialog; `?status=` pre-filters. */
export default function BusinessBookingsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string; status?: string; view?: string; week?: string }> }) {
  return (
    <BusinessGate params={params} title="Bookings" permission="bookings.view" module="bookings">
      {async ({ business, base, location }) => {
        const manage = can(business, "bookings.manage");
        const [sp, bookings, clients, members] = await Promise.all([
          searchParams,
          getBookings(business.id, location),
          manage && can(business, "clients.view") ? getClients(business.id, location) : Promise.resolve(null),
          manage ? getMembers(business.id, location) : Promise.resolve(null),
        ]);
        const today = localDateInZone(new Date(), business.timeZone);
        if (!bookings.ok) return <BusinessProblem base={base} problem={bookings.problem} title="Bookings" business={business} />;
        if (sp.view === "calendar") {
          const appts = can(business, "clients.view") && business.modules.includes("clients") ? await getAppointments(business.id, location) : null;
          const week = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? monday(sp.week) : monday(today);
          return (
            <div>
              <PageHeader title="Bookings" description="The week at a glance: jobs, visits and client appointments." />
              <BookingsNav business={business} active="bookings" />
              <BookingsCalendar business={business} bookings={bookings.data.bookings} appointments={appts && appts.ok ? appts.data : []} weekStart={week} today={today} />
            </div>
          );
        }
        const status = ["requested", "confirmed", "completed", "cancelled"].includes(sp.status ?? "") ? sp.status : undefined;
        return (
          <div>
            <PageHeader title="Bookings" description={manage ? "Client visits and jobs, who's doing them and where." : "Jobs assigned to you."} />
            <BookingsNav business={business} active="bookings" />
            <BookingsScreen
              business={business}
              bookings={bookings.data.bookings}
              services={bookings.data.services}
              clients={clients && clients.ok ? clients.data : []}
              members={members && members.ok ? members.data : []}
              location={location}
              today={today}
              creating={sp.new === "1"}
              initialStatus={status}
            />
          </div>
        );
      }}
    </BusinessGate>
  );
}
