"use client";

// Tasks and projects (M4 Batch 2): one task list with a list view and a Kanban board (columns from BOARD_COLUMNS),
// filters by status, assignee and project (location from the shell switcher), checklists, approvals for finished work,
// projects with their own board, and recurring checklists that create a task on every due date.

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle2Icon, FolderKanbanIcon, ListChecksIcon, ListPlusIcon, ListTodoIcon, PlusIcon, RepeatIcon, UndoIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { cn } from "@/lib/utils";
import type { Business, BusinessClient, BusinessMember, BusinessProject, BusinessTask, RecurringChecklist } from "@/lib/api/domains/businesses/types";
import { createProjectAction, createRecurringAction, createTaskAction, reviewTaskAction, setChecklistItemAction, setProjectStatusAction, setRecurringActiveAction, setTaskStatusAction } from "../actions";
import { BOARD_COLUMNS, can, priorityLabel, projectBadge, repeatLabel, taskBadge, WEEKDAYS } from "../labels";
import { locationName } from "./BusinessBits";

const activeLocations = (b: Business, location: string | null) => b.locations.filter((l) => !l.paused && (!location || l.id === location));
const paused = (b: Business, id: string) => Boolean(b.locations.find((l) => l.id === id)?.paused);
const staffAt = (members: BusinessMember[], locationId: string) => members.filter((m) => m.status !== "ended" && m.status !== "invited" && m.role !== "customer" && (["owner", "admin", "finance"].includes(m.role) || m.locationIds.includes(locationId)));

export type TasksTab = "tasks" | "projects" | "checklists";
export function TasksNav({ business: b, active, reviews }: { business: Business; active: TasksTab; reviews?: number }) {
  const base = `/business/${b.slug}/tasks`;
  return (
    <NavTabs
      label="Tasks"
      active={active}
      scroll
      className="mb-6"
      tabs={[
        { id: "tasks", label: "Tasks", href: base, count: reviews || undefined },
        { id: "projects", label: "Projects", href: `${base}/projects` },
        ...(can(b, "tasks.manage") ? [{ id: "checklists", label: "Recurring checklists", href: `${base}/checklists` }] : []),
      ]}
    />
  );
}

// ---- Task list and board --------------------------------------------------------------------------------------------

export function TasksScreen({
  business: b,
  tasks,
  members,
  projects,
  location,
  today,
  creating,
  view,
  basePath,
  project,
  initial,
}: {
  business: Business;
  tasks: BusinessTask[];
  members: BusinessMember[];
  projects: BusinessProject[];
  location: string | null;
  today: string;
  creating: boolean;
  view: "list" | "board";
  /** Where the view toggle links to (the tasks page or a project's page). */
  basePath: string;
  /** On a project's page: its tasks only, and new tasks join it. */
  project?: BusinessProject;
  initial: { status?: string; assignee?: string; project?: string };
}) {
  const manage = can(b, "tasks.manage");
  // The tasks page defaults to the list; a project's page to its board.
  const viewParam = (v: "list" | "board") => (project ? (v === "list" ? "list" : undefined) : v === "board" ? "board" : undefined);
  const nav = useParamNav(basePath, { view: viewParam(view), status: initial.status, assignee: initial.assignee, project: initial.project });
  const status = initial.status ?? (view === "board" ? "all" : "not_done");
  const assignee = initial.assignee ?? "all";
  const projectFilter = project ? project.id : (initial.project ?? "all");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(creating && manage);
  const rows = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (status === "all" || (status === "not_done" ? t.status !== "done" : status === "overdue" ? t.status !== "done" && Boolean(t.dueOn && t.dueOn < today) : t.status === status)) &&
          (assignee === "all" || (assignee === "me" ? t.assignee?.id === b.viewer.memberId : assignee === "none" ? !t.assignee : t.assignee?.id === assignee)) &&
          (projectFilter === "all" || (projectFilter === "none" ? !t.projectId : t.projectId === projectFilter)),
      ),
    [tasks, status, assignee, projectFilter, today, b.viewer.memberId],
  );
  const reviews = tasks.filter((t) => t.status === "review" && t.assignee?.id !== b.viewer.memberId).length;
  const current = tasks.find((t) => t.id === open) ?? null;
  const people = [...new Map(tasks.flatMap((t) => (t.assignee ? [[t.assignee.id, t.assignee.name] as const] : []))).entries()].sort((a, c) => a[1].localeCompare(c[1]));

  const columns: DataColumn<BusinessTask>[] = [
    {
      id: "title",
      header: "Task",
      cell: (t) => (
        <Button variant="link" onClick={() => setOpen(t.id)} className="h-auto p-0 text-left font-medium whitespace-normal">
          {t.title}
          {t.recurringId ? <RepeatIcon aria-label="Recurring checklist" className="ml-1 inline size-3.5 text-muted-foreground" /> : null}
        </Button>
      ),
      sortable: true,
      sortValue: (t) => t.title,
    },
    { id: "assignee", header: "Assigned to", cell: (t) => t.assignee?.name ?? "Unassigned", sortable: true, sortValue: (t) => t.assignee?.name ?? "~" },
    ...(project ? [] : [{ id: "project", header: "Project", cell: (t: BusinessTask) => t.projectName ?? "—", hideOnMobile: true }]),
    { id: "location", header: "Location", cell: (t) => locationName(b, t.locationId), hideOnMobile: true },
    { id: "due", header: "Due", sortable: true, sortValue: (t) => t.dueOn ?? "9999", cell: (t) => <Due task={t} today={today} /> },
    { id: "checklist", header: "Checklist", cell: (t) => (t.checklist.length ? `${t.checklist.filter((c) => c.done).length} of ${t.checklist.length}` : "—"), hideOnMobile: true },
    { id: "priority", header: "Priority", cell: (t) => (t.priority === "high" ? <Badge variant="secondary">High</Badge> : priorityLabel[t.priority]), hideOnMobile: true },
    { id: "status", header: "Status", cell: (t) => <StatusBadge size="sm" {...taskBadge[t.status]} /> },
  ];

  return (
    <div className="space-y-4">
      {reviews && manage ? (
        <Alert>
          <CheckCircle2Icon aria-hidden />
          <AlertTitle>
            {reviews} finished task{reviews === 1 ? "" : "s"} waiting for your approval
          </AlertTitle>
          <AlertDescription>
            <Button variant="link" className="h-auto p-0" onClick={() => nav({ status: "review" })}>
              Show them
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <Toolbar>
        <NavTabs
          label="View"
          active={view}
          tabs={[
            { id: "list", label: "List", href: `${basePath}${query({ view: viewParam("list"), status: initial.status, assignee: initial.assignee, project: initial.project })}` },
            { id: "board", label: "Board", href: `${basePath}${query({ view: viewParam("board"), status: initial.status, assignee: initial.assignee, project: initial.project })}` },
          ]}
        />
        <FilterSelect
          label="Status"
          value={status}
          onChange={(v) => nav({ status: v })}
          options={[{ value: "not_done", label: "Not done" }, ...BOARD_COLUMNS.map((c) => ({ value: c.status, label: c.title })), { value: "overdue", label: "Overdue" }, { value: "all", label: "All tasks" }]}
        />
        {manage ? (
          <FilterSelect
            label="Assigned to"
            value={assignee}
            onChange={(v) => nav({ assignee: v === "all" ? undefined : v })}
            options={[{ value: "all", label: "Anyone" }, { value: "me", label: "Me" }, { value: "none", label: "Unassigned" }, ...people.map(([id, name]) => ({ value: id, label: name }))]}
          />
        ) : null}
        {!project && projects.length ? (
          <FilterSelect label="Project" value={projectFilter} onChange={(v) => nav({ project: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any project" }, { value: "none", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]} />
        ) : null}
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setAdding(true)} disabled={!activeLocations(b, project?.locationId ?? location).length || project?.status === "done"}>
            <ListPlusIcon aria-hidden />
            Add task
          </Button>
        ) : null}
      </Toolbar>

      {view === "board" ? (
        <Board business={b} tasks={rows} today={today} onOpen={setOpen} />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          getRowId={(t) => t.id}
          sortMode="client"
          caption={project ? `Tasks in ${project.name}` : "Tasks"}
          empty={
            <EmptyState
              icon={ListTodoIcon}
              title={tasks.length ? "Nothing matches" : manage ? "No tasks yet" : "Nothing assigned to you"}
              description={tasks.length ? "Try another filter." : manage ? "Add jobs and to-dos and assign them to your team." : "Tasks your manager gives you show here."}
              action={!tasks.length && manage ? <Button onClick={() => setAdding(true)}>Add task</Button> : undefined}
            />
          }
        />
      )}
      {current ? <TaskDialog business={b} task={current} today={today} onClose={() => setOpen(null)} /> : null}
      {adding ? <AddTaskDialog business={b} members={members} projects={projects.filter((p) => p.status !== "done")} location={project?.locationId ?? location} project={project} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function query(o: Record<string, string | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  return p.size ? `?${p}` : "";
}

function Due({ task: t, today }: { task: BusinessTask; today: string }) {
  if (!t.dueOn) return <>—</>;
  const late = t.dueOn < today && t.status !== "done";
  return <span className={late ? "font-medium text-destructive" : undefined}>{late ? `Overdue, ${fmtDate(t.dueOn, "dayMonth")}` : t.dueOn === today ? "Today" : fmtDate(t.dueOn, "dayMonth")}</span>;
}

function Board({ business: b, tasks, today, onOpen }: { business: Business; tasks: BusinessTask[]; today: string; onOpen: (id: string) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <ol aria-label="Task board" className="grid snap-x snap-mandatory auto-cols-[minmax(16rem,85vw)] grid-flow-col gap-4 md:auto-cols-auto md:grid-flow-row md:grid-cols-2 xl:grid-cols-4">
        {BOARD_COLUMNS.map((c) => {
          const list = tasks.filter((t) => t.status === c.status);
          return (
            <li key={c.status} className="flex snap-start flex-col rounded-card border bg-muted/40" aria-labelledby={`col-${c.status}`}>
              <header className="flex items-baseline justify-between gap-2 border-b px-3 py-2">
                <h2 id={`col-${c.status}`} className="font-heading text-sm font-semibold">
                  {c.title}
                </h2>
                <span className="text-xs text-muted-foreground">
                  {list.length} · {c.hint}
                </span>
              </header>
              <ul className="flex min-h-24 flex-col gap-2 p-2">
                {list.length ? (
                  list.map((t) => (
                    <li key={t.id}>
                      <Button variant="ghost" onClick={() => onOpen(t.id)} className="block h-auto w-full space-y-1.5 rounded-control border bg-card p-3 text-left font-normal whitespace-normal shadow-card hover:border-primary/40 hover:bg-card">
                        <span className="block font-medium">{t.title}</span>
                        {t.projectName ? <span className="block truncate text-xs text-primary">{t.projectName}</span> : null}
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span>{t.assignee?.name ?? "Unassigned"}</span>
                          <span aria-hidden>·</span>
                          <Due task={t} today={today} />
                          {b.locations.length > 1 ? <span>· {locationName(b, t.locationId)}</span> : null}
                        </span>
                        {t.checklist.length ? (
                          <span className="block">
                            <span className="sr-only">{`Checklist ${t.checklist.filter((x) => x.done).length} of ${t.checklist.length} done`}</span>
                            <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-muted">
                              <span className="block h-full bg-primary" style={{ width: `${(t.checklist.filter((x) => x.done).length / t.checklist.length) * 100}%` }} />
                            </span>
                          </span>
                        ) : null}
                        <span className="flex flex-wrap gap-1">
                          {t.priority === "high" ? <Badge variant="secondary">High</Badge> : null}
                          {t.requiresApproval && t.status !== "done" ? <Badge variant="outline">Needs approval</Badge> : null}
                          {t.review?.outcome === "returned" && t.status !== "done" ? <Badge variant="destructive">Sent back</Badge> : null}
                          {t.recurringId ? <Badge variant="outline">Recurring</Badge> : null}
                        </span>
                      </Button>
                    </li>
                  ))
                ) : (
                  <li className="px-1 py-4 text-center text-sm text-muted-foreground">Nothing here.</li>
                )}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TaskDialog({ business: b, task: t, today, onClose }: { business: Business; task: BusinessTask; today: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [busy, setBusy] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const manage = can(b, "tasks.manage");
  const mine = t.assignee?.id === b.viewer.memberId;
  const locked = paused(b, t.locationId);
  const open = t.checklist.filter((c) => !c.done).length;
  const move = async (next: BusinessTask["status"], success: string) => {
    setBusy(next);
    await run(() => setTaskStatusAction(b.id, t.id, next, t.version), { success });
    setBusy(null);
  };
  const finishLabel = t.requiresApproval && (!manage || mine) ? "Send for approval" : "Mark done";
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t.title}
      description={[t.projectName, locationName(b, t.locationId), t.assignee ? `Assigned to ${t.assignee.name}` : "Unassigned"].filter(Boolean).join(" · ")}
      footer={
        locked ? (
          <Badge variant="outline">Location paused: read-only</Badge>
        ) : returning ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setReturning(false)}>
              Cancel
            </Button>
            <SubmitButton pending={pending} onClick={async () => (await run(() => reviewTaskAction(b.id, t.id, "returned", note, t.version), { success: "Sent back" })) && (setReturning(false), setNote(""))}>
              <UndoIcon aria-hidden />
              Send back
            </SubmitButton>
          </div>
        ) : (
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {t.status === "review" && manage && !mine ? (
              <>
                <Button variant="outline" disabled={pending} onClick={() => setReturning(true)}>
                  Send back
                </Button>
                <SubmitButton pending={pending && busy === "approve"} disabled={pending} onClick={async () => (setBusy("approve"), await run(() => reviewTaskAction(b.id, t.id, "approved", "", t.version), { success: "Approved" }), setBusy(null))}>
                  <CheckCircle2Icon aria-hidden />
                  Approve
                </SubmitButton>
              </>
            ) : null}
            {t.status === "review" && (!manage || mine) ? <Badge variant="secondary">Waiting for a manager to approve</Badge> : null}
            {t.status === "done" && manage ? (
              <SubmitButton variant="outline" pending={pending && busy === "open"} disabled={pending} onClick={() => move("open", "Task reopened")}>
                Reopen
              </SubmitButton>
            ) : null}
            {t.status === "open" ? (
              <SubmitButton variant="outline" pending={pending && busy === "in_progress"} disabled={pending} onClick={() => move("in_progress", "Task started")}>
                Start
              </SubmitButton>
            ) : null}
            {t.status === "open" || t.status === "in_progress" ? (
              <SubmitButton pending={pending && busy === "done"} disabled={pending || open > 0} onClick={() => move("done", t.requiresApproval && (!manage || mine) ? "Sent for approval" : "Task done")}>
                {finishLabel}
              </SubmitButton>
            ) : null}
          </div>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <StatusBadge {...taskBadge[t.status]} />
          {t.dueOn ? (
            <Badge variant="outline">
              Due <Due task={t} today={today} />
            </Badge>
          ) : null}
          <Badge variant="outline">{priorityLabel[t.priority]} priority</Badge>
          {t.requiresApproval ? <Badge variant="outline">Needs approval when finished</Badge> : null}
        </div>
        {t.description ? <p className="whitespace-pre-wrap">{t.description}</p> : null}
        {t.review ? (
          <Alert variant={t.review.outcome === "returned" && t.status !== "done" ? "destructive" : "default"}>
            {t.review.outcome === "approved" ? <CheckCircle2Icon aria-hidden /> : <UndoIcon aria-hidden />}
            <AlertTitle>
              {t.review.outcome === "approved" ? "Approved" : "Sent back"} by {t.review.by}, {fmtDate(t.review.on, "dayMonth")}
            </AlertTitle>
            {t.review.note ? <AlertDescription>{t.review.note}</AlertDescription> : null}
          </Alert>
        ) : null}
        {t.checklist.length ? (
          <fieldset className="space-y-2">
            <legend className="font-medium">
              Checklist · {t.checklist.length - open} of {t.checklist.length} done
            </legend>
            {t.checklist.map((c) => (
              <div key={c.id} className="flex min-h-11 items-center gap-3">
                <Checkbox
                  id={c.id}
                  checked={c.done}
                  disabled={pending || locked || t.status === "done" || t.status === "review" || (!manage && !mine)}
                  onCheckedChange={(v) => run(() => setChecklistItemAction(b.id, t.id, c.id, Boolean(v)))}
                />
                <Label htmlFor={c.id} className={cn("font-normal", c.done && "text-muted-foreground line-through")}>
                  {c.label}
                  {c.done && c.doneBy ? <span className="ml-2 text-xs no-underline">({c.doneBy})</span> : null}
                </Label>
              </div>
            ))}
            {open && (t.status === "open" || t.status === "in_progress") ? <p className="text-sm text-muted-foreground">Tick every item to finish the task.</p> : null}
          </fieldset>
        ) : null}
        {returning ? <TextArea id="tk-note" label="What needs redoing" value={note} onChange={setNote} rows={3} maxLength={500} error={errors.note} /> : null}
      </div>
    </ResponsiveDialog>
  );
}

function AddTaskDialog({ business: b, members, projects, location, project, onClose }: { business: Business; members: BusinessMember[]; projects: BusinessProject[]; location: string | null; project?: BusinessProject; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const first = project?.locationId ?? activeLocations(b, location)[0]?.id ?? "";
  const [f, setF] = useState({ title: "", description: "", locationId: first, assigneeId: "", dueOn: "", priority: "normal", projectId: project?.id ?? "", requiresApproval: false, checklist: "" });
  const people = staffAt(members, f.locationId);
  const projectOptions = projects.filter((p) => p.locationId === f.locationId);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={project ? `Add a task to ${project.name}` : "Add a task"}
      description="The person you assign sees it on their dashboard."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const r = await run(() => createTaskAction(b.id, { ...f, checklist: f.checklist.split("\n").map((x) => x.trim()).filter(Boolean) }, key), { success: "Task added" });
            if (r) onClose();
          }}
        >
          Add task
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="tk-title" label="Task" value={f.title} onChange={(v) => setF({ ...f, title: v })} error={errors.title} maxLength={120} />
        <TextArea id="tk-desc" label="Details (optional)" value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={2} maxLength={1000} error={errors.description} />
        {!project && activeLocations(b, location).length > 1 ? <SelectInput id="tk-loc" label="Location" value={f.locationId} onChange={(v) => setF({ ...f, locationId: v, assigneeId: "", projectId: "" })} options={activeLocations(b, location).map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
        {!project && projectOptions.length ? <SelectInput id="tk-project" label="Project (optional)" value={f.projectId || "none"} onChange={(v) => setF({ ...f, projectId: v === "none" ? "" : v })} options={[{ value: "none", label: "No project" }, ...projectOptions.map((p) => ({ value: p.id, label: p.name }))]} error={errors.projectId} /> : null}
        <SelectInput id="tk-assignee" label="Assign to" value={f.assigneeId || "none"} onChange={(v) => setF({ ...f, assigneeId: v === "none" ? "" : v })} options={[{ value: "none", label: "No one yet" }, ...people.map((m) => ({ value: m.id, label: `${m.name}, ${m.jobTitle}` }))]} error={errors.assigneeId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput id="tk-due" label="Due (optional)" value={f.dueOn} onChange={(v) => setF({ ...f, dueOn: v })} error={errors.dueOn} />
          <SelectInput id="tk-priority" label="Priority" value={f.priority} onChange={(v) => setF({ ...f, priority: v })} options={(["low", "normal", "high"] as const).map((p) => ({ value: p, label: priorityLabel[p] }))} error={errors.priority} />
        </div>
        <TextArea id="tk-checklist" label="Checklist (optional, one item per line)" value={f.checklist} onChange={(v) => setF({ ...f, checklist: v })} rows={3} error={errors.checklist} />
        <div className="flex items-center justify-between gap-4 rounded-control border p-3">
          <Label htmlFor="tk-approval" className="font-normal">
            <span className="block font-medium">Needs approval</span>
            <span className="block text-sm text-muted-foreground">When it&rsquo;s finished, a manager checks the work before it counts as done.</span>
          </Label>
          <Switch id="tk-approval" checked={f.requiresApproval} onCheckedChange={(v) => setF({ ...f, requiresApproval: Boolean(v) })} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Projects -------------------------------------------------------------------------------------------------------

export function ProjectsScreen({ business: b, projects, members, clients, location, base }: { business: Business; projects: BusinessProject[]; members: BusinessMember[]; clients: BusinessClient[]; location: string | null; base: string }) {
  const manage = can(b, "tasks.manage");
  const [adding, setAdding] = useState(false);
  const [show, setShow] = useState("active");
  const rows = projects.filter((p) => show === "all" || (show === "active" ? p.status !== "done" : p.status === "done"));
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Show" value={show} onChange={setShow} options={[{ value: "active", label: "Active and on hold" }, { value: "done", label: "Finished" }, { value: "all", label: "All projects" }]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setAdding(true)} disabled={!activeLocations(b, location).length}>
            <PlusIcon aria-hidden />
            New project
          </Button>
        ) : null}
      </Toolbar>
      {rows.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => {
            const pct = p.counts.total ? Math.round((p.counts.done / p.counts.total) * 100) : 0;
            return (
              <li key={p.id} className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-heading font-semibold">
                    <Link href={`${base}/tasks/projects/${p.id}`} className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                      {p.name}
                    </Link>
                  </h2>
                  <StatusBadge size="sm" {...projectBadge[p.status]} />
                </div>
                {p.description ? <p className="line-clamp-2 text-sm text-muted-foreground">{p.description}</p> : null}
                <div>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      {p.counts.done} of {p.counts.total} tasks done
                    </span>
                    <span className="tabular-nums">{pct}%</span>
                  </div>
                  <Progress value={pct} aria-label={`${p.name}: ${pct}% done`} />
                </div>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span>{locationName(b, p.locationId)}</span>
                  {p.clientName ? <span>{p.clientName}</span> : null}
                  {p.lead ? <span>Lead: {p.lead.name}</span> : null}
                  {p.dueOn ? <span>Due {fmtDate(p.dueOn, "dayMonth")}</span> : null}
                </p>
                <div className="flex flex-wrap gap-2">
                  {p.counts.review ? <Badge variant="secondary">{p.counts.review} waiting for approval</Badge> : null}
                  {p.counts.overdue ? <Badge variant="destructive">{p.counts.overdue} overdue</Badge> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={FolderKanbanIcon}
          title={projects.length ? "Nothing here" : "No projects yet"}
          description={projects.length ? "Try another filter." : manage ? "Group the tasks for one job or client into a project with its own board." : "Projects you have tasks in show here."}
          action={!projects.length && manage ? <Button onClick={() => setAdding(true)}>New project</Button> : undefined}
        />
      )}
      {adding ? <ProjectDialog business={b} members={members} clients={clients} location={location} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function ProjectDialog({ business: b, members, clients, location, onClose }: { business: Business; members: BusinessMember[]; clients: BusinessClient[]; location: string | null; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const locs = activeLocations(b, location);
  const [f, setF] = useState({ name: "", description: "", locationId: locs[0]?.id ?? "", clientId: "", leadId: "", dueOn: "" });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New project"
      description="A project groups tasks for one job, with its own board."
      footer={
        <SubmitButton pending={pending} onClick={async () => (await run(() => createProjectAction(b.id, f, key), { success: "Project created" })) && onClose()}>
          Create project
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="pj-name" label="Name" value={f.name} onChange={(v) => setF({ ...f, name: v })} error={errors.name} maxLength={80} />
        <TextArea id="pj-desc" label="Description (optional)" value={f.description} onChange={(v) => setF({ ...f, description: v })} rows={2} maxLength={500} error={errors.description} />
        {locs.length > 1 ? <SelectInput id="pj-loc" label="Location" value={f.locationId} onChange={(v) => setF({ ...f, locationId: v, leadId: "" })} options={locs.map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
        <SelectInput id="pj-client" label="Client (optional)" value={f.clientId || "none"} onChange={(v) => setF({ ...f, clientId: v === "none" ? "" : v })} options={[{ value: "none", label: "No client" }, ...clients.filter((c) => c.locationId === f.locationId).map((c) => ({ value: c.id, label: c.name }))]} error={errors.clientId} />
        <SelectInput id="pj-lead" label="Lead (optional)" value={f.leadId || "none"} onChange={(v) => setF({ ...f, leadId: v === "none" ? "" : v })} options={[{ value: "none", label: "No lead" }, ...staffAt(members, f.locationId).map((m) => ({ value: m.id, label: m.name }))]} error={errors.leadId} />
        <DateInput id="pj-due" label="Due (optional)" value={f.dueOn} onChange={(v) => setF({ ...f, dueOn: v })} error={errors.dueOn} />
      </div>
    </ResponsiveDialog>
  );
}

/** A project's header: progress and its status control. */
export function ProjectHeader({ business: b, project: p }: { business: Business; project: BusinessProject }) {
  const { run, pending } = useAdminWrite();
  const pct = p.counts.total ? Math.round((p.counts.done / p.counts.total) * 100) : 0;
  return (
    <section aria-label="Project summary" className="mb-6 grid gap-4 rounded-card border bg-card p-4 md:grid-cols-[1fr_auto] md:items-center">
      <div className="space-y-2">
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <StatusBadge size="sm" {...projectBadge[p.status]} />
          <span>{locationName(b, p.locationId)}</span>
          {p.clientName ? <span>{p.clientName}</span> : null}
          {p.lead ? <span>Lead: {p.lead.name}</span> : null}
          {p.dueOn ? <span>Due {fmtDate(p.dueOn, "dayMonth")}</span> : null}
        </p>
        {p.description ? <p>{p.description}</p> : null}
        <Progress value={pct} aria-label={`${pct}% of tasks done`} className="max-w-md" />
        <p className="text-sm text-muted-foreground">
          {p.counts.done} of {p.counts.total} tasks done{p.counts.review ? `, ${p.counts.review} waiting for approval` : ""}
          {p.counts.overdue ? `, ${p.counts.overdue} overdue` : ""}.
        </p>
      </div>
      {can(b, "tasks.manage") && !paused(b, p.locationId) ? (
        <FilterSelect
          label="Project status"
          value={p.status}
          onChange={(v) => !pending && run(() => setProjectStatusAction(b.id, p.id, v, p.version), { success: "Project updated" })}
          options={[
            { value: "active", label: "Active" },
            { value: "on_hold", label: "On hold" },
            { value: "done", label: "Finished" },
          ]}
        />
      ) : null}
    </section>
  );
}

// ---- Recurring checklists ---------------------------------------------------------------------------------------------

export function RecurringScreen({ business: b, list, members, location }: { business: Business; list: RecurringChecklist[]; members: BusinessMember[]; location: string | null }) {
  const { run, pending } = useAdminWrite();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const columns: DataColumn<RecurringChecklist>[] = [
    {
      id: "title",
      header: "Checklist",
      cell: (r) => (
        <span>
          <span className="block font-medium">{r.title}</span>
          <span className="block text-xs text-muted-foreground">
            {r.items.length} item{r.items.length === 1 ? "" : "s"}
            {r.requiresApproval ? " · needs approval" : ""}
          </span>
        </span>
      ),
    },
    { id: "repeat", header: "Repeats", cell: (r) => repeatLabel(r.repeat) },
    { id: "assignee", header: "Assigned to", cell: (r) => r.assignee?.name ?? "Unassigned" },
    { id: "location", header: "Location", cell: (r) => locationName(b, r.locationId), hideOnMobile: true },
    { id: "next", header: "Next", cell: (r) => (r.active ? fmtDate(r.nextDueOn, "weekday") : "Paused"), hideOnMobile: true },
    { id: "last", header: "Latest", cell: (r) => (r.lastRun ? <StatusBadge size="sm" {...taskBadge[r.lastRun.status]} /> : "—"), hideOnMobile: true },
    {
      id: "active",
      header: "On",
      align: "end",
      cell: (r) => (
        <Switch
          checked={r.active}
          disabled={pending || paused(b, r.locationId)}
          aria-label={`${r.active ? "Pause" : "Resume"} ${r.title}`}
          onCheckedChange={async (v) => {
            setBusy(r.id);
            await run(() => setRecurringActiveAction(b.id, r.id, Boolean(v), r.version), { success: v ? "Checklist resumed" : "Checklist paused" });
            setBusy(null);
          }}
          data-busy={busy === r.id || undefined}
        />
      ),
    },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <p className="text-sm text-muted-foreground">Each due date creates a task with the checklist, assigned and ready on the board.</p>
        <Button className="sm:ml-auto" onClick={() => setAdding(true)} disabled={!activeLocations(b, location).length}>
          <ListChecksIcon aria-hidden />
          New checklist
        </Button>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={list}
        getRowId={(r) => r.id}
        caption="Recurring checklists"
        empty={<EmptyState icon={RepeatIcon} title="No recurring checklists" description="Set up opening checks, weekly audits or monthly reviews once; they arrive as tasks on time." action={<Button onClick={() => setAdding(true)}>New checklist</Button>} />}
      />
      {adding ? <RecurringDialog business={b} members={members} location={location} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function RecurringDialog({ business: b, members, location, onClose }: { business: Business; members: BusinessMember[]; location: string | null; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const locs = activeLocations(b, location);
  const [f, setF] = useState({ title: "", locationId: locs[0]?.id ?? "", assigneeId: "", items: "", every: "week" as "day" | "week" | "month", weekdays: [1] as number[], dayOfMonth: "1", requiresApproval: false });
  const toggleDay = (d: number) => setF({ ...f, weekdays: f.weekdays.includes(d) ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d] });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New recurring checklist"
      description="It creates a task on every due date. The first one is created straight away if it's due today."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () =>
            (await run(
              () =>
                createRecurringAction(
                  b.id,
                  {
                    title: f.title,
                    locationId: f.locationId,
                    assigneeId: f.assigneeId,
                    items: f.items.split("\n").map((x) => x.trim()).filter(Boolean),
                    repeat: { every: f.every, weekdays: f.every === "week" ? f.weekdays : undefined, dayOfMonth: f.every === "month" ? Number(f.dayOfMonth) : undefined },
                    requiresApproval: f.requiresApproval,
                  },
                  key,
                ),
              { success: "Checklist created" },
            )) && onClose()
          }
        >
          Create checklist
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="rc-title" label="Name" value={f.title} onChange={(v) => setF({ ...f, title: v })} error={errors.title} maxLength={80} />
        {locs.length > 1 ? <SelectInput id="rc-loc" label="Location" value={f.locationId} onChange={(v) => setF({ ...f, locationId: v, assigneeId: "" })} options={locs.map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
        <SelectInput id="rc-assignee" label="Assign to" value={f.assigneeId || "none"} onChange={(v) => setF({ ...f, assigneeId: v === "none" ? "" : v })} options={[{ value: "none", label: "No one yet" }, ...staffAt(members, f.locationId).map((m) => ({ value: m.id, label: m.name }))]} error={errors.assigneeId} />
        <TextArea id="rc-items" label="Items, one per line" value={f.items} onChange={(v) => setF({ ...f, items: v })} rows={4} error={errors.items} />
        <SelectInput id="rc-every" label="Repeats" value={f.every} onChange={(v) => setF({ ...f, every: v as typeof f.every })} options={[{ value: "day", label: "Every day" }, { value: "week", label: "On chosen weekdays" }, { value: "month", label: "Once a month" }]} error={errors.repeat} />
        {f.every === "week" ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Days</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3", f.weekdays.includes(d) && "border-primary bg-secondary")}>
                  <Checkbox checked={f.weekdays.includes(d)} onCheckedChange={() => toggleDay(d)} />
                  {WEEKDAYS[d]!.slice(0, 3)}
                </label>
              ))}
            </div>
            {errors.weekdays ? <p className="mt-1 text-sm text-destructive">{errors.weekdays}</p> : null}
          </fieldset>
        ) : null}
        {f.every === "month" ? <SelectInput id="rc-dom" label="Day of the month" value={f.dayOfMonth} onChange={(v) => setF({ ...f, dayOfMonth: v })} options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} error={errors.dayOfMonth} /> : null}
        <div className="flex items-center justify-between gap-4 rounded-control border p-3">
          <Label htmlFor="rc-approval" className="font-normal">
            <span className="block font-medium">Needs approval</span>
            <span className="block text-sm text-muted-foreground">A manager checks each finished run.</span>
          </Label>
          <Switch id="rc-approval" checked={f.requiresApproval} onCheckedChange={(v) => setF({ ...f, requiresApproval: Boolean(v) })} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}
