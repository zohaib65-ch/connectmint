import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { SettingsScreen } from "@/features/admin/components/SettingsScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Camp settings" };

/** ADM-21: profile, region, currency and feature switches. */
export default async function SettingsPage({ params }: { params: Promise<{ camp: string }> }) {
  const head = { title: "Camp settings", description: "Profile, region and features." };
  const gate = await adminGate(params, head);
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await load("campSettings", camp.campId);
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <SettingsScreen key={d.version} campId={camp.campId} base={base} data={d} />}</PageState>
    </>
  );
}
