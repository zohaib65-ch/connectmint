import { LockKeyholeIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getCommitteeDashboard, getCommitteeProjects, type CommitteeWorkspace } from "@/features/committees/api";
import { scheduleInWords } from "@/features/committees/copy";
import { ActivityList, DashboardActions, SectionRetry, UpcomingEvents } from "@/features/committees/components/Dashboard";
import { CommitteeWorkspaceGate } from "@/features/committees/components/Gates";
import { MembershipAction } from "@/features/committees/components/MembershipAction";
import { RetryError } from "@/features/committees/components/RetryError";
import type { Committee } from "@/lib/api/domains/committees/types";
import { localDateInZone } from "@/lib/format/date";
import { MetaLine } from "@/components/shared/display/MetaLine";

export const metadata: Metadata = { title: "Committee" };

function GoalsAndSchedule({ c }: { c: Committee }) {
  return (
    <SectionCard title="Goals and meetings">
      {c.goals.length ? (
        <ol className="list-decimal space-y-1 pl-5">
          {c.goals.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground">No goals listed yet.</p>
      )}
      <p className="mt-3 text-sm">
        <span className="font-medium">Meeting schedule: </span>
        {c.meetingSchedule ? scheduleInWords(c.meetingSchedule) : "No regular meeting."}
      </p>
    </SectionCard>
  );
}

function BudgetCard({ c, ws }: { c: Committee; ws: CommitteeWorkspace }) {
  if (c.budgetPlanLocked)
    return (
      <SectionCard title="Budget this fiscal year">
        <Alert>
          <LockKeyholeIcon aria-hidden />
          <AlertTitle>Budgets are part of the Plus plan</AlertTitle>
          <AlertDescription>Amounts saved earlier are kept and come back when the camp upgrades.</AlertDescription>
        </Alert>
      </SectionCard>
    );
  if (!c.budget) return null;
  const b = c.budget;
  return (
    <SectionCard
      title="Budget this fiscal year"
      action={
        <Link className="text-sm underline underline-offset-4" href={`${ws.base}/finance?committeeId=${c.id}`}>
          Finance
        </Link>
      }
    >
      <MetaList
        items={[
          { label: "Allocated", value: <MoneyText value={b.allocated} /> },
          { label: "Committed", value: <MoneyText value={b.committed} /> },
          { label: "Actual", value: <MoneyText value={b.actual} /> },
          { label: "Available", value: <MoneyText value={b.available} emphasis /> },
        ]}
      />
      {c.viewer.canRequestFunds ? (
        <ButtonLink href={`${ws.base}/finance/requests/new?committeeId=${c.id}`} variant="outline" className="mt-3">
          Request funds
        </ButtonLink>
      ) : null}
    </SectionCard>
  );
}

function Summary({ ws }: { ws: CommitteeWorkspace }) {
  const c = ws.committee;
  const isPublic = c.visibility === "public";
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <SectionCard title="About">
          <p className="max-w-[72ch]">{c.description}</p>
          {!isPublic ? (
            <p className="mt-3 text-sm text-muted-foreground">This is a private committee. Members see its projects, meetings and documents.</p>
          ) : null}
          <div className="mt-4">
            <MembershipAction campId={ws.ctx.camp.campId} committee={c} isVerifiedAdult={ws.ctx.access.flags.isVerifiedAdult} size="default" fullWidth />
          </div>
        </SectionCard>
        {isPublic ? <GoalsAndSchedule c={c} /> : null}
      </div>
      <SectionCard title="People">
        <MetaList
          items={[
            { label: "Chair", value: c.chair.name },
            ...(c.coChair ? [{ label: "Co-chair", value: c.coChair.name }] : []),
            ...(c.memberCount !== undefined ? [{ label: "Members", value: <span className="tabular">{c.memberCount}</span> }] : []),
          ]}
        />
      </SectionCard>
    </div>
  );
}

/** COM-03 Workspace dashboard; non-members get the public or private summary. */
export default function CommitteeDashboardPage({ params }: { params: Promise<{ camp: string; committeeId: string }> }) {
  return (
    <CommitteeWorkspaceGate params={params} title="Committee" requireWorkspace={false}>
      {async (ws) => {
        if (!ws.canOpenWorkspace) return <Summary ws={ws} />;
        const c = ws.committee;
        const campId = ws.ctx.camp.campId;
        const tz = ws.ctx.camp.timeZone;
        const [{ dashboard, activity }, projects] = await Promise.all([getCommitteeDashboard(campId, c.id), getCommitteeProjects(campId, c.id, {})]);
        const today = localDateInZone(new Date(), tz);
        if (!dashboard.ok)
          return <RetryError title="We couldn't load this committee" description="Try again in a moment." requestId={dashboard.problem.requestId} />;
        const d = dashboard.data;
        return (
          <>
            <OfflineBanner />
            <DashboardActions
              campId={campId}
              committee={c}
              base={ws.base}
              meId={ws.ctx.me.id}
              today={today}
              members={projects.ok ? projects.data.members : []}
              projects={projects.ok ? projects.data.allProjects : []}
            />
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <StatGroup
                  label="Committee at a glance"
                  stats={[
                    { label: "Members", value: d.counts.members, href: `${ws.href}/members` },
                    { label: "Open projects", value: d.counts.openProjects, href: `${ws.href}/projects` },
                    { label: "Overdue tasks", value: d.counts.overdueTasks, href: `${ws.href}/projects?deadline=overdue&view=list` },
                    { label: "Upcoming events", value: d.counts.upcomingEvents, href: `${ws.base}/events?committeeId=${c.id}` },
                  ]}
                />
                <div className="space-y-6 lg:hidden">
                  <NextMeeting ws={ws} d={d} />
                  <BudgetCard c={c} ws={ws} />
                </div>
                <SectionCard title="Upcoming events">
                  <UpcomingEvents events={d.upcomingEvents} timeZone={tz} base={ws.base} committeeId={c.id} canCreate={c.viewer.canCreateEvent && c.status === "active"} />
                </SectionCard>
                <SectionCard title="Recent activity">
                  {activity.ok ? (
                    <ActivityList
                      campId={campId}
                      committeeId={c.id}
                      base={ws.base}
                      initial={activity.data.items}
                      nextCursor={activity.data.nextCursor}
                      timeZone={tz}
                      canInvite={c.viewer.canManageMembers}
                    />
                  ) : (
                    <SectionRetry text="We couldn't load recent activity." />
                  )}
                </SectionCard>
                <div className="lg:hidden">
                  <GoalsAndSchedule c={c} />
                </div>
              </div>
              <div className="hidden space-y-6 lg:block">
                <NextMeeting ws={ws} d={d} />
                <BudgetCard c={c} ws={ws} />
                <GoalsAndSchedule c={c} />
              </div>
            </div>
          </>
        );
      }}
    </CommitteeWorkspaceGate>
  );
}

function NextMeeting({ ws, d }: { ws: CommitteeWorkspace; d: { nextMeeting?: { id: string; startsAt: string; endsAt: string; place?: string; agendaCount: number } } }) {
  const m = d.nextMeeting;
  return (
    <SectionCard title="Next meeting">
      {m ? (
        <div className="space-y-2">
          <p className="font-medium">
            <DateText value={m.startsAt} end={m.endsAt} format="timeRange" timeZone={ws.ctx.camp.timeZone} />
          </p>
          <p className="text-sm text-muted-foreground">
            <MetaLine>
              <DateText value={m.startsAt} format="dateLong" timeZone={ws.ctx.camp.timeZone} />
              {m.place ? m.place : null}
              <>
                <span className="tabular">{m.agendaCount}</span> agenda items
              </>
            </MetaLine>
          </p>
          <Link className="text-sm font-medium underline underline-offset-4" href={`${ws.href}/meetings/${m.id}`}>
            Open meeting
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-muted-foreground">No meeting scheduled.</p>
          {ws.committee.viewer.canManage ? (
            <ButtonLink href={`${ws.href}/meetings?new=1`} variant="outline">
              Schedule meeting
            </ButtonLink>
          ) : null}
        </div>
      )}
    </SectionCard>
  );
}
