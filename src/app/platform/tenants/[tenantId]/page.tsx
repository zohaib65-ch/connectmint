import type { Metadata } from "next";
import { load } from "@/features/admin/api";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { TenantDetailView } from "@/features/platform/components/PlatformViews";

export const metadata: Metadata = { title: "Tenant" };

/** PLT-03: one tenant — status, overrides, invoices, tickets, history. */
export default async function TenantPage({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  await requireSession(`/platform/tenants/${tenantId}`);
  const result = await load("platformTenant", tenantId);
  return (
    <PlatformFrame active="tenants" title={result.ok ? result.data.name : "Tenant"} breadcrumbs={[{ label: "Tenants", href: "/platform/tenants" }, { label: result.ok ? result.data.name : "Tenant" }]} result={result}>
      {(d) => <TenantDetailView t={d} />}
    </PlatformFrame>
  );
}
