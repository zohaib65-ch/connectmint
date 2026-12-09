"use client";

import { ArrowLeftIcon, AtSignIcon, BellIcon, BellOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { GroupDetail } from "@/lib/api/domains/groups/types";
import { levelLabels } from "../../messaging/labels";
import { NotificationLevelMenu } from "../../messaging/components/NotificationLevelMenu";
import { setGroupNotificationsAction } from "../actions";
import { GroupAvatar, GroupBadges, memberLabel } from "./GroupBits";

export type GroupTab = "chat" | "plan" | "media" | "settings";

/** Header and tabs shared by GRP-03…06. Non-members see only the header. */
export function GroupHeader({ campId, base, group, active }: { campId: string; base: string; group: GroupDetail; active: GroupTab | null }) {
  const router = useRouter();
  const online = useOnline();
  const href = `${base}/groups/${group.id}`;
  const member = group.joinState === "member";
  return (
    <div className="mb-4 space-y-3">
      <div className="flex items-center gap-3">
        <ButtonLink href={`${base}/groups`} variant="ghost" size="icon" className="size-11 shrink-0" aria-label="Back to groups">
          <ArrowLeftIcon aria-hidden />
        </ButtonLink>
        <GroupAvatar group={group} size={44} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{group.name}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {group.category.label} · {memberLabel(group.memberCount)}
            </span>
            <span className="hidden sm:inline-flex">
              <GroupBadges group={group} />
            </span>
          </div>
        </div>
        {member ? (
          <NotificationLevelMenu
            level={group.level}
            disabled={!online}
            onChange={async (level, mutedUntil) => {
              const r = await setGroupNotificationsAction({ campId, groupId: group.id, level, mutedUntil });
              if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't change notifications.", type: "error" });
              toast.add({ title: `Notifications set to ${levelLabels[level]}`, type: "success" });
              router.refresh();
            }}
            trigger={
              <Button variant="ghost" size="icon" className="size-11" aria-label={`Notifications: ${levelLabels[group.level]}`}>
                {group.level === "muted" ? <BellOffIcon aria-hidden /> : group.level === "mentions" ? <AtSignIcon aria-hidden /> : <BellIcon aria-hidden />}
              </Button>
            }
          />
        ) : null}
      </div>
      {member && active ? (
        <NavTabs
          label="Group sections"
          active={active}
          tabs={[
            { id: "chat", label: "Chat", href },
            { id: "plan", label: "Plan", href: `${href}/plan` },
            { id: "media", label: "Media", href: `${href}/media` },
            { id: "settings", label: group.isAdmin || group.canModerate ? "Settings" : "Info", href: `${href}/settings` },
          ]}
        />
      ) : null}
    </div>
  );
}
