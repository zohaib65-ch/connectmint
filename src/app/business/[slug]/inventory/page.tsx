import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getInventory } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { InventoryNav, StockScreen } from "@/features/businesses/components/InventoryScreens";

export const metadata: Metadata = { title: "Inventory" };

/** Stock levels with low-stock alerts (`?low=1`). Business Pro, module inventory. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ low?: string }> }) {
  return (
    <BusinessGate params={params} title="Inventory" permission="inventory.view" module="inventory">
      {async ({ business, base, location }) => {
        const [sp, r] = await Promise.all([searchParams, getInventory(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Inventory" business={business} />;
        const pending = r.data.purchases.filter((p) => p.next.some((n) => n.action === "approve" && !n.blockedBy)).length;
        return (
          <div>
            <PageHeader title="Inventory" description="Stock per location, reorder alerts, purchase requests and suppliers." />
            <InventoryNav business={business} active="stock" pending={pending} />
            <StockScreen business={business} data={r.data} lowOnly={sp.low === "1"} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
