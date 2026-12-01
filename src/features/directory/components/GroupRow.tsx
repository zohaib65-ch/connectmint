import Link from "next/link";
import { LockIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { DirectoryGroup } from "@/lib/api/domains/directory/types";
import { PersonAvatar } from "./PersonAvatar";

const statusBadge: Record<Exclude<DirectoryGroup["viewerStatus"], "none">, { status: "active" | "pending" | "invited"; label: string }> = {
  member: { status: "active", label: "Member" },
  pending: { status: "pending", label: "Request pending" },
  invited: { status: "invited", label: "Invited" },
};

/** A group links to GRP-03 and a committee to COM-03; those screens decide what a non-member sees. */
export function GroupRow({ group, base }: { group: DirectoryGroup; base: string }) {
  const href = group.type === "group" ? `${base}/groups/${group.id}` : `${base}/committees/${group.id}`;
  const badge = group.viewerStatus === "none" ? null : statusBadge[group.viewerStatus];
  return (
    <Item size="sm" className="relative min-h-16 rounded-none border-0 border-b last:border-b-0">
      <ItemMedia>
        <PersonAvatar name={group.name} src={group.avatarUrl} square />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>
          <Link href={href} className="font-medium underline-offset-4 hover:underline after:absolute after:inset-0">
            {group.name}
          </Link>
        </ItemTitle>
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
          <span>{group.type === "group" ? "Group" : "Committee"}</span>
          <span className="inline-flex items-center gap-1">
            {group.visibility === "private" ? <LockIcon aria-hidden className="size-3" /> : null}
            {group.visibility === "private" ? "Private" : "Public"}
          </span>
          {group.memberCount !== undefined ? (
            <span className="tabular">
              {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
            </span>
          ) : null}
        </p>
        {group.description ? <ItemDescription className="hidden lg:block">{group.description}</ItemDescription> : null}
      </ItemContent>
      {badge ? (
        <ItemActions>
          <StatusBadge status={badge.status} label={badge.label} size="sm" />
        </ItemActions>
      ) : null}
    </Item>
  );
}
