import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ProblemView } from "@/features/common/ProblemView";
import { int, monthParam, monthRange, oneOf, pageParam, str, type SP } from "@/features/common/params";
import { PAGE_SIZE, getSchoolHub } from "@/features/school/api";
import { SchoolHub } from "@/features/school/components/SchoolHub";
import { localDateInZone } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "School hub" };

const DENIED = "The School hub is for camp residents. Ask your camp admin if you need access.";

/** SCH-01 School hub. `?tab=notices|calendar|activities|documents`, `?filter=all|unread|urgent`, `?month=YYYY-MM`, `?q&grade&weekday`, `?page`. */
export default function SchoolPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<SP> }) {
  return (
    <SectionGate params={params} section="school">
      {async (ctx) => {
        const sp = await searchParams;
        const base = `/c/${ctx.camp.slug}`;
        const today = localDateInZone(new Date(), ctx.camp.timeZone);
        const tab = oneOf(sp.tab, ["notices", "calendar", "activities", "documents"] as const, "notices");
        const month = monthParam(sp.month) ?? today.slice(0, 7);
        const q = { q: str(sp.q, 80), grade: str(sp.grade, 20), weekday: int(sp.weekday, 1, 7) };
        const res = await getSchoolHub(ctx.camp.campId, tab, { filter: oneOf(sp.filter, ["all", "unread", "urgent"] as const, "all"), page: pageParam(sp.page), ...monthRange(month), ...q });
        const canManageContent = can(ctx.access, "content.manage");
        if (!res.ok)
          return <ProblemView ctx={ctx} problem={res.problem} title="School" breadcrumbs={[]} feature="school" featureName="School hub" denied={DENIED} errorTitle="We couldn't load the School hub. Try again in a moment." />;
        const school = res.data.overview.school;
        return (
          <>
            <PageHeader
              title="School"
              description={school?.name}
              actions={canManageContent && school ? <ButtonLink href={`${base}/admin/content`} variant="outline">Manage school content</ButtonLink> : null}
            />
            <SchoolHub
              ctx={{ campId: ctx.camp.campId, base, timeZone: ctx.camp.timeZone, today, canManageContent }}
              tab={tab}
              {...res.data}
              query={{ filter: oneOf(sp.filter, ["all", "unread", "urgent"] as const, "all"), page: pageParam(sp.page), month, filtered: Boolean(q.q || q.grade || q.weekday), pageSize: PAGE_SIZE }}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
