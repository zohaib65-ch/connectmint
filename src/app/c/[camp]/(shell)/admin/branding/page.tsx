import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load } from "@/features/admin/api";
import { BrandingScreen } from "@/features/admin/components/BrandingScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";

export const metadata: Metadata = { title: "Branding" };

/** ADM-07: brand colour and logo with a live preview and the contrast guard. */
export default async function BrandingPage({ params }: { params: Promise<{ camp: string }> }) {
  const head = { title: "Branding", description: "Your camp's colour and logo." };
  const gate = await adminGate(params, head, "branding.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const result = await load("branding", camp.campId);
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>{(d) => <BrandingScreen campId={camp.campId} data={d} />}</PageState>
    </>
  );
}
