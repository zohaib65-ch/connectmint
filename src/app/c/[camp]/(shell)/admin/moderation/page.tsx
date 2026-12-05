import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { TenantDenied } from "@/components/layout/TenantDenied";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getModerationQueue } from "@/features/wall/api";
import { ModerationOnline } from "@/features/wall/components/ModerationOnline";
import { ModerationView } from "@/features/wall/components/ModerationView";
import { RetryError } from "@/features/wall/components/RetryError";
import type { ModerationSort, ModerationSource, ReportCategory } from "@/lib/api/domains/wall/types";
import { can } from "@/lib/permissions/access";
import { resolveCamp } from "@/lib/tenant/resolve";

export const metadata: Metadata = { title: "Moderation" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const sources = ["wall", "groups", "feedback", "directory_profile"];
const categories = ["spam", "harassment", "inappropriate", "misinformation", "safety", "other"];
const sorts = ["-reportCount", "firstReportedAt", "-firstReportedAt"];
const header = <PageHeader title="Moderation" description="Reported posts, comments and messages waiting for a decision." />;

/** WAL-03: gated by moderation.manage (not the admin section), so coordinators with the key can use it. */
export default async function ModerationPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string }>;
  searchParams: Promise<Search>;
}) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return <TenantDenied resolution={resolution} />;
  const { camp, access } = resolution.ctx;
  if (!can(access, "moderation.manage")) {
    return (
      <>
        {header}
        <PermissionDenied
          reason="Moderation is for camp admins and coordinators with moderation rights."
          backHref={`/c/${camp.slug}/home`}
          backLabel="Go to Home"
        />
      </>
    );
  }
  const sp = await searchParams;
  const status = one(sp.status) === "resolved" ? "resolved" : "open";
  const source = sources.includes(one(sp.source)) ? (one(sp.source) as ModerationSource) : undefined;
  const category = categories.includes(one(sp.category)) ? (one(sp.category) as ReportCategory) : undefined;
  const safety = one(sp.safety) === "true" || undefined;
  const sort = sorts.includes(one(sp.sort)) ? (one(sp.sort) as ModerationSort) : "-reportCount";
  const page = Math.max(1, Math.min(1000, Number(one(sp.page)) || 1));
  const result = await getModerationQueue(camp.campId, { status, source, category, safety, sort, page, limit: 20 });
  return (
    <>
      <OfflineBanner />
      {header}
      <ModerationOnline>
        {!result.ok ? (
          result.problem.status === 403 ? (
            <PermissionDenied reason="Moderation is for camp admins and coordinators with moderation rights." />
          ) : (
            <RetryError description="We couldn't load reports. Try again." requestId={result.problem.requestId} />
          )
        ) : (
          <ModerationView
            slug={camp.slug}
            campId={camp.campId}
            timeZone={camp.timeZone}
            data={result.data}
            status={status}
            source={source}
            sort={sort}
            filtered={Boolean(source || category || safety)}
          />
        )}
      </ModerationOnline>
    </>
  );
}
