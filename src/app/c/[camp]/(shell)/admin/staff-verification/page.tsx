import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { StaffVerification } from "@/features/admin/components/StaffVerification";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Staff directory verification" };

/** ADM-16: household staff listings waiting for verification. */
export default async function StaffVerificationPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Staff directory verification", description: "Check documents and verify household staff before residents see them." };
  const gate = await adminGate(params, head, "moderation.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const status = pick(sp.status, ["verified", "rejected", "suspended"] as const) ?? "pending";
  const result = await load("staffListings", camp.campId, { status, page: pageOf(sp.page) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <StaffVerification campId={camp.campId} base={base} timeZone={camp.timeZone} data={d} status={status} />}</PageState>
    </>
  );
}
