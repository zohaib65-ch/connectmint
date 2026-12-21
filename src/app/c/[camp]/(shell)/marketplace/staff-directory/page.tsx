import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ProblemView } from "@/features/common/ProblemView";
import { pageParam, str, type SP } from "@/features/common/params";
import { STAFF_PAGE_SIZE, getStaffDirectory } from "@/features/marketplace/api";
import { StaffDirectory } from "@/features/marketplace/components/StaffDirectory";
import { hasRole } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Staff directory" };

/** MKT-03 Staff directory. `?q&role&language&page`, `?staff=` opens a row's dialog. */
export default function StaffDirectoryPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="marketplace">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const crumbs = [{ label: "Marketplace", href: `${base}/marketplace` }, { label: "Individual staff", href: `${base}/marketplace/staff` }];
        const q = { q: str(sp.q, 80), role: str(sp.role, 40), language: str(sp.language, 40) };
        const page = pageParam(sp.page);
        const res = await getStaffDirectory(ctx.camp.campId, { ...q, page });
        if (!res.ok)
          return (
            <ProblemView
              ctx={ctx}
              problem={res.problem}
              title="Staff directory"
              breadcrumbs={crumbs}
              feature="marketplace"
              featureName="Staff marketplace"
              denied="The staff directory is for residents and camp admins."
              errorTitle="We couldn't load the staff directory. Try again."
            />
          );
        const admin = hasRole(ctx.access, "camp_admin");
        return (
          <>
            <PageHeader
              title="Staff directory"
              description="Household staff verified by your camp."
              breadcrumbs={crumbs}
              actions={admin ? <ButtonLink href={`${base}/admin`} variant="outline">Manage verification</ButtonLink> : null}
            />
            <StaffDirectory ctx={{ base, timeZone: ctx.camp.timeZone, admin }} {...res.data} query={{ page, pageSize: STAFF_PAGE_SIZE, filtered: Boolean(q.q || q.role || q.language) }} />
          </>
        );
      }}
    </SectionGate>
  );
}
