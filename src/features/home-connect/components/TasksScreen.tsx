"use client";

// HCL-04 Tasks: today, upcoming, awaiting check, all series and archived. Filters by person and repeat; Add task.

import { ArchiveIcon, ClipboardListIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { DataTable } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/use-online";
import type { ChecklistTemplate, HcPerson, Occurrence, TaskSeries } from "@/lib/api/domains/home-connect/types";
import type { Page } from "@/lib/api/domains/home-connect/contract";
import { archiveTaskAction } from "../actions";
import { fmtDate, recurrenceText, recurrenceTypeLabel } from "../labels";
import { HcLiveRefresh, newKey, PersonAvatar, PlainSelect, useHcAction } from "./HcClient";
import { OccurrenceList } from "./TaskBits";
import { TaskFormDialog } from "./TaskForm";

type View = "today" | "upcoming" | "awaiting_verification" | "series" | "archived";
type Ctx = { campId: string; hcBase: string; timeZone: string; householdId: string; manager: boolean; today: string };

const emptyCopy: Record<View, { title: string; description: string }> = {
  today: { title: "Nothing due today", description: "Tasks due today show here. Add a task to get started." },
  upcoming: { title: "Nothing coming up", description: "The next 14 days of tasks show here." },
  awaiting_verification: { title: "Nothing to check", description: "Tasks that need your check after they’re done show here." },
  series: { title: "No tasks yet", description: "Add a one-time or repeating task and assign it to a staff member." },
  archived: { title: "No archived tasks", description: "Tasks you archive stay here with their history." },
};

export function TasksScreen({
  ctx,
  view,
  filters,
  people,
  templates,
  occurrences,
  series,
  properties,
  startAdding = false,
}: {
  ctx: Ctx;
  view: View;
  filters: { assigneeId?: string; recurrence?: string; propertyId?: string };
  people: HcPerson[];
  templates: ChecklistTemplate[];
  occurrences: Occurrence[] | null;
  series: Page<TaskSeries> | null;
  /** M3: the household's properties (filter, column and the property field when adding). */
  properties?: { id: string; name: string }[];
  /** Open the new-task form on arrival (the household dashboard's "Add task"). */
  startAdding?: boolean;
}) {
  const multi = Boolean(properties && properties.length > 1);
  const propertyName = (id?: string) => properties?.find((p) => p.id === id)?.name ?? "";
  const online = useOnline();
  const router = useRouter();
  const path = usePathname();
  const { exec, busy } = useHcAction();
  const [adding, setAdding] = useState(startAdding && ctx.manager);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { view, assignee: filters.assigneeId, recurrence: filters.recurrence, property: filters.propertyId, ...patch };
    for (const [k, v] of Object.entries(next)) if (v && !(k === "view" && v === "today")) p.set(k, v);
    const s = p.toString();
    return s ? `${path}?${s}` : path;
  };
  const filterQs = (filters.assigneeId ? `&assignee=${filters.assigneeId}` : "") + (filters.recurrence ? `&recurrence=${filters.recurrence}` : "") + (filters.propertyId ? `&property=${filters.propertyId}` : "");
  const staffAndMembers = people.filter((p) => p.status !== "invited");
  const empty = emptyCopy[view];

  return (
    <div className="grid gap-4">
      <HcLiveRefresh householdIds={[ctx.householdId]} />
      {!online ? <OfflineBanner message="You’re offline. Showing tasks as they were when you last loaded them. Starting, completing and checking need a connection." /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Task views"
          active={view}
          scroll
          tabs={[
            { id: "today", label: "Today", href: `${path}?view=today${filterQs}` },
            { id: "upcoming", label: "Upcoming", href: `${path}?view=upcoming${filterQs}` },
            { id: "awaiting_verification", label: "To check", href: `${path}?view=awaiting_verification${filterQs}` },
            { id: "series", label: "All tasks", href: `${path}?view=series${filterQs}` },
            { id: "archived", label: "Archived", href: `${path}?view=archived${filterQs}` },
          ]}
        />
        <Button className="min-h-11" onClick={() => setAdding(true)} disabled={!online}>
          <PlusIcon aria-hidden /> Add task
        </Button>
      </div>
      <div className={multi ? "grid gap-3 sm:grid-cols-3 lg:max-w-3xl" : "grid gap-3 sm:grid-cols-2 lg:max-w-xl"}>
        {multi ? (
          <PlainSelect
            id="f-property"
            label="Property"
            value={filters.propertyId ?? "all"}
            onChange={(v) => router.push(qs({ property: v === "all" ? undefined : v, page: undefined }))}
            options={[{ value: "all", label: "All properties" }, ...properties!.map((p) => ({ value: p.id, label: p.name }))]}
          />
        ) : null}
        <PlainSelect
          id="f-assignee"
          label="Person"
          value={filters.assigneeId ?? "all"}
          onChange={(v) => router.push(qs({ assignee: v === "all" ? undefined : v, page: undefined }))}
          options={[{ value: "all", label: "Everyone" }, ...staffAndMembers.map((p) => ({ value: p.id, label: p.name }))]}
        />
        <PlainSelect
          id="f-rec"
          label="Repeat"
          value={filters.recurrence ?? "all"}
          onChange={(v) => router.push(qs({ recurrence: v === "all" ? undefined : v, page: undefined }))}
          options={[{ value: "all", label: "Any" }, ...Object.entries(recurrenceTypeLabel).map(([value, label]) => ({ value, label }))]}
        />
      </div>

      {occurrences ? (
        occurrences.length ? (
          <OccurrenceList items={occurrences} ctx={{ campId: ctx.campId, detailBase: `${ctx.hcBase}/tasks`, viewer: "household", online, today: ctx.today }} people={people} showDate={view !== "today"} />
        ) : (
          <EmptyState icon={ClipboardListIcon} title={empty.title} description={empty.description} />
        )
      ) : series ? (
        <DataTable
          rows={series.items}
          getRowId={(t) => t.id}
          page={series.page}
          pageSize={series.pageSize}
          total={series.total}
          empty={<EmptyState icon={view === "archived" ? ArchiveIcon : ClipboardListIcon} title={empty.title} description={empty.description} className="border-0" />}
          columns={[
            {
              id: "title",
              header: "Task",
              cell: (t) => (
                <Link href={`${ctx.hcBase}/tasks/${t.id}`} className="font-medium underline-offset-4 hover:underline">
                  {t.title}
                </Link>
              ),
            },
            {
              id: "assignee",
              header: "Assigned to",
              cell: (t) => (
                <span className="flex items-center gap-2">
                  <PersonAvatar person={t.assignee} className="size-6" />
                  {t.assignee.name}
                </span>
              ),
            },
            ...(multi ? [{ id: "property", header: "Property", cell: (t: TaskSeries) => propertyName(t.propertyId), hideOnMobile: true }] : []),
            { id: "repeat", header: "Repeat", cell: (t) => recurrenceText(t.recurrence) },
            { id: "next", header: view === "archived" ? "Archived" : "Next due", cell: (t) => (view === "archived" ? (t.archivedAt ? fmtDate(t.archivedAt.slice(0, 10)) : "") : t.nextDue ? fmtDate(t.nextDue, "weekday") : "No more dates"), hideOnMobile: true },
            {
              id: "actions",
              header: <span className="sr-only">Actions</span>,
              align: "end",
              cell: (t) =>
                ctx.manager ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="min-h-11"
                    disabled={!online || busy !== null}
                    onClick={() =>
                      void exec(`ar:${t.id}`, () => archiveTaskAction({ campId: ctx.campId, key: newKey(), taskId: t.id, restore: view === "archived" }), {
                        success: view === "archived" ? "Task restored" : "Task archived. Future dates are removed; history is kept.",
                      })
                    }
                  >
                    {view === "archived" ? "Restore" : "Archive"}
                  </Button>
                ) : null,
            },
          ]}
        />
      ) : null}

      {adding ? <TaskFormDialog open={adding} onOpenChange={setAdding} campId={ctx.campId} timeZone={ctx.timeZone} today={ctx.today} people={people} templates={templates} defaultAssigneeId={filters.assigneeId} properties={properties} defaultPropertyId={filters.propertyId} /> : null}
    </div>
  );
}
