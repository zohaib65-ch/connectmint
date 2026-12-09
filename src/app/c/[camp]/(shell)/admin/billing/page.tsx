import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { BillingScreen } from "@/features/admin/components/BillingScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pick, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Billing" };

/** BIL-01: plan, usage, payment method, coupon. Stays open while the camp is suspended. */
export default async function BillingPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Billing", description: "Your plan, usage, payment method and invoices." };
  const gate = await adminGate(params, head, "billing.manage", "Only camp admins can manage billing.");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const result = await load("billingSummary", camp.campId);
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <BillingScreen campId={camp.campId} base={base} timeZone={camp.timeZone} data={d} returned={pick(sp.checkout, ["success", "cancel"] as const)} />}</PageState>
    </>
  );
}
