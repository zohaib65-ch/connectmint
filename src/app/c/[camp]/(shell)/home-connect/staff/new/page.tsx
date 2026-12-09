import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { AddStaffScreen } from "@/features/home-connect/components/AddStaffScreen";
import { HcGate } from "@/features/home-connect/components/HcGate";

export const metadata: Metadata = { title: "Add staff" };

/** HCL-03 Add staff. Household managers only. */
export default function AddStaffPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <HcGate params={params} title="Add staff">
      {(ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "People", href: `${ctx.hcBase}/people` }, { label: "Add staff" }];
        if (!ctx.manager)
          return (
            <>
              <PageHeader title="Add staff" breadcrumbs={crumbs} />
              <PermissionDenied reason="Only household managers can add staff." backHref={`${ctx.hcBase}/people`} backLabel="Go to People" />
            </>
          );
        return (
          <>
            <PageHeader title="Add staff" description="Staff see only their own tasks, checklists and what you allow below." breadcrumbs={crumbs} />
            <AddStaffScreen ctx={{ campId: ctx.campId, hcBase: ctx.hcBase, base: ctx.base, currency: ctx.currency, today: ctx.summary.date }} />
          </>
        );
      }}
    </HcGate>
  );
}
