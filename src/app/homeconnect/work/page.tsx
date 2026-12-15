import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BriefcaseIcon } from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getStaffWorkplaces } from "@/features/households/api";
import { STAFF_ONLY, WorkProblem } from "@/features/households/components/StaffWork";
import { fmtDate } from "@/features/home-connect/labels";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "My work" };

/** M3 Batch 4: opens the first household the person works for; explains when there's none. */
export default async function StaffWorkIndexPage() {
  const session = await getSession();
  if (!session.token) redirect("/login?next=/homeconnect/work");
  const r = await getStaffWorkplaces();
  if (r.ok) {
    const first = r.data.find((w) => w.status !== "ended");
    if (first) redirect(`/homeconnect/work/${first.slug}`);
  }
  const ended = r.ok ? r.data.find((w) => w.status === "ended") : undefined;
  return (
    <div className="min-h-svh bg-background">
      <header className="flex h-16 items-center border-b bg-card px-4 md:px-6">
        <BrandLogo className="h-9" />
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 md:px-6">
        <PageHeader title="My work" />
        {!r.ok ? (
          r.problem.status === 401 ? null : <WorkProblem problem={r.problem} title="My work" base="/homeconnect" header={false} />
        ) : ended ? (
          <EmptyState
            icon={BriefcaseIcon}
            title={`Your work with ${ended.name} has ended`}
            description={`It ended${ended.endDate ? ` on ${fmtDate(ended.endDate, "long")}` : ""}. Its tasks, groceries and calendar are no longer shown.`}
            action={<ButtonLink href="/homeconnect" variant="outline">Go to HomeConnect</ButtonLink>}
          />
        ) : (
          <PermissionDenied reason={STAFF_ONLY} backHref="/homeconnect" backLabel="Go to HomeConnect" />
        )}
      </main>
    </div>
  );
}
