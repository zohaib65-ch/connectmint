import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { SecurityScreen } from "@/features/admin/components/SecurityScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Security" };

/** ADM-20: sessions and single sign-on. */
export default async function SecurityPage({ params }: { params: Promise<{ camp: string }> }) {
  const head = { title: "Security", description: "Session limits, sign everyone out and single sign-on." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await loadAll({ security: load("securitySettings", camp.campId), sso: load("ssoSettings", camp.campId) });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <SecurityScreen key={`${d.security.version}-${d.sso.version}`} campId={camp.campId} base={base} timeZone={camp.timeZone} security={d.security} sso={d.sso} features={camp.features} />}</PageState>
    </>
  );
}
