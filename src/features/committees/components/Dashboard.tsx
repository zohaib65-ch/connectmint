"use client";

import { CalendarDaysIcon, EllipsisVerticalIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { ActivityItem, Committee, CommitteeDashboard, Member, Project } from "@/lib/api/domains/committees/types";
import { activityPageAction, leaveCommitteeAction } from "../actions";
import { ProjectDialog } from "./ProjectDialog";
import { MetaLine } from "@/components/shared/display/MetaLine";

const OFFLINE = "You're offline. Connect to make changes.";

/** COM-03 header actions: New project, New event, Message, and Leave committee in the menu. */
export function DashboardActions({
  campId,
  committee,
  base,
  meId,
  today,
  members,
  projects,
}: {
  campId: string;
  committee: Committee;
  base: string;
  meId: string;
  today: string;
  members: Member[];
  projects: Project[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [projectOpen, setProjectOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const v = committee.viewer;
  const href = `${base}/committees/${committee.id}`;
  const active = committee.status === "active";
  const pausedReason =
    committee.status === "paused" ? "This committee is paused. Reactivate it to start projects." : committee.status === "archived" ? "This committee is archived." : null;
  const canProject = v.isMember || v.canManage;

  return (
    <div className="mb-6 flex flex-wrap items-start gap-2">
      {canProject ? (
        <span className="inline-flex flex-col gap-1">
          <Button onClick={() => setProjectOpen(true)} disabled={!active || !online}>
            <PlusIcon aria-hidden />
            New project
          </Button>
          {pausedReason ? <span className="text-[13px] text-muted-foreground">{pausedReason}</span> : !online ? <span className="text-[13px] text-muted-foreground">{OFFLINE}</span> : null}
        </span>
      ) : null}
      <div className="hidden flex-wrap gap-2 sm:flex">
        {v.canCreateEvent && active ? (
          <ButtonLink href={`${base}/events/new?committeeId=${committee.id}`} variant="outline">
            New event
          </ButtonLink>
        ) : null}
        {v.isMember && committee.conversationId ? (
          <ButtonLink href={`${base}/messages/${committee.conversationId}`} variant="outline">
            Message
          </ButtonLink>
        ) : null}
        {v.canEdit ? (
          <ButtonLink href={`${href}/edit`} variant="outline">
            Edit committee
          </ButtonLink>
        ) : null}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-11" aria-label="More actions" />}>
          <EllipsisVerticalIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {v.canCreateEvent && active ? (
            <DropdownMenuItem className="sm:hidden" render={<Link href={`${base}/events/new?committeeId=${committee.id}`} />}>
              New event
            </DropdownMenuItem>
          ) : null}
          {v.isMember && committee.conversationId ? (
            <DropdownMenuItem className="sm:hidden" render={<Link href={`${base}/messages/${committee.conversationId}`} />}>
              Message
            </DropdownMenuItem>
          ) : null}
          {v.canEdit ? (
            <DropdownMenuItem className="sm:hidden" render={<Link href={`${href}/edit`} />}>
              Edit committee
            </DropdownMenuItem>
          ) : null}
          {v.canManageMembers ? <DropdownMenuItem render={<Link href={`${href}/members`} />}>Invite members</DropdownMenuItem> : null}
          {v.isMember ? (
            <DropdownMenuItem disabled={!online} onClick={() => setLeaveOpen(true)}>
              Leave committee
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <LeaveDialog campId={campId} committee={committee} open={leaveOpen} onOpenChange={setLeaveOpen} />
      {canProject ? (
        <ProjectDialog
          campId={campId}
          committeeId={committee.id}
          meId={meId}
          today={today}
          members={members}
          projects={projects}
          open={projectOpen}
          onOpenChange={setProjectOpen}
          onSaved={(p) => router.push(`${href}/projects/${p.id}`)}
        />
      ) : null}
    </div>
  );
}

export function UpcomingEvents({
  events,
  timeZone,
  base,
  committeeId,
  canCreate,
}: {
  events: CommitteeDashboard["upcomingEvents"];
  timeZone: string;
  base: string;
  committeeId: string;
  canCreate: boolean;
}) {
  if (!events.length)
    return (
      <EmptyState
        icon={CalendarDaysIcon}
        title="Committee events show here"
        description="None are planned yet."
        action={canCreate ? <ButtonLink href={`${base}/events/new?committeeId=${committeeId}`}>New event</ButtonLink> : undefined}
      />
    );
  return (
    <div className="space-y-3">
      <ItemGroup className="rounded-card border">
        {events.map((e) => (
          <Item key={e.id} render={<Link href={`${base}/events/${e.id}`} />}>
            <ItemContent>
              <ItemTitle>{e.title}</ItemTitle>
              <ItemDescription>
                <MetaLine>
                  <DateText value={e.startsAt} format="datetime" timeZone={timeZone} />
                  {e.place ? e.place : null}
                  {e.hostedBy}
                </MetaLine>
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      <Link href={`${base}/events?committeeId=${committeeId}`} className="text-sm font-medium underline underline-offset-4">
        See all events
      </Link>
    </div>
  );
}

/** "Recent activity" with Show more. Loads the next page through a Server Action. */
export function ActivityList({
  campId,
  committeeId,
  base,
  initial,
  nextCursor,
  timeZone,
  canInvite,
}: {
  campId: string;
  committeeId: string;
  base: string;
  initial: ActivityItem[];
  nextCursor: string | null;
  timeZone: string;
  canInvite: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(nextCursor);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const href = `${base}/committees/${committeeId}`;
  const linkOf = (a: ActivityItem) =>
    a.link.kind === "project"
      ? `${href}/projects/${a.link.id}`
      : a.link.kind === "meeting"
        ? `${href}/meetings/${a.link.id}`
        : a.link.kind === "event"
          ? `${base}/events/${a.link.id}`
          : a.link.kind === "member"
            ? `${href}/members`
            : href;

  if (!items.length)
    return (
      <EmptyState
        icon={CalendarDaysIcon}
        title="Activity shows here as members join, plan and meet"
        description="Nothing has happened yet."
        action={canInvite ? <ButtonLink href={`${href}/members`}>Invite members</ButtonLink> : undefined}
      />
    );

  const more = () =>
    start(async () => {
      if (!cursor) return;
      const r = await activityPageAction(campId, committeeId, cursor);
      if (!r.ok) {
        setError(true);
        return;
      }
      setError(false);
      setItems((x) => [...x, ...r.data.items]);
      setCursor(r.data.nextCursor);
    });

  return (
    <div className="space-y-3">
      <ItemGroup className="rounded-card border">
        {items.map((a) => (
          <Item key={a.id} render={<Link href={linkOf(a)} />}>
            <ItemContent>
              <ItemTitle className="font-normal">
                <span className="font-medium">{a.actor.name}</span> {a.summary}
              </ItemTitle>
              <ItemDescription>
                <DateText value={a.occurredAt} format="relative" timeZone={timeZone} />
              </ItemDescription>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>We couldn&apos;t load more activity.</AlertDescription>
          <AlertAction>
            <Button size="sm" variant="outline" onClick={more}>
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      {cursor ? (
        <Button variant="outline" onClick={more} disabled={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          Show more
        </Button>
      ) : null}
    </div>
  );
}

export function SectionRetry({ text }: { text: string }) {
  const router = useRouter();
  return (
    <Alert variant="destructive">
      <AlertDescription>{text}</AlertDescription>
      <AlertAction>
        <Button size="sm" variant="outline" onClick={() => router.refresh()}>
          Retry
        </Button>
      </AlertAction>
    </Alert>
  );
}

/** Leave committee confirmation, controlled so it can open from a menu item. Shared with COM-05. */
export function LeaveDialog({
  campId,
  committee,
  open,
  onOpenChange,
}: {
  campId: string;
  committee: Pick<Committee, "id" | "name">;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const leave = () =>
    start(async () => {
      const r = await leaveCommitteeAction(campId, committee.id);
      if (!r.ok) {
        setError(r.problem.code === "last_chair" ? "You're the chair. Assign a new chair before you leave." : (r.problem.detail ?? "We couldn't do that. Try again."));
        return;
      }
      onOpenChange(false);
      toast.add({ title: `You left ${committee.name}`, type: "success" });
      router.refresh();
    });
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => {
        setError(null);
        onOpenChange(o);
      }}
      title={`Leave ${committee.name}?`}
      description="You'll lose access to its workspace."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Stay
          </Button>
          <Button variant="destructive" onClick={leave} disabled={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            Leave committee
          </Button>
        </>
      }
    >
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </ResponsiveDialog>
  );
}
