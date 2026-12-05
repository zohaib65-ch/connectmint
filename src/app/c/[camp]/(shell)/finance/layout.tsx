import type { ReactNode } from "react";
import { FinanceNav, type FinanceNavItem } from "@/features/finance/components/nav/FinanceNav";
import { hasRole } from "@/lib/permissions/access";
import { resolveCamp } from "@/lib/tenant/resolve";

type Params = Promise<{ camp: string }>;

/** Finance section tabs shared by FIN-01…FIN-12. Denials and plan locks are shown by each page, so failures render no tabs. */
export default async function FinanceLayout({ children, params }: { children: ReactNode; params: Params }) {
  const { camp } = await params;
  const r = await resolveCamp(camp);
  let items: FinanceNavItem[] = [];
  if (r.ok && r.ctx.camp.features.includes("finance")) {
    const keys = new Set(r.ctx.access.permissions.map((p) => p.key));
    const has = (...k: string[]) => k.some((x) => keys.has(x));
    const officer = has("finance.audit") || hasRole(r.ctx.access, "camp_admin");
    const figures = officer || has("finance.view", "finance.allocate");
    items = [
      { id: "overview", label: "Overview", path: "", show: true },
      { id: "approvals", label: "Approvals", path: "/approvals", show: has("finance.approve", "finance.view", "finance.request") },
      { id: "reimbursements", label: "Reimbursements", path: "/reimbursements", show: true },
      { id: "receipts", label: "Receipts", path: "/receipts", show: true },
      { id: "expenses", label: "Expenses", path: "/expenses", show: figures },
      { id: "allocations", label: "Allocations", path: "/allocations", show: figures },
      { id: "reports", label: "Reports", path: "/reports", show: figures },
      { id: "audit", label: "Audit", path: "/audit", show: !!officer },
      { id: "settings", label: "Settings", path: "/settings", show: !!officer },
    ]
      .filter((i) => i.show)
      .map(({ id, label, path }) => ({ id, label, path }));
  }
  return (
    <div className="w-full">
      <FinanceNav base={`/c/${camp}`} items={items} />
      {children}
    </div>
  );
}
