import "server-only";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { Access, Camp } from "@/lib/api/types";
import { can } from "@/lib/permissions/access";
import { resolveCamp } from "@/lib/tenant/resolve";

export type AdminCtx = { camp: Camp; access: Access; base: string; isAdmin: boolean; plan: { featureName: string; features: readonly string[]; isAdmin: boolean; billingHref: string } };
type Head = { title: string; description?: string; crumb?: boolean; actions?: ReactNode };

/** Resolves the camp and checks one key (admins pass everything under admin.access). */
export async function adminGate(
  params: Promise<{ camp: string }>,
  head: Head,
  key = "admin.access",
  reason = "This page is for camp admins. Ask a camp admin if you need access.",
): Promise<{ ok: true; ctx: AdminCtx } | { ok: false; node: ReactNode }> {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return { ok: false, node: <TenantDenied resolution={resolution} /> };
  const { camp, access } = resolution.ctx;
  const base = `/c/${camp.slug}`;
  const isAdmin = can(access, "admin.access");
  if (!can(access, key) && !isAdmin)
    return {
      ok: false,
      node: (
        <>
          <AdminHeader base={base} {...head} />
          <PermissionDenied reason={reason} backHref={`${base}/home`} backLabel="Go to Home" />
        </>
      ),
    };
  return {
    ok: true,
    ctx: { camp, access, base, isAdmin, plan: { featureName: "This feature", features: camp.features, isAdmin, billingHref: `${base}/admin/billing` } },
  };
}

export function AdminHeader({ base, title, description, crumb = true, actions }: Head & { base: string }) {
  return (
    <>
      <OfflineBanner />
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={crumb ? [{ label: "Camp admin", href: `${base}/admin` }, { label: title }] : undefined}
        actions={actions}
      />
    </>
  );
}
