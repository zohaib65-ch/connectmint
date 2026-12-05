import Link from "next/link";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import type { Committee } from "@/lib/api/domains/committees/types";
import { typeLabels } from "../copy";
import { CommitteeIcon } from "./CommitteeIcon";
import { CommitteeNav } from "./CommitteeNav";
import { WorkspaceHeading } from "./WorkspaceHeading";

/** Notice for linked Children's and Youth committees (rule 8). */
export function LinkedCommitteeNotice({ committee, base }: { committee: Committee; base: string }) {
  const links = committee.parent ? [committee.parent] : committee.subcommittees;
  if (!links.length) return null;
  return (
    <Alert>
      <AlertDescription>
        {committee.parent ? "Linked subcommittee of " : "Linked subcommittees: "}
        {links.map((l, i) => (
          <span key={l.id}>
            {i > 0 ? ", " : null}
            <Link className="font-medium underline underline-offset-4" href={`${base}/committees/${l.id}`}>
              {l.name}
            </Link>
          </span>
        ))}
        . Events are shared and approvals are coordinated.
      </AlertDescription>
    </Alert>
  );
}

/** Shared workspace chrome: breadcrumbs, icon, name, status, type, visibility and chair, then the tabs. */
export function WorkspaceHeader({ committee, base, canOpenWorkspace }: { committee: Committee; base: string; canOpenWorkspace: boolean }) {
  const href = `${base}/committees/${committee.id}`;
  return (
    <div className="mb-6 space-y-4">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={`${base}/committees`} />}>Committees</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{committee.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex items-start gap-3">
        <CommitteeIcon icon={committee.icon} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <WorkspaceHeading href={href} name={committee.name} />
            {committee.status === "paused" ? <StatusBadge status="pending" label="Paused" /> : null}
            {committee.status === "archived" ? <StatusBadge status="archived" /> : null}
          </div>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span>{typeLabels[committee.type]}</span>
            <span aria-hidden>·</span>
            <Badge variant="outline">{committee.visibility === "public" ? "Public" : "Private"}</Badge>
            <span aria-hidden>·</span>
            <span>Chair: {committee.chair.name}</span>
          </p>
        </div>
      </div>
      <LinkedCommitteeNotice committee={committee} base={base} />
      {canOpenWorkspace ? <CommitteeNav href={href} canViewReports={committee.viewer.canManage} /> : null}
    </div>
  );
}

export function WorkspaceHeaderSkeleton() {
  return (
    <div role="status" aria-label="Loading committee" className="mb-6 space-y-4">
      <Skeleton className="h-4 w-40" />
      <div className="flex items-center gap-3">
        <Skeleton className="size-14 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
