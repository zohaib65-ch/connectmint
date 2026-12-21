import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getInventory } from "@/features/businesses/api";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { InventoryNav, PurchasesScreen } from "@/features/businesses/components/InventoryScreens";

export const metadata: Metadata = { title: "Purchases" };

/** Purchase requests with approval (`?new=1&items=`). Business Pro, module inventory. */
export default function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string; items?: string }> }) {
  return (
    <BusinessGate params={params} title="Purchases" permission="inventory.view" module="inventory">
      {async ({ business, base, location }) => {
        const [sp, r] = await Promise.all([searchParams, getInventory(business.id, location)]);
        if (!r.ok) return <BusinessProblem base={base} problem={r.problem} title="Purchases" business={business} />;
        const pending = r.data.purchases.filter((p) => p.next.some((n) => n.action === "approve" && !n.blockedBy)).length;
        return (
          <div>
            <PageHeader title="Inventory" description="Stock per location, reorder alerts, purchase requests and suppliers." />
            <InventoryNav business={business} active="purchases" pending={pending} />
            <PurchasesScreen business={business} data={r.data} creating={sp.new === "1"} preset={(sp.items ?? "").split(",").filter(Boolean).slice(0, 50)} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
