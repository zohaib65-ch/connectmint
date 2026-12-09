"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { EllipsisVerticalIcon, FolderKanbanIcon, PlusIcon, SearchIcon, WifiOffIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger, tabsCountClassName } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Committee, Member, PersonRef, Project, ProjectStatus } from "@/lib/api/domains/committees/types";
import { cn } from "@/lib/utils";
import { transitionProjectAction, updateProjectAction } from "../actions";
import { priorityLabels, projectStatusLabels } from "../copy";
import { ProjectDialog } from "./ProjectDialog";
import { MetaLine } from "@/components/shared/display/MetaLine";


export function Owners({ owners }: { owners: PersonRef[] }) {
  return (
    <AvatarGroup aria-label={owners.map((o) => o.name).join(", ")}>
      {owners.slice(0, 3).map((o) => (
        <Avatar key={o.id} className="size-7">
          <AvatarFallback title={o.name} className="bg-muted">
            <PersonPlaceholder />
          </AvatarFallback>
        </Avatar>
      ))}
      {owners.length > 3 ? <AvatarGroupCount className="size-7 text-xs">+{owners.length - 3}</AvatarGroupCount> : null}
    </AvatarGroup>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const key = status === "not_started" ? "draft" : status === "blocked" ? "pending" : status;
  return <StatusBadge status={key} label={projectStatusLabels[status]} size="sm" />;
}

export function PriorityBadge({ priority }: { priority: Project["priority"] }) {
  return (
    <Badge variant={priority === "high" ? "destructive" : priority === "medium" ? "secondary" : "outline"}>
      {priorityLabels[priority]}
    </Badge>
  );
}

function Deadline({ p, today, timeZone }: { p: Project; today: string; timeZone: string }) {
  if (!p.deadline) return <span className="text-muted-foreground">No deadline</span>;
  const overdue = p.deadline < today && p.status !== "completed" && p.status !== "archived";
  return (
    <span className={cn(overdue && "font-medium text-destructive")}>
      <MetaLine>
        <DateText value={p.deadline} format="date" timeZone={timeZone} />
        {overdue ? "Overdue" : null}
      </MetaLine>
    </span>
  );
}

type Confirm = { project: Project; action: "complete" | "archive" } | null;

/** COM-06 Projects: board (three columns, Tabs on phones) and list views. Moves use the menu, never drag and drop. */
export function Projects({
  campId,
  committee,
  href,
  meId,
  today,
  timeZone,
  projects,
  members,
  allProjects,
  filtered,
}: {
  campId: string;
  /** Workspace href, `/c/{slug}/committees/{id}`. */
  href: string;
  committee: Committee;
  meId: string;
  today: string;
  timeZone: string;
  projects: Project[];
  members: Member[];
  allProjects: Project[];
  filtered: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const view = params.get("view") === "list" ? "list" : "board";
  const [q, setQ] = useState(params.get("q") ?? "");
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const canCreate = committee.viewer.isMember || committee.viewer.canManage;
  const active = committee.status === "active";

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q.trim() === current) return;
    const t = setTimeout(() => router.replace(hrefWith(pathname, params, { q: q.trim() || null })), 350);
    return () => clearTimeout(t);
  }, [q, params, pathname, router]);

  if (!online)
    return (
      <EmptyState
        icon={WifiOffIcon}
        title="Projects need a connection"
        description="You're offline. Connect to see the board."
        action={<Button onClick={() => router.refresh()}>Try again</Button>}
      />
    );

  const problemText = (code: string, detail?: string) =>
    code === "version_mismatch"
      ? "This project changed. The board shows the latest version."
      : (detail ?? "We couldn't do that. Try again.");

  const move = async (p: Project, status: "not_started" | "in_progress") => {
    const r = await updateProjectAction(campId, committee.id, p.id, { status }, p.version);
    if (r.ok) toast.add({ title: `Project moved to ${projectStatusLabels[status]}`, type: "success" });
    else toast.add({ title: "Couldn't move the project", description: problemText(r.problem.code, r.problem.detail), type: "error" });
    router.refresh();
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    const r = await transitionProjectAction(campId, committee.id, confirm.project.id, confirm.action, confirm.project.version);
    setBusy(false);
    if (r.ok) {
      toast.add({ title: confirm.action === "complete" ? "Project completed" : "Project archived", type: "success" });
      setConfirm(null);
    } else {
      toast.add({
        title: confirm.action === "complete" ? "Couldn't complete the project" : "Couldn't archive the project",
        description: problemText(r.problem.code, r.problem.detail),
        type: "error",
      });
      setConfirm(null);
    }
    router.refresh();
  };

  const restore = async (p: Project) => {
    const r = await transitionProjectAction(campId, committee.id, p.id, "restore", p.version);
    if (r.ok) toast.add({ title: "Project restored", type: "success" });
    else toast.add({ title: "Couldn't restore the project", description: problemText(r.problem.code, r.problem.detail), type: "error" });
    router.refresh();
  };

  const menu = (p: Project) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${p.title}`} />}>
        <EllipsisVerticalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem render={<Link href={`${href}/projects/${p.id}`} />}>Open project</DropdownMenuItem>
        {p.canEdit && p.status !== "archived" && p.status !== "completed" ? (
          <>
            <DropdownMenuSeparator />
            {p.status === "in_progress" || p.stage === "in_progress" ? (
              <DropdownMenuItem onClick={() => move(p, "not_started")}>Move to Not started</DropdownMenuItem>
            ) : null}
            {p.status === "not_started" || p.stage === "not_started" ? (
              <DropdownMenuItem onClick={() => move(p, "in_progress")}>Move to In progress</DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={() => setConfirm({ project: p, action: "complete" })}>Mark complete</DropdownMenuItem>
          </>
        ) : null}
        {p.canEdit && (p.status === "completed" || p.status === "not_started") ? (
          <DropdownMenuItem onClick={() => setConfirm({ project: p, action: "archive" })}>Archive project</DropdownMenuItem>
        ) : null}
        {p.canEdit && p.status === "archived" ? <DropdownMenuItem onClick={() => restore(p)}>Restore project</DropdownMenuItem> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const card = (p: Project) => (
    <Card key={p.id} size="sm">
      <CardContent className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <Link href={`${href}/projects/${p.id}`} className="font-medium hover:underline">
            {p.title}
          </Link>
          {menu(p)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PriorityBadge priority={p.priority} />
          {p.status === "blocked" ? <ProjectStatusBadge status="blocked" /> : null}
          {p.status === "archived" ? <ProjectStatusBadge status="archived" /> : null}
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <Owners owners={p.owners} />
          <Deadline p={p} today={today} timeZone={timeZone} />
        </div>
        <p className="text-[13px] text-muted-foreground tabular">
          {p.taskCounts.done} of {p.taskCounts.total} tasks done
        </p>
      </CardContent>
    </Card>
  );

  const columns: { key: string; label: string; match: (p: Project) => boolean; empty: string }[] = [
    {
      key: "not_started",
      label: "Not started",
      match: (p) => p.status === "not_started" || p.stage === "not_started",
      empty: "No projects waiting to start.",
    },
    {
      key: "in_progress",
      label: "In progress",
      match: (p) => p.status === "in_progress" || p.stage === "in_progress",
      empty: "No projects in progress.",
    },
    { key: "completed", label: "Completed", match: (p) => p.status === "completed", empty: "No completed projects." },
  ];
  const archived = projects.filter((p) => p.status === "archived");

  const empty = filtered ? (
    <EmptyState
      icon={SearchIcon}
      title="No projects match these filters"
      description="Try other filters."
      action={
        <Button variant="outline" onClick={() => router.push(view === "list" ? `${pathname}?view=list` : pathname)}>
          Clear filters
        </Button>
      }
    />
  ) : (
    <EmptyState
      icon={FolderKanbanIcon}
      title="Projects show here"
      description="This committee hasn't started any yet."
      action={canCreate && active ? <Button onClick={() => setCreating(true)}>New project</Button> : undefined}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Projects</h2>
        {canCreate ? (
          <span className="inline-flex flex-col items-end gap-1">
            <Button onClick={() => setCreating(true)} disabled={!active}>
              <PlusIcon aria-hidden />
              New project
            </Button>
            {!active ? (
              <span className="text-[13px] text-muted-foreground">This committee is paused. Reactivate it to start projects.</span>
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <InputGroup className="h-11 md:max-w-sm">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput aria-label="Search projects" placeholder="Search projects" value={q} onChange={(e) => setQ(e.target.value)} />
        </InputGroup>
        <div className="flex items-center gap-2">
          <ToggleGroup
            value={[view]}
            onValueChange={(v: string[]) => v[0] && router.push(hrefWith(pathname, params, { view: v[0] === "list" ? "list" : null }))}
            aria-label="View"
          >
            <ToggleGroupItem value="board" className="min-h-11">
              Board
            </ToggleGroupItem>
            <ToggleGroupItem value="list" className="min-h-11">
              List
            </ToggleGroupItem>
          </ToggleGroup>
          <FilterSheet keys={["priority", "ownerId", "deadline", "archived"]} title="Filter">
            {(draft, set) => (
              <>
                <FilterSelect
                  id="f-priority"
                  label="Priority"
                  value={draft.priority ?? ""}
                  onChange={(v) => set("priority", v)}
                  options={[
                    { value: "high", label: "High" },
                    { value: "medium", label: "Medium" },
                    { value: "low", label: "Low" },
                  ]}
                />
                <FilterSelect
                  id="f-owner"
                  label="Owner"
                  value={draft.ownerId ?? ""}
                  onChange={(v) => set("ownerId", v)}
                  options={members.map((m) => ({ value: m.person.id, label: m.person.name }))}
                />
                <FilterSelect
                  id="f-deadline"
                  label="Deadline"
                  value={draft.deadline ?? ""}
                  onChange={(v) => set("deadline", v)}
                  options={[
                    { value: "overdue", label: "Overdue" },
                    { value: "week", label: "Due this week" },
                    { value: "none", label: "No deadline" },
                  ]}
                />
                <div className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id="f-archived"
                    checked={draft.archived === "true"}
                    onCheckedChange={(on) => set("archived", on ? "true" : "")}
                    aria-labelledby="f-archived-l"
                  />
                  <Label id="f-archived-l" htmlFor="f-archived">
                    Show archived
                  </Label>
                </div>
              </>
            )}
          </FilterSheet>
        </div>
      </div>

      {!projects.length ? (
        empty
      ) : view === "list" ? (
        <DataTable
          caption="Projects"
          columns={[
            {
              id: "title",
              header: "Title",
              cell: (p) => (
                <Link href={`${href}/projects/${p.id}`} className="font-medium hover:underline">
                  {p.title}
                </Link>
              ),
            },
            { id: "status", header: "Status", cell: (p) => <ProjectStatusBadge status={p.status} /> },
            { id: "priority", header: "Priority", cell: (p) => <PriorityBadge priority={p.priority} /> },
            { id: "owners", header: "Owners", cell: (p) => <Owners owners={p.owners} /> },
            { id: "deadline", header: "Deadline", cell: (p) => <Deadline p={p} today={today} timeZone={timeZone} /> },
            {
              id: "tasks",
              header: "Tasks",
              align: "end",
              cell: (p) => <span className="tabular">{`${p.taskCounts.done} of ${p.taskCounts.total}`}</span>,
            },
            { id: "updated", header: "Updated", cell: (p) => <DateText value={p.updatedAt} format="relative" timeZone={timeZone} /> },
            { id: "menu", header: "Actions", align: "end", cell: menu },
          ]}
          rows={projects}
          getRowId={(p) => p.id}
          mobileRow={(p) => (
            <>
              <ItemContent>
                <ItemTitle>
                  <Link href={`${href}/projects/${p.id}`} className="hover:underline">
                    {p.title}
                  </Link>
                </ItemTitle>
                <ItemDescription className="flex flex-wrap items-center gap-2">
                  <ProjectStatusBadge status={p.status} />
                  <PriorityBadge priority={p.priority} />
                  <Deadline p={p} today={today} timeZone={timeZone} />
                </ItemDescription>
              </ItemContent>
              {menu(p)}
            </>
          )}
          page={1}
          pageSize={Math.max(projects.length, 1)}
          total={projects.length}
        />
      ) : (
        <>
          <div className="hidden gap-4 md:grid md:grid-cols-3">
            {columns.map((col) => {
              const items = projects.filter(col.match);
              return (
                <section key={col.key} aria-labelledby={`col-${col.key}`} className="rounded-card border bg-muted/40 p-3">
                  <h3 id={`col-${col.key}`} className="mb-3 flex items-center justify-between text-sm font-semibold">
                    {col.label}
                    <span className="tabular text-muted-foreground">{items.length}</span>
                  </h3>
                  <ScrollArea className="max-h-[70vh]">
                    <div className="space-y-3 pr-1">
                      {items.length ? items.map(card) : <p className="text-sm text-muted-foreground">{col.empty}</p>}
                    </div>
                  </ScrollArea>
                </section>
              );
            })}
          </div>
          <Tabs defaultValue="not_started" className="md:hidden">
            <TabsList>
              {columns.map((col) => (
                <TabsTrigger key={col.key} value={col.key}>
                  {col.label} <span className={tabsCountClassName}>{projects.filter(col.match).length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            {columns.map((col) => {
              const items = projects.filter(col.match);
              return (
                <TabsContent key={col.key} value={col.key} className="space-y-3">
                  {items.length ? items.map(card) : <p className="text-sm text-muted-foreground">{col.empty}</p>}
                </TabsContent>
              );
            })}
          </Tabs>
          {archived.length ? (
            <section aria-labelledby="col-archived" className="space-y-3">
              <h3 id="col-archived" className="text-sm font-semibold">
                Archived <span className="tabular text-muted-foreground">({archived.length})</span>
              </h3>
              <div className="grid gap-3 md:grid-cols-3">{archived.map(card)}</div>
            </section>
          ) : null}
        </>
      )}

      <ProjectDialog
        campId={campId}
        committeeId={committee.id}
        meId={meId}
        today={today}
        members={members}
        projects={allProjects}
        open={creating}
        onOpenChange={setCreating}
        onSaved={() => router.refresh()}
      />
      <ResponsiveDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.action === "archive" ? `Archive '${confirm.project.title}'?` : `Mark '${confirm?.project.title ?? ""}' complete?`}
        description={
          confirm?.action === "archive"
            ? "It moves out of the board. You can restore it from archived projects."
            : "Everyone on the committee sees it as completed."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button onClick={runConfirm} disabled={busy}>
              {busy ? <Spinner aria-hidden /> : null}
              {confirm?.action === "archive" ? "Archive project" : "Mark complete"}
            </Button>
          </>
        }
      >
        {null}
      </ResponsiveDialog>
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const all = [{ value: "", label: "Any" }, ...options];
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select items={all} value={value} onValueChange={(v) => onChange(String(v ?? ""))}>
        <SelectTrigger id={id} className="h-11 w-full">
          <SelectValue placeholder="Any" />
        </SelectTrigger>
        <SelectContent>
          {all.map((o) => (
            <SelectItem key={o.value || "any"} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
