import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getInventory } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { InventoryNav, MovementsScreen } from "@/features/businesses/components/InventoryScreens";

export const metadata: Metadata = { title: "Stock movements" };

/** Every stock change: used, received, corrected, counted. Business Pro, module inventory. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Stock movements" permission="inventory.view" module="inventory">
      {async ({ business, base, location }) => {
        const [r] = await Promise.all([getInventory(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Stock movements" business={business} />;
        const pending = r.data.purchases.filter((p) => p.next.some((n) => n.action === "approve" && !n.blockedBy)).length;
        return (
          <div>
            <PageHeader title="Inventory" description="Stock per location, reorder alerts, purchase requests and suppliers." />
            <InventoryNav business={business} active="movements" pending={pending} />
            <MovementsScreen business={business} movements={r.data.movements} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
