"use client";

// M3 Batch 3 maintenance for a standalone household: recurring schedules per property (for example AC service every
// 3 months) with reminders before they're due, the history of jobs with their cost (which feeds the Maintenance
// budget), and a vendor directory. A job goes to a vendor or a staff member. Everyone in the family can see it;
// changes need properties.manage. Repair requests from staff stay in HomeConnect's house repairs (its own tab).

import { ArchiveIcon, ArchiveRestoreIcon, BellRingIcon, CheckIcon, PauseIcon, PencilIcon, PhoneIcon, PlayIcon, PlusIcon, WrenchIcon } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable } from "@/components/shared/data/DataTable";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { DateInput, SelectInput, TextArea, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey, PlainSelect } from "@/features/home-connect/components/HcClient";
import { fmtDate, fmtMoney } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { MaintenanceAssignee, MaintenanceOverview, MaintenanceSchedule, Vendor, VendorService } from "@/lib/api/domains/household-ops/types";
import { completeMaintenanceAction, logMaintenanceJobAction, saveMaintenanceScheduleAction, saveVendorAction, setMaintenanceScheduleActiveAction, setVendorArchivedAction } from "../actions";
import { everyLabel, fromMinor, maintenanceBadge, toMinor, vendorServiceLabel } from "../labels";

type Ctx = { householdId: string; currency: string; today: string; manage: boolean };
export type MaintenanceTab = "schedules" | "history" | "vendors";

const assigneeText = (a?: MaintenanceAssignee) => (a ? `${a.name}${a.kind === "vendor" ? "" : " (staff)"}` : "Not assigned");
const encode = (a?: { kind: string; id: string }) => (a ? `${a.kind}:${a.id}` : "none");
const decode = (v: string) => (v === "none" ? undefined : { kind: v.split(":")[0] as "vendor" | "staff", id: v.split(":").slice(1).join(":") });

function assigneeOptions(o: MaintenanceOverview) {
  return [
    { value: "none", label: "Not assigned yet" },
    ...o.vendors.filter((v) => !v.archived).map((v) => ({ value: `vendor:${v.id}`, label: `${v.name} · ${vendorServiceLabel[v.serviceType]}` })),
    ...o.staff.map((s) => ({ value: `staff:${s.id}`, label: `${s.name} (staff)` })),
  ];
}

export function MaintenanceScreen({ ctx, overview, tab, property }: { ctx: Ctx; overview: MaintenanceOverview; tab: MaintenanceTab; property?: string }) {
  const online = useOnline();
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing maintenance as it was when you last loaded it. Changes need a connection." /> : null}
      {tab === "schedules" ? <SchedulesTab ctx={ctx} overview={overview} property={property} /> : null}
      {tab === "history" ? <HistoryTab ctx={ctx} overview={overview} property={property} /> : null}
      {tab === "vendors" ? <VendorsTab ctx={ctx} overview={overview} /> : null}
    </div>
  );
}

function PropertyFilter({ overview, value, onChange }: { overview: MaintenanceOverview; value: string; onChange: (v: string) => void }) {
  if (overview.properties.length < 2) return null;
  return (
    <div className="w-56">
      <PlainSelect id="mt-prop" label="Property" value={value} onChange={onChange} options={[{ value: "all", label: "All properties" }, ...overview.properties.map((p) => ({ value: p.id, label: p.name }))]} />
    </div>
  );
}

// ---- Schedules ----------------------------------------------------------------------------------------------------

function SchedulesTab({ ctx, overview, property }: { ctx: Ctx; overview: MaintenanceOverview; property?: string }) {
  const online = useOnline();
  const toggle = useAdminWrite();
  const [prop, setProp] = useState(property ?? "all");
  const [editing, setEditing] = useState<MaintenanceSchedule | "new" | null>(null);
  const [completing, setCompleting] = useState<MaintenanceSchedule | null>(null);
  const rows = prop === "all" ? overview.schedules : overview.schedules.filter((s) => s.property.id === prop);
  const overdue = overview.schedules.filter((s) => s.state === "overdue");
  const soon = overview.schedules.filter((s) => s.state === "due_soon");
  return (
    <div className="grid gap-4">
      {overdue.length || soon.length ? (
        <Alert variant={overdue.length ? "destructive" : "default"}>
          <BellRingIcon aria-hidden />
          <AlertTitle>{overdue.length ? `${overdue.length} overdue` : `${soon.length} due soon`}</AlertTitle>
          <AlertDescription>
            {[...overdue, ...soon]
              .slice(0, 3)
              .map((s) => `${s.title} at ${s.property.name} (${s.state === "overdue" ? "was due" : "due"} ${fmtDate(s.nextDue)})`)
              .join(" · ")}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PropertyFilter overview={overview} value={prop} onChange={setProp} />
        {ctx.manage ? (
          <Button className="ml-auto" disabled={!online} onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden /> New schedule
          </Button>
        ) : null}
      </div>
      {rows.length ? (
        <ItemGroup className="gap-2">
          {rows.map((s) => (
            <Item key={s.id} variant="outline" className="flex-wrap">
              <ItemContent>
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {s.title}
                  <StatusBadge size="sm" {...maintenanceBadge[s.state]} />
                </ItemTitle>
                <ItemDescription>
                  {s.property.name} · {everyLabel(s.every, s.unit)} · {s.active ? `next ${fmtDate(s.nextDue, "long")}` : "paused"} · {assigneeText(s.assignee)}
                  {s.estimatedCost ? ` · about ${fmtMoney(s.estimatedCost)}` : ""}
                  {s.lastDoneOn ? ` · last done ${fmtDate(s.lastDoneOn)}` : ""}
                </ItemDescription>
                {s.notes ? <p className="text-sm text-muted-foreground">{s.notes}</p> : null}
              </ItemContent>
              {ctx.manage ? (
                <ItemActions className="flex-wrap">
                  {s.active ? (
                    <Button size="sm" disabled={!online} onClick={() => setCompleting(s)}>
                      <CheckIcon aria-hidden /> Mark done
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" disabled={!online} onClick={() => setEditing(s)}>
                    <PencilIcon aria-hidden /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!online || toggle.pending}
                    onClick={() => void toggle.run(() => setMaintenanceScheduleActiveAction(ctx.householdId, s.id, !s.active, s.version), { success: s.active ? "Schedule paused" : "Schedule resumed" })}
                  >
                    {s.active ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
                    {s.active ? "Pause" : "Resume"}
                  </Button>
                </ItemActions>
              ) : null}
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <EmptyState
          icon={WrenchIcon}
          title={overview.schedules.length ? "No schedules at this property" : "No maintenance schedules yet"}
          description={overview.schedules.length ? "Choose another property or All properties." : "Add the jobs that come round regularly, like an AC service every 3 months. We remind you before each one is due."}
          action={ctx.manage && !overview.schedules.length ? <Button disabled={!online} onClick={() => setEditing("new")}>New schedule</Button> : undefined}
        />
      )}
      {editing ? <ScheduleDialog ctx={ctx} overview={overview} schedule={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      {completing ? <CompleteDialog ctx={ctx} overview={overview} schedule={completing} onClose={() => setCompleting(null)} /> : null}
    </div>
  );
}

function ScheduleDialog({ ctx, overview, schedule, onClose }: { ctx: Ctx; overview: MaintenanceOverview; schedule?: MaintenanceSchedule; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [title, setTitle] = useState(schedule?.title ?? "");
  const [propertyId, setPropertyId] = useState(schedule?.property.id ?? overview.properties[0]?.id ?? "");
  const [every, setEvery] = useState(String(schedule?.every ?? 3));
  const [unit, setUnit] = useState<"week" | "month" | "year">(schedule?.unit ?? "month");
  const [nextDue, setNextDue] = useState(schedule?.nextDue ?? ctx.today);
  const [remind, setRemind] = useState(String(schedule?.remindDaysBefore ?? 7));
  const [assignee, setAssignee] = useState(encode(schedule?.assignee));
  const [estimate, setEstimate] = useState(fromMinor(schedule?.estimatedCost?.amountMinor));
  const [notes, setNotes] = useState(schedule?.notes ?? "");
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const est = estimate.trim() ? toMinor(estimate) : undefined;
    if (est === null) {
      setLocal("Enter an amount, or leave it empty.");
      return;
    }
    setLocal(null);
    const input = { title, propertyId, every: Number(every), unit, nextDue, remindDaysBefore: Number(remind), assignee: decode(assignee), estimatedMinor: est, notes: notes || undefined };
    const r = await run(() => saveMaintenanceScheduleAction(ctx.householdId, schedule?.id ?? null, input, schedule?.version ?? null, key), { success: schedule ? "Schedule saved" : "Schedule added" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={schedule ? `Edit ${schedule.title}` : "New maintenance schedule"}
      description="A job that repeats. You get a reminder before it’s due; mark it done to schedule the next one."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          {schedule ? "Save schedule" : "Add schedule"}
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextInput id="ms-title" label="What needs doing" value={title} onChange={setTitle} maxLength={80} error={errors.title} placeholder="For example, AC service" />
        </div>
        <SelectInput id="ms-prop" label="Property" value={propertyId} onChange={setPropertyId} options={overview.properties.map((p) => ({ value: p.id, label: p.name }))} error={errors.propertyId} />
        <SelectInput id="ms-assignee" label="Who does it" value={assignee} onChange={setAssignee} options={assigneeOptions(overview)} error={errors.assignee} />
        <TextInput id="ms-every" label="Repeats every" type="number" value={every} onChange={setEvery} error={errors.every} />
        <SelectInput id="ms-unit" label="Unit" value={unit} onChange={(v) => setUnit(v as typeof unit)} options={[{ value: "week", label: "Weeks" }, { value: "month", label: "Months" }, { value: "year", label: "Years" }]} error={errors.unit} />
        <DateInput id="ms-next" label="Next due" value={nextDue} onChange={setNextDue} error={errors.nextDue} />
        <TextInput id="ms-remind" label="Remind me (days before)" type="number" value={remind} onChange={setRemind} error={errors.remindDaysBefore} />
        <TextInput id="ms-est" label={`Usual cost (${ctx.currency}, optional)`} type="number" value={estimate} onChange={setEstimate} error={local ?? errors.estimatedMinor} />
        <div className="sm:col-span-2">
          <TextArea id="ms-notes" label="Notes (optional)" value={notes} onChange={setNotes} maxLength={500} error={errors.notes} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

function CompleteDialog({ ctx, overview, schedule, onClose }: { ctx: Ctx; overview: MaintenanceOverview; schedule: MaintenanceSchedule; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [date, setDate] = useState(ctx.today);
  const [assignee, setAssignee] = useState(encode(schedule.assignee));
  const [cost, setCost] = useState(fromMinor(schedule.estimatedCost?.amountMinor));
  const [notes, setNotes] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const minor = cost.trim() ? toMinor(cost) : undefined;
    if (minor === null) {
      setLocal("Enter an amount, or leave it empty.");
      return;
    }
    setLocal(null);
    const r = await run(() => completeMaintenanceAction(ctx.householdId, schedule.id, { date, assignee: decode(assignee), costMinor: minor, notes: notes || undefined }, key), {
      success: "Marked done. The next one is scheduled.",
    });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Mark ${schedule.title} done`}
      description={`${schedule.property.name}. The cost counts towards this month’s Maintenance budget.`}
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Mark done
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInput id="mc-date" label="Done on" value={date} onChange={setDate} error={errors.date} />
        <SelectInput id="mc-assignee" label="Done by" value={assignee} onChange={setAssignee} options={assigneeOptions(overview)} error={errors.assignee} />
        <TextInput id="mc-cost" label={`Cost (${ctx.currency}, optional)`} type="number" value={cost} onChange={setCost} error={local ?? errors.costMinor} />
        <div className="sm:col-span-2">
          <TextArea id="mc-notes" label="Notes (optional)" value={notes} onChange={setNotes} maxLength={500} error={errors.notes} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- History ------------------------------------------------------------------------------------------------------

function HistoryTab({ ctx, overview, property }: { ctx: Ctx; overview: MaintenanceOverview; property?: string }) {
  const online = useOnline();
  const [prop, setProp] = useState(property ?? "all");
  const [logging, setLogging] = useState(false);
  const rows = prop === "all" ? overview.jobs : overview.jobs.filter((j) => j.property.id === prop);
  const total = rows.reduce((n, j) => n + (j.cost?.amountMinor ?? 0), 0);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PropertyFilter overview={overview} value={prop} onChange={setProp} />
        {ctx.manage ? (
          <Button className="ml-auto" disabled={!online} onClick={() => setLogging(true)}>
            <PlusIcon aria-hidden /> Log a job
          </Button>
        ) : null}
      </div>
      <DataTable
        rows={rows}
        getRowId={(j) => j.id}
        sortMode="client"
        sort="-date"
        caption="Maintenance history"
        empty={<EmptyState icon={WrenchIcon} title="No jobs yet" description="Jobs you mark done, and one-off repairs you log, show here with their cost." className="border-0" />}
        columns={[
          { id: "date", header: "Date", sortable: true, sortValue: (j) => j.date, cell: (j) => fmtDate(j.date) },
          { id: "title", header: "Job", cell: (j) => <span className="font-medium">{j.title}</span> },
          { id: "property", header: "Property", hideOnMobile: true, cell: (j) => j.property.name },
          { id: "by", header: "Done by", cell: (j) => assigneeText(j.assignee) },
          { id: "notes", header: "Notes", hideOnMobile: true, cell: (j) => j.notes ?? "—" },
          { id: "cost", header: "Cost", align: "end", sortable: true, sortValue: (j) => j.cost?.amountMinor ?? 0, cell: (j) => <span className="tabular">{j.cost ? fmtMoney(j.cost) : "—"}</span> },
        ]}
        footer={{ title: <span className="font-medium">Total</span>, cost: <span className="font-semibold tabular">{fmtMoney({ amountMinor: total, currency: ctx.currency })}</span> }}
      />
      {logging ? <JobDialog ctx={ctx} overview={overview} onClose={() => setLogging(false)} /> : null}
    </div>
  );
}

function JobDialog({ ctx, overview, onClose }: { ctx: Ctx; overview: MaintenanceOverview; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [title, setTitle] = useState("");
  const [propertyId, setPropertyId] = useState(overview.properties[0]?.id ?? "");
  const [date, setDate] = useState(ctx.today);
  const [assignee, setAssignee] = useState("none");
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const submit = async () => {
    const minor = cost.trim() ? toMinor(cost) : undefined;
    if (minor === null) {
      setLocal("Enter an amount, or leave it empty.");
      return;
    }
    setLocal(null);
    const r = await run(() => logMaintenanceJobAction(ctx.householdId, { title, propertyId, date, assignee: decode(assignee), costMinor: minor, notes: notes || undefined }, key), { success: "Job logged" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Log a job"
      description="A one-off repair or service. Its cost counts towards the Maintenance budget."
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          Log job
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextInput id="mj-title" label="What was done" value={title} onChange={setTitle} maxLength={80} error={errors.title} placeholder="For example, Replaced the garage door spring" />
        </div>
        <SelectInput id="mj-prop" label="Property" value={propertyId} onChange={setPropertyId} options={overview.properties.map((p) => ({ value: p.id, label: p.name }))} error={errors.propertyId} />
        <DateInput id="mj-date" label="Done on" value={date} onChange={setDate} error={errors.date} />
        <SelectInput id="mj-assignee" label="Done by" value={assignee} onChange={setAssignee} options={assigneeOptions(overview)} error={errors.assignee} />
        <TextInput id="mj-cost" label={`Cost (${ctx.currency}, optional)`} type="number" value={cost} onChange={setCost} error={local ?? errors.costMinor} />
        <div className="sm:col-span-2">
          <TextArea id="mj-notes" label="Notes (optional)" value={notes} onChange={setNotes} maxLength={500} error={errors.notes} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Vendors ------------------------------------------------------------------------------------------------------

function VendorsTab({ ctx, overview }: { ctx: Ctx; overview: MaintenanceOverview }) {
  const online = useOnline();
  const archive = useAdminWrite();
  const [editing, setEditing] = useState<Vendor | "new" | null>(null);
  const [viewing, setViewing] = useState<Vendor | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const rows = overview.vendors.filter((v) => showArchived || !v.archived);
  const archivedCount = overview.vendors.filter((v) => v.archived).length;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {archivedCount ? (
          <Button variant="ghost" onClick={() => setShowArchived((x) => !x)}>
            {showArchived ? "Hide archived" : `Show archived (${archivedCount})`}
          </Button>
        ) : (
          <span />
        )}
        {ctx.manage ? (
          <Button disabled={!online} onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden /> Add vendor
          </Button>
        ) : null}
      </div>
      <DataTable
        rows={rows}
        getRowId={(v) => v.id}
        caption="Vendors"
        empty={
          <EmptyState
            icon={PhoneIcon}
            title="No vendors yet"
            description="Keep the people you call for repairs and services in one place, then assign them to maintenance jobs."
            action={ctx.manage ? <Button disabled={!online} onClick={() => setEditing("new")}>Add vendor</Button> : undefined}
            className="border-0"
          />
        }
        columns={[
          { id: "name", header: "Vendor", cell: (v) => <span className="grid"><span className="font-medium">{v.name}</span>{v.contactName ? <span className="text-xs text-muted-foreground">{v.contactName}</span> : null}</span> },
          { id: "service", header: "Service", cell: (v) => vendorServiceLabel[v.serviceType] },
          {
            id: "contact",
            header: "Contact",
            hideOnMobile: true,
            cell: (v) => (
              <span className="grid text-sm">
                {v.phone ? <a className="underline underline-offset-2" href={`tel:${v.phone.replace(/[^+\d]/g, "")}`}>{v.phone}</a> : null}
                {v.email ? <a className="underline underline-offset-2" href={`mailto:${v.email}`}>{v.email}</a> : null}
              </span>
            ),
          },
          { id: "jobs", header: "Jobs", align: "end", cell: (v) => <span className="tabular">{v.jobCount}{v.lastJobOn ? ` · last ${fmtDate(v.lastJobOn)}` : ""}</span> },
          { id: "status", header: "Status", hideOnMobile: true, cell: (v) => (v.archived ? <StatusBadge size="sm" status="archived" label="Archived" /> : <StatusBadge size="sm" status="active" label="Active" />) },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (v) => (
              <span className="flex flex-wrap justify-end gap-1">
                <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setViewing(v)}>
                  Jobs
                </Button>
                {ctx.manage ? (
                  <>
                    <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setEditing(v)}>
                      Edit
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-11"
                      aria-label={v.archived ? `Restore ${v.name}` : `Archive ${v.name}`}
                      disabled={!online || archive.pending}
                      onClick={() => void archive.run(() => setVendorArchivedAction(ctx.householdId, v.id, !v.archived, v.version), { success: v.archived ? "Vendor restored" : "Vendor archived" })}
                    >
                      {v.archived ? <ArchiveRestoreIcon aria-hidden /> : <ArchiveIcon aria-hidden />}
                    </Button>
                  </>
                ) : null}
              </span>
            ),
          },
        ]}
      />
      {editing ? <VendorDialog ctx={ctx} vendor={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      {viewing ? (
        <ResponsiveDialog open onOpenChange={(o) => !o && setViewing(null)} title={viewing.name} description={`${vendorServiceLabel[viewing.serviceType]}${viewing.notes ? `. ${viewing.notes}` : ""}`}>
          {(() => {
            const jobs = overview.jobs.filter((j) => j.assignee?.kind === "vendor" && j.assignee.id === viewing.id);
            const schedules = overview.schedules.filter((s) => s.assignee?.kind === "vendor" && s.assignee.id === viewing.id);
            return jobs.length || schedules.length ? (
              <ItemGroup className="gap-2 py-2">
                {schedules.map((s) => (
                  <Item key={s.id} variant="muted" size="sm">
                    <ItemContent>
                      <ItemTitle>{s.title}</ItemTitle>
                      <ItemDescription>
                        {s.property.name} · {everyLabel(s.every, s.unit)} · next {fmtDate(s.nextDue)}
                      </ItemDescription>
                    </ItemContent>
                  </Item>
                ))}
                {jobs.map((j) => (
                  <Item key={j.id} variant="outline" size="sm">
                    <ItemContent>
                      <ItemTitle>{j.title}</ItemTitle>
                      <ItemDescription>
                        {fmtDate(j.date)} · {j.property.name}
                        {j.cost ? ` · ${fmtMoney(j.cost)}` : ""}
                      </ItemDescription>
                    </ItemContent>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <p className="py-2 text-sm text-muted-foreground">No jobs linked to this vendor yet.</p>
            );
          })()}
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

function VendorDialog({ ctx, vendor, onClose }: { ctx: Ctx; vendor?: Vendor; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: vendor?.name ?? "", serviceType: (vendor?.serviceType ?? "general") as VendorService, contactName: vendor?.contactName ?? "", phone: vendor?.phone ?? "", email: vendor?.email ?? "", notes: vendor?.notes ?? "" });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    const input = { name: f.name, serviceType: f.serviceType, contactName: f.contactName || undefined, phone: f.phone || undefined, email: f.email || undefined, notes: f.notes || undefined };
    const r = await run(() => saveVendorAction(ctx.householdId, vendor?.id ?? null, input, vendor?.version ?? null, key), { success: vendor ? "Vendor saved" : "Vendor added" });
    if (r) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={vendor ? `Edit ${vendor.name}` : "Add a vendor"}
      footer={
        <SubmitButton pending={pending} onClick={submit}>
          {vendor ? "Save vendor" : "Add vendor"}
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput id="vn-name" label="Business name" value={f.name} onChange={set("name")} maxLength={80} error={errors.name} />
        <SelectInput id="vn-service" label="Service" value={f.serviceType} onChange={set("serviceType")} options={Object.entries(vendorServiceLabel).map(([value, label]) => ({ value, label }))} error={errors.serviceType} />
        <TextInput id="vn-contact" label="Contact person (optional)" value={f.contactName} onChange={set("contactName")} maxLength={80} />
        <TextInput id="vn-phone" label="Phone" value={f.phone} onChange={set("phone")} maxLength={30} error={errors.phone} />
        <div className="sm:col-span-2">
          <TextInput id="vn-email" label="Email" type="email" value={f.email} onChange={set("email")} maxLength={120} error={errors.email} description="Enter a phone number, an email or both." />
        </div>
        <div className="sm:col-span-2">
          <TextArea id="vn-notes" label="Notes (optional)" value={f.notes} onChange={set("notes")} maxLength={500} error={errors.notes} description="For example, gate codes or when to call." />
        </div>
      </div>
    </ResponsiveDialog>
  );
}
