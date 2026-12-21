import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { getForms, getServices } from "@/features/businesses/api";
import { BookingsNav, FormsScreen } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Forms" };

/** Digital form builder. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Forms" permission="bookings.manage" module="bookings">
      {async ({ business, base }) => {
        const [r, services] = await Promise.all([getForms(business.id), getServices(business.id)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Forms" business={business} />;
        return (
          <div>
            <PageHeader title="Bookings" description="Simple digital forms, attached to jobs or to check-ins." />
            <BookingsNav business={business} active="forms" />
            <FormsScreen business={business} forms={r.data} services={services && services.ok ? services.data : []} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
