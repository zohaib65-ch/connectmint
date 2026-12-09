import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { PermissionsScreen } from "@/features/admin/components/PermissionsScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Roles and permissions" };

/** ADM-12: what each role can do in this camp. */
export default async function PermissionsPage({ params }: { params: Promise<{ camp: string }> }) {
  const head = { title: "Roles and permissions", description: "Change what each role can do. Admin access can't be removed from camp admins." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await load("permissionMatrix", camp.campId);
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <PermissionsScreen key={d.version} campId={camp.campId} data={d} />}</PageState>
    </>
  );
}
