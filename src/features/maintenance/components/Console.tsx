"use client";

import { mainSideGrid } from "@/components/shared/layout-classes";
import { DatePicker } from "@/components/forms/fields-advanced";
import { EllipsisIcon, SearchIcon, UsersIcon, WrenchIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOnline } from "@/hooks/use-online";
import type {
  CrewMember,
  MaintenanceCategory,
  MaintenanceLocation,
  MaintenanceRequest,
  QueueSummary,
  RequestQueue,
} from "@/lib/api/domains/maintenance/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { priorities, statusBadge, urgencyBadge, urgencyLabels } from "../labels";
import { LinkTabs, LocationChip, RequestBadges, visitText } from "./common";
import { useRequestDialogs, type DialogKind } from "./RequestDialogs";
import { MetaLine } from "@/components/shared/display/MetaLine";

export const QUEUES: { id: RequestQueue; label: string }[] = [
  { id: "unassigned", label: "Unassigned" },
  { id: "open", label: "Open" },
  { id: "overdue", label: "Overdue" },
  { id: "escalated", label: "Escalated" },
  { id: "awaiting", label: "Awaiting parts or access" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All" },
];
export const FILTER_KEYS = ["categoryId", "urgency", "priority", "assigneeId", "locationType", "areaId", "from", "to"];

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  isAdmin: boolean;
  queue: RequestQueue;
  page: number;
  items: MaintenanceRequest[];
  total: number;
  counts: Partial<Record<RequestQueue, number>>;
  summary: QueueSummary;
  crew: CrewMember[];
  categories: MaintenanceCategory[];
  locations: MaintenanceLocation[];
  filtered: boolean;
};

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
    <div className="flex flex-col gap-2">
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

function ageText(createdAt: string, now: Date | null): string {
  if (!now) return "";
  const days = Math.floor((now.getTime() - new Date(createdAt).getTime()) / 86_400_000);
  if (days < 1) return "Today";
  return days === 1 ? "1 day" : `${days} days`;
}

function rowActions(r: MaintenanceRequest): { label: string; d: DialogKind }[] {
  const has = (a: string) => r.allowedActions.includes(a as never);
  const out: { label: string; d: DialogKind }[] = [];
  if (has("assign")) out.push({ label: r.assignee ? "Reassign" : "Assign", d: { kind: "assign" } });
  if (has("triage")) out.push({ label: "Prioritise", d: { kind: "priority" } }, { label: "Schedule visit", d: { kind: "schedule" } });
  if (has("escalate")) out.push({ label: "Escalate", d: { kind: "escalate" } });
  if (has("clear_escalation")) out.push({ label: "Clear escalation", d: { kind: "clear" } });
  if (has("close")) out.push({ label: "Close request", d: { kind: "close" } });
  if (has("reopen")) out.push({ label: "Reopen", d: { kind: "reopen" } });
  return out;
}

/** MNT-04 coordinator console: counts, queues, search and filters in the URL, table, bulk assign, crew workload. */
export function Console(p: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const [now, setNow] = useState<Date | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [fresh, setFresh] = useState(0);
  const [conflict, setConflict] = useState<string | null>(null);
  const dialogs = useRequestDialogs({ campId: p.campId, timeZone: p.timeZone, crew: p.crew }, (msg) => setConflict(msg));
  useEffect(() => {
    const t = window.setTimeout(() => setNow(new Date()), 0);
    return () => window.clearTimeout(t);
  }, []);
  // New requests show a pill instead of reordering rows under the cursor; other changes refresh in place.
  // Revocation (test 34): the server re-checks access on refresh, so a revoked coordinator gets the denied state without a reload.
  useRealtime((t) => t.startsWith("user:"), (e) => {
    if (e.type.includes("access")) router.refresh();
  });
  useRealtime("maintenance:queue", (e) => {
    if (e.type === "maintenance.created") setFresh((n) => n + 1);
    else router.refresh();
  });

  const qHref = (q: string) => {
    const next = new URLSearchParams(params);
    next.set("queue", q);
    next.delete("page");
    return `${pathname}?${next.toString()}`;
  };
  const search = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    const next = new URLSearchParams(params);
    if (q) next.set("q", q);
    else next.delete("q");
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  const clearHref = (() => {
    const next = new URLSearchParams(params);
    for (const k of [...FILTER_KEYS, "q", "page"]) next.delete(k);
    return `${pathname}?${next.toString()}`;
  })();
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const statHref = (q: string) => `${p.base}/maintenance/console?queue=${q}`;

  const menu = (r: MaintenanceRequest) => {
    const acts = rowActions(r);
    if (!acts.length || !online) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" />}>
          <EllipsisIcon aria-hidden />
          <span className="sr-only">More actions for {r.reference}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="min-h-11" render={<Link href={`${p.base}/maintenance/${r.id}`} />}>
            Open request
          </DropdownMenuItem>
          {acts.map((a) => (
            <DropdownMenuItem key={a.label} className="min-h-11" onClick={() => dialogs.open(a.d, r)}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };
  const select = (r: MaintenanceRequest) => (
    <Checkbox
      checked={selected.includes(r.id)}
      onCheckedChange={() => toggle(r.id)}
      aria-label={`Select ${r.reference}`}
      className="size-5"
    />
  );

  const columns: DataColumn<MaintenanceRequest>[] = [
    { id: "select", header: "Select", cell: select },
    {
      id: "reference",
      header: "Reference",
      cell: (r) => (
        <Link href={`${p.base}/maintenance/${r.id}`} className="font-medium tabular underline-offset-2 hover:underline">
          {r.reference}
        </Link>
      ),
    },
    { id: "category", header: "Category", cell: (r) => r.category.name },
    { id: "location", header: "Location", cell: (r) => <LocationChip request={r} /> },
    {
      id: "urgency",
      header: "Urgency",
      cell: (r) => <StatusBadge {...urgencyBadge[r.urgency]} label={urgencyLabels[r.urgency]} size="sm" />,
    },
    { id: "priority", header: "Priority", cell: (r) => r.priority ?? "", sortable: true },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <span className="flex flex-wrap gap-1">
          <StatusBadge {...statusBadge[r.status]} size="sm" />
          {r.overdue ? <StatusBadge status="overdue" label="Overdue" size="sm" /> : null}
          {r.escalated ? <StatusBadge status="overdue" label="Escalated" size="sm" /> : null}
        </span>
      ),
    },
    { id: "assignee", header: "Assigned to", cell: (r) => r.assignee?.name ?? "Not assigned" },
    { id: "visit", header: "Scheduled visit", cell: (r) => visitText(r.scheduledVisit, p.timeZone) ?? "Not scheduled" },
    { id: "createdAt", header: "Age", cell: (r) => ageText(r.createdAt, now), sortable: true },
    { id: "actions", header: "Actions", cell: menu, align: "end" },
  ];

  const emptyCopy = p.filtered
    ? { title: "No requests match these filters", description: "Try fewer filters or a different search." }
    : p.queue === "unassigned"
      ? { title: "New requests waiting for a crew member show here", description: "Everything has been assigned." }
      : p.queue === "overdue"
        ? { title: "Requests past their scheduled visit show here", description: "Nothing is overdue." }
        : { title: "Requests in this queue show here", description: "There's nothing here right now." };

  const workload = (
    <section aria-labelledby="crew-heading" className="flex flex-col gap-2">
      <h2 id="crew-heading" className="text-lg font-semibold">
        Crew workload
      </h2>
      {p.crew.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="Crew members show here"
          description="Add crew in Users and roles."
          action={
            p.isAdmin ? (
              <ButtonLink href={`${p.base}/admin`} variant="outline" className="h-11">
                Users and roles
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y rounded-card border bg-card shadow-card">
          {p.crew.map((m) => (
            <li key={m.id} className="flex flex-col gap-1 px-4 py-3">
              <span className="font-medium">
                {m.name}
                {m.active ? "" : " (inactive)"}
              </span>
              <span className="flex flex-wrap gap-3 text-sm">
                <Link
                  className="min-h-11 content-center underline-offset-2 hover:underline"
                  href={`${statHref("open")}&assigneeId=${m.id}`}
                >
                  <span className="tabular-nums">{m.open}</span> open
                </Link>
                <Link className="min-h-11 content-center underline-offset-2 hover:underline" href={`${statHref("all")}&assigneeId=${m.id}`}>
                  <span className="tabular-nums">{m.inProgress}</span> in progress
                </Link>
                <Link
                  className="min-h-11 content-center underline-offset-2 hover:underline"
                  href={`${statHref("overdue")}&assigneeId=${m.id}`}
                >
                  <span className="tabular-nums">{m.overdue}</span> overdue
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-4">
      <StatGroup
        label="Queue summary"
        stats={[
          { label: "Unassigned", value: p.summary.unassigned, href: statHref("unassigned") },
          { label: "Overdue", value: p.summary.overdue, href: statHref("overdue") },
          { label: "Escalated", value: p.summary.escalated, href: statHref("escalated") },
          { label: "Awaiting parts or access", value: p.summary.awaiting, href: statHref("awaiting") },
        ]}
      />
      <LinkTabs
        label="Queues"
        current={p.queue}
        tabs={QUEUES.map((q) => ({ id: q.id, label: q.label, href: qHref(q.id), count: p.counts[q.id] }))}
      />
      {fresh ? (
        <Button
          variant="secondary"
          className="h-11 self-center rounded-full"
          onClick={() => {
            setFresh(0);
            router.refresh();
          }}
        >
          {fresh} new request{fresh === 1 ? "" : "s"}
        </Button>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        <form role="search" noValidate onSubmit={search} className="flex min-w-0 flex-1 items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Label htmlFor="console-q">Search requests</Label>
            <Input
              id="console-q"
              name="q"
              defaultValue={params.get("q") ?? ""}
              placeholder="Reference, description or house number"
              className="h-11"
            />
          </div>
          <Button type="submit" variant="outline" className="h-11">
            <SearchIcon aria-hidden />
            Search
          </Button>
        </form>
        <FilterSheet keys={FILTER_KEYS} description="Narrow the queue. Filters stay in the address so you can share the view.">
          {(draft, set) => (
            <>
              <FilterSelect
                id="f-cat"
                label="Category"
                value={draft.categoryId ?? ""}
                onChange={(v) => set("categoryId", v)}
                options={p.categories.map((c) => ({ value: c.id, label: c.name }))}
              />
              <FilterSelect
                id="f-urg"
                label="Urgency"
                value={draft.urgency ?? ""}
                onChange={(v) => set("urgency", v)}
                options={Object.entries(urgencyLabels).map(([value, label]) => ({ value, label }))}
              />
              <FilterSelect
                id="f-pri"
                label="Priority"
                value={draft.priority ?? ""}
                onChange={(v) => set("priority", v)}
                options={priorities.map((x) => ({ value: x, label: x }))}
              />
              <FilterSelect
                id="f-crew"
                label="Crew"
                value={draft.assigneeId ?? ""}
                onChange={(v) => set("assigneeId", v)}
                options={p.crew.map((c) => ({ value: c.id, label: c.name }))}
              />
              <FilterSelect
                id="f-loc"
                label="Location type"
                value={draft.locationType ?? ""}
                onChange={(v) => set("locationType", v)}
                options={[
                  { value: "house", label: "House" },
                  { value: "common", label: "Common area" },
                ]}
              />
              <FilterSelect
                id="f-area"
                label="Common area"
                value={draft.areaId ?? ""}
                onChange={(v) => set("areaId", v)}
                options={p.locations.map((l) => ({ value: l.id, label: l.name }))}
              />
              <div className="flex flex-col gap-2">
                <Label htmlFor="f-from">Submitted from</Label>
                <DatePicker id="f-from" value={draft.from ?? ""} onChange={(v) => set("from", v)} clearable />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="f-to">Submitted to</Label>
                <DatePicker id="f-to" value={draft.to ?? ""} onChange={(v) => set("to", v)} clearable />
              </div>
            </>
          )}
        </FilterSheet>
        {p.filtered ? (
          <ButtonLink href={clearHref} variant="ghost" className="h-11">
            Clear filters
          </ButtonLink>
        ) : null}
        <Button
          className="h-11"
          disabled={!selected.length || !online}
          onClick={() =>
            dialogs.open({
              kind: "bulk",
              items: p.items.filter((r) => selected.includes(r.id)).map((r) => ({ requestId: r.id, version: r.version })),
            })
          }
        >
          Assign selected{selected.length ? ` (${selected.length})` : ""}
        </Button>
      </div>
      {!online ? (
        <p className="text-[13px] text-muted-foreground">You&apos;re offline. The console needs a connection to change requests.</p>
      ) : null}
      {conflict ? (
        <Alert className="border-attention bg-attention-soft">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
            {conflict}
            <Button variant="outline" size="sm" className="h-11" onClick={() => setConflict(null)}>
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <div className={mainSideGrid}>
        <div className="min-w-0">
          <DataTable
            caption="Maintenance requests"
            columns={columns}
            rows={p.items}
            getRowId={(r) => r.id}
            page={p.page}
            pageSize={25}
            total={p.total}
            sort={params.get("sort") ?? undefined}
            mobileRow={(r) => (
              <div className="flex w-full items-start gap-3">
                {select(r)}
                <Link href={`${p.base}/maintenance/${r.id}`} className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium tabular">{r.reference}</span>
                    <span>{r.category.name}</span>
                    <LocationChip request={r} />
                  </span>
                  <RequestBadges request={r} urgency priority />
                  <span className="text-[13px] text-muted-foreground">
                    <MetaLine>
                      {r.assignee?.name ?? "Not assigned"}
                      {ageText(r.createdAt, now)}
                    </MetaLine>
                  </span>
                </Link>
                {menu(r)}
              </div>
            )}
            empty={
              <EmptyState
                icon={WrenchIcon}
                title={emptyCopy.title}
                description={emptyCopy.description}
                action={
                  p.filtered ? (
                    <ButtonLink href={clearHref} variant="outline" className="h-11">
                      Clear filters
                    </ButtonLink>
                  ) : undefined
                }
              />
            }
          />
        </div>
        {workload}
      </div>
      {dialogs.element}
    </div>
  );
}
