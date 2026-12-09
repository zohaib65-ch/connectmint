import { ArchiveIcon, BellOffIcon, GlobeIcon, LockIcon, MailIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import type { GroupSummary } from "@/lib/api/domains/groups/types";
import { roleLabels, visibilityLabels } from "../labels";

const visIcon = { public: GlobeIcon, private: LockIcon, invite_only: MailIcon } as const;

export function GroupAvatar({ group, size = 48 }: { group: Pick<GroupSummary, "name" | "avatarUrl">; size?: number }) {
  return <InitialsAvatar name={group.name} src={group.avatarUrl} size={size} shape="square" kind="group" />;
}

/** Visibility, my role, muted and archived badges. */
export function GroupBadges({ group, showRole = true }: { group: GroupSummary; showRole?: boolean }) {
  const Icon = visIcon[group.visibility];
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge variant="outline">
        <Icon aria-hidden />
        {visibilityLabels[group.visibility]}
      </Badge>
      {showRole && group.myRole && group.myRole !== "member" ? <Badge variant="secondary">{roleLabels[group.myRole]}</Badge> : null}
      {group.muted ? (
        <Badge variant="outline">
          <BellOffIcon aria-hidden />
          Muted
        </Badge>
      ) : null}
      {group.archived ? (
        <Badge variant="outline">
          <ArchiveIcon aria-hidden />
          Archived
        </Badge>
      ) : null}
    </span>
  );
}

export const memberLabel = (n: number) => `${n} ${n === 1 ? "member" : "members"}`;
