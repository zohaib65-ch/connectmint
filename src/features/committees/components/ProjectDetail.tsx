"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDownIcon, EllipsisVerticalIcon, ListChecksIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { DateField } from "@/components/forms/fields-advanced";
import { SelectField, TextField } from "@/components/forms/fields";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { AuditEntry, Member, Project, ProjectDetail as ProjectDetailData, Task } from "@/lib/api/domains/committees/types";
import { enqueue, listOutbox, onOutboxChange, replay, updateItem, type OutboxItem } from "@/lib/offline/outbox";
import { cn } from "@/lib/utils";
import {
  createTaskAction,
  deleteTaskAction,
  tickTaskAction,
  transitionProjectAction,
  updateProjectAction,
  updateTaskAction,
} from "../actions";
import { auditActionLabels } from "../copy";
import { taskSchema, type TaskValues } from "../schemas";
import { PriorityBadge, ProjectStatusBadge } from "./Projects";
import { ProjectDialog } from "./ProjectDialog";

type TickPayload = { committeeId: string; projectId: string; taskId: string; done: boolean; clientTimestamp: string };
type Queued = { state: "queued" | "syncing" | "failed"; error?: string; outboxId: string };


const OFFLINE = "You're offline. Connect to change the project. You can still tick tasks.";

/** COM-07 Project detail: tasks (optimistic ticks, queued offline), owners, dependencies and activity. */
export function ProjectDetail({
  campId,
  committeeId,
  href,
  meId,
  today,
  timeZone,
  project,
  activity,
  members,
  siblings,
  committeeActive,
}: {
  campId: string;
  committeeId: string;
  href: string;
  meId: string;
  today: string;
  timeZone: string;
  project: ProjectDetailData;
  activity: AuditEntry[];
  members: Member[];
  siblings: Project[];
  committeeActive: boolean;
}) {
  const router = useRouter();
  const online = useOnline();
  const [editing, setEditing] = useState(false);
  const [busy, startBusy] = useTransition();
  const [queued, setQueued] = useState<Record<string, Queued>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [tasks, applyTick] = useOptimistic(project.tasks, (cur: Task[], tick: { id: string; done: boolean }) =>
    cur.map((t) => (t.id === tick.id ? { ...t, done: tick.done } : t)),
  );
  const [editTask, setEditTask] = useState<Task | null>(null);
  const closed = project.status === "completed" || project.status === "archived";
  const openTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);
  const openDep = project.dependsOn.find((d) => d.status !== "completed" && d.status !== "archived");

  // ---- Offline outbox for task ticks ----
  const syncQueued = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter(
      (i) => i.kind === "task_tick" && i.campId === campId && (i.payload as TickPayload).projectId === project.id,
    );
    setQueued(Object.fromEntries(list.map((i) => [(i.payload as TickPayload).taskId, { state: i.state, error: i.error, outboxId: i.id }])));
  }, [campId, project.id]);

  const flush = useCallback(async () => {
    await replay(async (item) => {
      // Group to-do ticks share the "task_tick" kind; they carry a groupId instead of a committeeId.
      if (item.kind !== "task_tick" || item.campId !== campId || !(item.payload as Partial<TickPayload>).committeeId)
        return { ok: false, error: "Skipped", retryable: true };
      const p = item.payload as TickPayload;
      const r = await tickTaskAction(campId, p.committeeId, p.projectId, p.taskId, p.done, p.clientTimestamp);
      if (r.ok) return { ok: true };
      return { ok: false, error: r.problem.detail ?? "This task couldn't be updated.", retryable: r.problem.status >= 500 };
    }).catch(() => undefined);
    router.refresh();
  }, [campId, router]);

  useEffect(() => {
    const t = setTimeout(() => void syncQueued(), 0);
    const off = onOutboxChange(() => void syncQueued());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [syncQueued]);

  useEffect(() => {
    if (online) void flush();
  }, [online, flush]);

  const tick = (t: Task, done: boolean) => {
    setRowErrors((e) => ({ ...e, [t.id]: "" }));
    const clientTimestamp = new Date().toISOString();
    if (!online) {
      void enqueue("task_tick", campId, { committeeId, projectId: project.id, taskId: t.id, done, clientTimestamp } satisfies TickPayload);
      return;
    }
    startTransition(async () => {
      applyTick({ id: t.id, done });
      const r = await tickTaskAction(campId, committeeId, project.id, t.id, done, clientTimestamp);
      if (!r.ok) setRowErrors((e) => ({ ...e, [t.id]: r.problem.detail ?? "This task couldn't be updated. Try again." }));
      router.refresh();
    });
  };

  const transition = (action: "complete" | "archive" | "restore") =>
    startBusy(async () => {
      const r = await transitionProjectAction(campId, committeeId, project.id, action, project.version);
      const title = { complete: "Project completed", archive: "Project archived", restore: "Project restored" }[action];
      if (r.ok) toast.add({ title, type: "success" });
      else
        toast.add({
          title: "That didn't work",
          description: r.problem.status === 412 ? "This project changed. The page shows the latest version." : r.problem.detail,
          type: "error",
        });
      router.refresh();
    });

  const reopen = () =>
    startBusy(async () => {
      const r = await updateProjectAction(campId, committeeId, project.id, { status: "in_progress" }, project.version);
      if (r.ok) toast.add({ title: "Project reopened", type: "success" });
      else toast.add({ title: "Couldn't reopen the project", description: r.problem.detail, type: "error" });
      router.refresh();
    });

  const completeReason = openDep
    ? `Waiting on '${openDep.title}'`
    : openTasks.length
      ? `Finish the ${openTasks.length} open ${openTasks.length === 1 ? "task" : "tasks"} first`
      : null;

  const taskRow = (t: Task) => {
    const q = queued[t.id];
    const checkbox = (
      <Checkbox
        id={`task-${t.id}`}
        checked={t.done}
        disabled={!t.canTick || closed}
        onCheckedChange={(on) => tick(t, !!on)}
        aria-labelledby={`task-${t.id}-title`}
        className="size-5"
      />
    );
    return (
      <Item key={t.id} className="items-start">
        <div className="flex min-h-11 items-center">
          {t.canTick ? (
            checkbox
          ) : (
            <Tooltip>
              <TooltipTrigger render={<span tabIndex={0} />}>{checkbox}</TooltipTrigger>
              <TooltipContent>Only the assignee or a project owner can tick this task.</TooltipContent>
            </Tooltip>
          )}
        </div>
        <ItemContent>
          <ItemTitle id={`task-${t.id}-title`} className={cn(t.done && "text-muted-foreground line-through")}>
            {t.title}
          </ItemTitle>
          <ItemDescription className="flex flex-wrap items-center gap-2">
            {t.assignee ? (
              <span className="inline-flex items-center gap-1">
                <Avatar className="size-5">
                  <AvatarFallback className="text-[10px] bg-muted">
                    <PersonPlaceholder />
                  </AvatarFallback>
                </Avatar>
                {t.assignee.name}
              </span>
            ) : (
              <span>Unassigned</span>
            )}
            {t.dueDate ? (
              <span className={cn(!t.done && t.dueDate < today && "font-medium text-destructive")}>
                Due <DateText value={t.dueDate} format="dayMonth" timeZone={timeZone} />
              </span>
            ) : null}
            {q ? (
              <PendingSyncBadge
                state={q.state}
                onRetry={async () => {
                  const all = await listOutbox();
                  const item = all.find((i) => i.id === q.outboxId);
                  if (item) await updateItem({ ...item, state: "queued", error: undefined });
                  if (online) void flush();
                }}
              />
            ) : null}
          </ItemDescription>
          {q?.state === "failed" && q.error ? <p className="text-[13px] text-destructive">{q.error}</p> : null}
          {rowErrors[t.id] ? <p className="text-[13px] text-destructive">{rowErrors[t.id]}</p> : null}
        </ItemContent>
        {t.canEdit && !closed ? (
          <ItemActions>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${t.title}`} disabled={!online} />}
              >
                <EllipsisVerticalIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setEditTask(t)}>Edit task</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </ItemActions>
        ) : null}
      </Item>
    );
  };

  const tasksSection = (
    <SectionCard title="Tasks">
      <div className="space-y-4">
        {tasks.length ? (
          <div className="space-y-2">
            <p className="text-sm tabular">
              {doneTasks.length} of {tasks.length} done
            </p>
            <Progress value={tasks.length ? Math.round((doneTasks.length / tasks.length) * 100) : 0} aria-label="Tasks done" />
          </div>
        ) : null}
        {openTasks.length ? <ItemGroup className="rounded-card border">{openTasks.map(taskRow)}</ItemGroup> : null}
        {!tasks.length ? (
          <EmptyState
            icon={ListChecksIcon}
            title="Tasks show here"
            description="Break this project into steps so people know what to do."
          />
        ) : null}
        {!closed ? (
          <AddTask campId={campId} committeeId={committeeId} projectId={project.id} online={online} first={!tasks.length} />
        ) : null}
        {doneTasks.length ? (
          <Collapsible>
            <CollapsibleTrigger render={<Button variant="ghost" className="min-h-11" />}>
              <ChevronDownIcon aria-hidden />
              Show {doneTasks.length} completed
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ItemGroup className="mt-2 rounded-card border">{doneTasks.map(taskRow)}</ItemGroup>
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </div>
    </SectionCard>
  );

  const depLink = (d: { id: string; title: string; status: Project["status"] }) => (
    <li key={d.id} className="flex items-center justify-between gap-2">
      <Link href={`${href}/projects/${d.id}`} className="hover:underline">
        {d.title}
      </Link>
      <ProjectStatusBadge status={d.status} />
    </li>
  );

  const deps = (
    <SectionCard title="Depends on">
      {project.status === "blocked" && openDep ? (
        <Alert className="mb-3">
          <AlertDescription>This project is waiting on &apos;{openDep.title}&apos;.</AlertDescription>
        </Alert>
      ) : null}
      {project.dependsOn.length ? (
        <ul className="space-y-2">{project.dependsOn.map(depLink)}</ul>
      ) : (
        <p className="text-muted-foreground">Doesn&apos;t depend on other projects.</p>
      )}
      {project.neededBy.length ? (
        <>
          <h3 className="mt-4 mb-2 text-sm font-semibold">Needed by</h3>
          <ul className="space-y-2">{project.neededBy.map(depLink)}</ul>
        </>
      ) : null}
    </SectionCard>
  );

  const meta = (
    <SectionCard title="Details">
      <MetaList
        items={[
          { label: "Owners", value: project.owners.map((o) => o.name).join(", ") },
          {
            label: "Deadline",
            value: project.deadline ? <DateText value={project.deadline} format="date" timeZone={timeZone} /> : "No deadline",
          },
          { label: "Created by", value: project.createdBy.name },
          { label: "Created on", value: <DateText value={project.createdAt} format="date" timeZone={timeZone} /> },
          { label: "Last updated", value: <DateText value={project.updatedAt} format="relative" timeZone={timeZone} /> },
        ]}
      />
    </SectionCard>
  );

  const description = (
    <SectionCard title="Description">
      <p className="max-w-[72ch] whitespace-pre-line">{project.description || "No description yet."}</p>
    </SectionCard>
  );

  const activitySection = (
    <SectionCard title="Activity">
      {activity.length ? (
        <AuditTimeline
          timeZone={timeZone}
          entries={activity.map((e) => ({
            id: e.id,
            actor: e.actor.name,
            action: `${auditActionLabels[e.action] ?? e.action}${e.after && !e.before ? `: ${e.after}` : ""}`,
            at: e.occurredAt,
            change: e.before && e.after ? [{ field: "Status", from: e.before, to: e.after }] : undefined,
          }))}
        />
      ) : (
        <p className="text-muted-foreground">No changes yet.</p>
      )}
    </SectionCard>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ProjectStatusBadge status={project.status} />
        <PriorityBadge priority={project.priority} />
        <div className="ml-auto flex flex-wrap items-start gap-2">
          {project.canEdit && !closed ? (
            <span className="inline-flex flex-col items-end gap-1">
              <Button onClick={() => transition("complete")} disabled={busy || !!completeReason || !online}>
                {busy ? <Spinner aria-hidden /> : null}
                Mark complete
              </Button>
              {completeReason ? <span className="text-[13px] text-muted-foreground">{completeReason}</span> : null}
            </span>
          ) : null}
          {project.canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="outline" size="icon" className="size-11" aria-label="Project actions" disabled={!online} />}
              >
                <EllipsisVerticalIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {project.status !== "archived" ? <DropdownMenuItem onClick={() => setEditing(true)}>Edit project</DropdownMenuItem> : null}
                {project.status === "completed" ? <DropdownMenuItem onClick={reopen}>Reopen project</DropdownMenuItem> : null}
                {project.status === "completed" || project.status === "not_started" ? (
                  <DropdownMenuItem onClick={() => transition("archive")}>Archive project</DropdownMenuItem>
                ) : null}
                {project.status === "archived" ? (
                  <DropdownMenuItem onClick={() => transition("restore")}>Restore project</DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
      {!online ? (
        <Alert>
          <AlertDescription>{OFFLINE}</AlertDescription>
        </Alert>
      ) : null}
      {!committeeActive ? (
        <Alert>
          <AlertDescription>This committee isn&apos;t active, so new work is on hold.</AlertDescription>
        </Alert>
      ) : null}

      <div className={mainSideGrid}>
        <div className="contents lg:block lg:space-y-6">
          <div className="order-3 lg:order-none">{description}</div>
          <div className="order-1 lg:order-none">{tasksSection}</div>
        </div>
        <div className="contents lg:block lg:space-y-6">
          <div className="order-0 lg:order-none">{meta}</div>
          <div className="order-2 lg:order-none">{deps}</div>
          <div className="order-4 lg:order-none">{activitySection}</div>
        </div>
      </div>

      <ProjectDialog
        campId={campId}
        committeeId={committeeId}
        meId={meId}
        today={today}
        members={members}
        projects={siblings}
        project={project}
        open={editing}
        onOpenChange={setEditing}
        onSaved={() => router.refresh()}
      />
      {editTask ? (
        <EditTaskDialog
          key={editTask.id}
          campId={campId}
          committeeId={committeeId}
          project={project}
          task={editTask}
          members={members}
          timeZone={timeZone}
          onClose={() => setEditTask(null)}
        />
      ) : null}
    </div>
  );
}

function AddTask({
  campId,
  committeeId,
  projectId,
  online,
  first,
}: {
  campId: string;
  committeeId: string;
  projectId: string;
  online: boolean;
  first: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement>(null);
  const add = () =>
    start(async () => {
      const t = title.trim();
      if (t.length < 2 || t.length > 160) {
        setError("Enter a task of 2 to 160 characters.");
        ref.current?.focus();
        return;
      }
      const r = await createTaskAction(campId, committeeId, projectId, { title: t });
      if (!r.ok) {
        setError(r.problem.errors?.[0]?.message ?? r.problem.detail ?? "We couldn't add the task.");
        return;
      }
      toast.add({ title: "Task added", type: "success" });
      setTitle("");
      setError(null);
      router.refresh();
    });
  return (
    <form
      className="sticky bottom-[calc(var(--bottom-nav-height,0px)+0.5rem)] space-y-1 rounded-card bg-card md:static"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      noValidate
    >
      <Field data-invalid={!!error}>
        <div className="flex gap-2">
          <Input
            ref={ref}
            aria-label="New task"
            placeholder={first ? "Add the first task" : "Add a task"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={!!error}
            className="h-11"
            disabled={!online}
          />
          <Button type="submit" disabled={pending || !online} className="h-11">
            {pending ? <Spinner aria-hidden /> : null}
            Add task
          </Button>
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
    </form>
  );
}

function EditTaskDialog({
  campId,
  committeeId,
  project,
  task,
  members,
  timeZone,
  onClose,
}: {
  campId: string;
  committeeId: string;
  project: ProjectDetailData;
  task: Task;
  members: Member[];
  timeZone: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const deadlineLabel = project.deadline
    ? new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
        new Date(`${project.deadline}T00:00:00Z`),
      )
    : undefined;
  const form = useForm<TaskValues>({
    resolver: zodResolver(taskSchema(project.deadline, deadlineLabel)),
    defaultValues: { title: task.title, assigneeId: task.assignee?.id ?? "", dueDate: task.dueDate ?? "" },
  });
  void timeZone;
  const save = form.handleSubmit((v) =>
    start(async () => {
      const r = await updateTaskAction(
        campId,
        committeeId,
        project.id,
        task.id,
        { title: v.title.trim(), assigneeId: v.assigneeId || null, dueDate: v.dueDate || null },
        task.version,
      );
      if (!r.ok) {
        if (r.problem.status === 422) {
          const rest = applyServerErrors(form, r.problem);
          if (rest.length) setError(rest.join(" "));
        } else
          setError(
            r.problem.status === 412 ? "This task changed. Close and try again." : (r.problem.detail ?? "We couldn't save the task."),
          );
        return;
      }
      toast.add({ title: "Task updated", type: "success" });
      onClose();
      router.refresh();
    }),
  );
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Edit task"
      footer={
        <>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" className="mr-auto text-destructive">
                Delete task
              </Button>
            }
            title={`Delete '${task.title}'?`}
            description="This can't be undone."
            confirmLabel="Delete task"
            tone="destructive"
            onConfirm={async () => {
              const r = await deleteTaskAction(campId, committeeId, project.id, task.id);
              if (!r.ok) {
                setError(r.problem.detail ?? "We couldn't delete the task.");
                return false;
              }
              toast.add({ title: "Task deleted", type: "success" });
              onClose();
              router.refresh();
            }}
          />
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            Save task
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        noValidate
        className="space-y-4"
      >
        <TextField name="title" control={form.control} label="Task title" />
        <SelectField
          name="assigneeId"
          control={form.control}
          label="Assignee"
          options={[{ value: "", label: "Unassigned" }, ...members.map((m) => ({ value: m.person.id, label: m.person.name }))]}
        />
        <DateField name="dueDate" control={form.control} label="Due date (optional)" />
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
