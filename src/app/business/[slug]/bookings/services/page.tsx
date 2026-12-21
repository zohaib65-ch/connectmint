import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { can } from "@/features/businesses/labels";
import { getForms, getServices } from "@/features/businesses/api";
import { BookingsNav, ServicesScreen } from "@/features/businesses/components/JobScreens";

export const metadata: Metadata = { title: "Services" };

/** Service catalog. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Services" permission="bookings.view" module="bookings">
      {async ({ business, base }) => {
        const manage = can(business, "bookings.manage");
        const [r, forms] = await Promise.all([getServices(business.id), manage ? getForms(business.id) : null]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Services" business={business} />;
        return (
          <div>
            <PageHeader title="Bookings" description="What you sell, at what price and how long it takes." />
            <BookingsNav business={business} active="services" />
            <ServicesScreen business={business} services={r.data} forms={forms && forms.ok ? forms.data : []} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
