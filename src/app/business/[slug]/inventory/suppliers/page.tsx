import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getInventory } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { InventoryNav, SuppliersScreen } from "@/features/businesses/components/InventoryScreens";

export const metadata: Metadata = { title: "Suppliers" };

/** Who the business buys from. Business Pro, module inventory. */
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <BusinessGate params={params} title="Suppliers" permission="inventory.view" module="inventory">
      {async ({ business, base, location }) => {
        const [r] = await Promise.all([getInventory(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Suppliers" business={business} />;
        const pending = r.data.purchases.filter((p) => p.next.some((n) => n.action === "approve" && !n.blockedBy)).length;
        return (
          <div>
            <PageHeader title="Inventory" description="Stock per location, reorder alerts, purchase requests and suppliers." />
            <InventoryNav business={business} active="suppliers" pending={pending} />
            <SuppliersScreen business={business} suppliers={r.data.suppliers} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
