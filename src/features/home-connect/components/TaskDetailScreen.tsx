"use client";

// HCL-05 Task detail for household adults and the assigned staff member: status and actions, checklist steps (ticks
// queue offline), the lifecycle assign → notify → start → complete → verify → archive or repeat, and nearby dates.

import { PencilIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ChecklistTemplate, HcPerson, TaskDetail, TimelineStage } from "@/lib/api/domains/home-connect/types";
import { cn } from "@/lib/utils";
import { staffTickTaskItemAction, tickTaskItemAction } from "../actions";
import { fmtDate, occurrenceBadge, recurrenceText, stageLabel } from "../labels";
import { HcLiveRefresh, useHcOutbox, type HcPayload } from "./HcClient";
import { OccurrenceList } from "./TaskBits";
import { TaskFormDialog } from "./TaskForm";

type Ctx = { campId: string; detailBase: string; timeZone: string; householdIds: string[]; today: string };

const LIFECYCLE: TimelineStage[] = ["assigned", "notified", "started", "completed", "verified"];

export function TaskDetailScreen({ ctx, detail, people, templates, properties }: { ctx: Ctx; detail: TaskDetail; people?: HcPerson[]; templates?: ChecklistTemplate[]; properties?: { id: string; name: string }[] }) {
  const { task, occurrence: o } = detail;
  const staff = detail.viewer === "staff";
  const [editing, setEditing] = useState(false);
  const send = useCallback(
    (p: HcPayload, key: string) => {
      const input = { campId: ctx.campId, key, taskId: p.taskId as string, occurrenceId: p.occurrenceId as string, itemId: p.itemId as string, tick: { done: p.done as boolean, clientAt: p.clientAt as string } };
      return p.staff ? staffTickTaskItemAction(input) : tickTaskItemAction(input);
    },
    [ctx.campId],
  );
  const box = useHcOutbox(ctx.campId, "task_tick", send, staff ? "staff" : "household");
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const canTick = o.allowedActions.includes("tick");

  const tick = async (itemId: string, done: boolean) => {
    const ref = `${o.id}~${itemId}`;
    setLocal((l) => ({ ...l, [itemId]: done }));
    setErrors((e) => ({ ...e, [itemId]: "" }));
    const payload = { ref, staff, taskId: task.id, occurrenceId: o.id, itemId, done, clientAt: new Date().toISOString() };
    if (!box.online) {
      await box.queue(payload);
      return;
    }
    const r = await send({ ...payload, domain: "home_connect" }, crypto.randomUUID()).catch(() => null);
    if (!r || !r.ok) {
      setLocal((l) => ({ ...l, [itemId]: !done }));
      setErrors((e) => ({ ...e, [itemId]: r && !r.ok ? (r.problem.detail ?? "This step couldn’t be saved. Try again.") : "You’re offline or the server didn’t answer. Try again." }));
    }
  };

  const reached = new Set(o.timeline.map((t) => t.stage));
  const stages = LIFECYCLE.filter((s) => s !== "verified" || o.requiresVerification);
  const badge = occurrenceBadge[o.status];

  return (
    <div className="grid gap-6">
      <HcLiveRefresh householdIds={ctx.householdIds} />
      {!box.online ? <OfflineBanner pendingCount={box.count} message="You’re offline. Checklist ticks are saved on this device and sync when you’re back online. Start, complete and check need a connection." /> : null}

      <OccurrenceList items={[o]} ctx={{ campId: ctx.campId, detailBase: ctx.detailBase, viewer: detail.viewer, online: box.online, today: ctx.today }} people={people} showDate />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          {o.checklist ? (
            <SectionCard title={task.checklistTitle ?? "Checklist"}>
              <ul className="grid gap-1">
                {o.checklist.items.map((i) => {
                  const done = local[i.id] ?? i.done;
                  const q = box.queued[`${o.id}~${i.id}`];
                  return (
                    <li key={i.id} className="flex flex-wrap items-center gap-3 border-b py-1 last:border-0">
                      <label className="flex min-h-11 flex-1 items-center gap-3">
                        <Checkbox checked={done} disabled={!canTick} onCheckedChange={(on) => void tick(i.id, !!on)} className="size-5" />
                        <span className={cn(done && "text-muted-foreground line-through")}>
                          {i.label}
                          {i.required ? <span className="text-muted-foreground"> (required)</span> : null}
                        </span>
                      </label>
                      {q ? <PendingSyncBadge state={q.state} onRetry={() => void box.retry(`${o.id}~${i.id}`)} /> : null}
                      {i.doneBy && done && !q ? <span className="text-xs text-muted-foreground">{i.doneBy}</span> : null}
                      {q?.state === "failed" && q.error ? <p className="w-full text-sm text-destructive">{q.error}</p> : null}
                      {errors[i.id] ? <p className="w-full text-sm text-destructive">{errors[i.id]}</p> : null}
                    </li>
                  );
                })}
              </ul>
              {!canTick ? <p className="mt-2 text-sm text-muted-foreground">{staff ? "Start the task to tick steps." : "Only the assignee ticks steps."}</p> : null}
            </SectionCard>
          ) : null}

          <SectionCard title="Progress">
            <ol className="mb-4 flex flex-wrap gap-2" aria-label="Lifecycle">
              {stages.map((s) => (
                <li key={s}>
                  <StatusBadge status={reached.has(s) ? "completed" : "draft"} label={stageLabel[s]} size="sm" />
                </li>
              ))}
              <li>
                <StatusBadge status={task.archivedAt ? "archived" : "scheduled"} label={task.archivedAt ? "Archived" : task.recurrence.type === "one_time" ? "Then archived" : "Then repeats"} size="sm" />
              </li>
            </ol>
            <ol className="grid gap-2 text-sm">
              {o.timeline.map((t, i) => (
                <li key={i} className="border-l-2 pl-3">
                  <p>
                    <span className="font-medium">{stageLabel[t.stage]}</span>
                    {t.actor ? ` by ${t.actor}` : ""}
                  </p>
                  <p className="text-muted-foreground">
                    {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.timeZone }).format(new Date(t.at))}
                  </p>
                  {t.note ? <p>“{t.note}”</p> : null}
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>

        <div className="grid content-start gap-6">
          <SectionCard
            title="Task"
            action={
              !staff && people && templates && !task.archivedAt ? (
                <Button size="sm" variant="outline" className="min-h-11" disabled={!box.online} onClick={() => setEditing(true)}>
                  <PencilIcon aria-hidden /> Edit
                </Button>
              ) : undefined
            }
          >
            <MetaList
              items={[
                { label: "Status", value: <StatusBadge status={badge.status} label={badge.label} size="sm" /> },
                { label: "Assigned to", value: o.assignee.name },
                { label: "Repeat", value: recurrenceText(task.recurrence) },
                { label: "Time zone", value: ctx.timeZone },
                {
                  label: "On leave",
                  value: task.leaveRule ? (task.leaveRule.mode === "skip" ? "Skipped that day" : `Given to ${task.leaveFallback?.name ?? "someone else"}`) : "Flagged for the household to reassign",
                },
                { label: "Check when done", value: task.requiresVerification ? "Yes" : "No" },
                ...(task.details ? [{ label: "Details", value: task.details }] : []),
                { label: "Created by", value: detail.createdBy.name },
              ]}
            />
          </SectionCard>
          {detail.previous.length || detail.next.length ? (
            <SectionCard title="Other dates">
              <ul className="grid gap-1 text-sm">
                {[...detail.previous, ...detail.next].map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2">
                    <Link href={`${ctx.detailBase}/${task.id}?occurrence=${x.id}`} className="underline-offset-4 hover:underline">
                      {fmtDate(x.dueDate, "weekday")}
                    </Link>
                    <StatusBadge status={occurrenceBadge[x.status].status} label={occurrenceBadge[x.status].label} size="sm" />
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}
        </div>
      </div>

      {editing && people && templates ? (
        <TaskFormDialog open={editing} onOpenChange={setEditing} campId={ctx.campId} timeZone={ctx.timeZone} today={ctx.today} people={people} templates={templates} task={task} occurrenceId={o.id} properties={properties} />
      ) : null}
    </div>
  );
}
