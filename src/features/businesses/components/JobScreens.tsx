"use client";

// Services and bookings (module 7): the bookings calendar, work orders (list and board by status, the job page with
// its progress, dispatch, QR check-in at the site, forms and history), the dispatch day board, service requests,
// recurring contracts, the service catalogue and the digital-form builder. Every button reads the job's `next` list
// from the API, so it's never offered when a rule would refuse it.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, ClipboardListIcon, FileTextIcon, LogInIcon, LogOutIcon, PencilIcon, PlusIcon, QrCodeIcon, ReceiptIcon, RepeatIcon, Trash2Icon, TruckIcon, WrenchIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { QrCodeCard } from "@/components/shared/media/QrCodeCard";
import { QrScanner } from "@/components/shared/media/QrScanner";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { addDays, fmtDate } from "@/features/home-connect/labels";
import { formatInZone } from "@/lib/format/date";
import type { Appointment, Business, BusinessBooking, BusinessClient, BusinessMember, DigitalForm, DispatchBoard, FormField, JobForm, RecurringContract, Resource, ServiceItem, ServiceRequest, WorkOrder } from "@/lib/api/domains/businesses/types";
import { cn } from "@/lib/utils";
import {
  createContractAction,
  createFormAction,
  createJobAction,
  createRequestAction,
  createServiceAction,
  declineRequestAction,
  dispatchJobAction,
  invoiceJobAction,
  jobCheckInAction,
  jobCheckOutAction,
  quoteRequestAction,
  scheduleRequestAction,
  setContractStatusAction,
  setJobStatusAction,
  submitJobFormAction,
  updateFormAction,
  updateServiceAction,
} from "../actions";
import { bookingBadge, bpsLabel, can, contractBadge, fieldKindLabel, fromMinor, hoursLabel, JOB_STEPS, jobAction, jobBadge, moduleOn, preferredTimeLabel, repeatLabel, requestBadge, toBps, toMinor, WEEKDAYS } from "../labels";
import { locationName } from "./BusinessBits";
import { type Answers, answerList, AuditTrail, dateOfIso, defaultDispatch, DispatchDialog, type DispatchPerson, FormAnswers, FormDialog, FormFields, JobSteps, timeOf, TIMES, whenText } from "./SalesBits";

const people = (members: BusinessMember[]): DispatchPerson[] => members.filter((m) => ["manager", "employee", "contractor"].includes(m.role) && (m.status === "active" || m.status === "on_leave")).map((m) => ({ id: m.id, name: m.name, jobTitle: m.jobTitle, locationIds: m.locationIds }));
const paused = (b: Business, locationId: string) => Boolean(b.locations.find((l) => l.id === locationId)?.paused);

export type BookingsTab = "bookings" | "jobs" | "dispatch" | "requests" | "contracts" | "services" | "forms";
export function BookingsNav({ business: b, active, requests }: { business: Business; active: BookingsTab; requests?: number }) {
  const base = `/business/${b.slug}/bookings`;
  const manage = can(b, "bookings.manage");
  return (
    <NavTabs
      label="Bookings"
      active={active}
      scroll
      className="mb-6"
      tabs={[
        { id: "bookings", label: "Bookings", href: base },
        { id: "jobs", label: manage ? "Jobs" : "My jobs", href: `${base}/jobs` },
        ...(manage ? [{ id: "dispatch", label: "Dispatch", href: `${base}/dispatch` }] : []),
        ...(manage || can(b, "clients.view") ? [{ id: "requests", label: "Requests", href: `${base}/requests`, count: requests || undefined }] : []),
        ...(manage ? [{ id: "contracts", label: "Contracts", href: `${base}/contracts` }] : []),
        { id: "services", label: "Services", href: `${base}/services` },
        ...(manage ? [{ id: "forms", label: "Forms", href: `${base}/forms` }] : []),
      ]}
    />
  );
}

// ---- Calendar ------------------------------------------------------------------------------------------------------------

/** A week of bookings and client appointments. Phones get one card per day. */
export function BookingsCalendar({ business: b, bookings, appointments, weekStart, today }: { business: Business; bookings: BusinessBooking[]; appointments: Appointment[]; weekStart: string; today: string }) {
  const base = `/business/${b.slug}/bookings?view=calendar`;
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  type Item = { id: string; start: string; end: string; title: string; detail: string; href?: string; badge: { status: Parameters<typeof StatusBadge>[0]["status"]; label: string }; kind: "booking" | "appointment" };
  const items: Item[] = [
    ...bookings.filter((x) => x.status !== "cancelled").map((x) => ({ id: x.id, start: x.start, end: x.end, title: `${x.service} · ${x.clientName}`, detail: x.staff?.name ?? "Nobody assigned", href: x.job ? `/business/${b.slug}/bookings/jobs/${x.job.id}` : undefined, badge: x.job ? jobBadge[x.job.status] : bookingBadge[x.status], kind: "booking" as const })),
    ...appointments.filter((a) => a.status !== "cancelled").map((a) => ({ id: a.id, start: a.start, end: a.end, title: `${a.title} · ${a.clientName}`, detail: a.staff?.name ?? "Nobody assigned", href: `/business/${b.slug}/clients/${a.clientId}`, badge: { status: "scheduled" as const, label: "Appointment" }, kind: "appointment" as const })),
  ].sort((x, y) => x.start.localeCompare(y.start));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink variant="outline" size="sm" href={`${base}&week=${addDays(weekStart, -7)}`} aria-label="Previous week">
          <ChevronLeftIcon aria-hidden />
        </ButtonLink>
        <p className="font-medium" aria-live="polite">
          {fmtDate(weekStart, "dayMonth")} – {fmtDate(days[6]!, "dayMonth")}
        </p>
        <ButtonLink variant="outline" size="sm" href={`${base}&week=${addDays(weekStart, 7)}`} aria-label="Next week">
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        <ButtonLink variant="ghost" size="sm" href={base}>
          This week
        </ButtonLink>
        <span className="text-sm text-muted-foreground sm:ml-auto">Appointments with clients show here too.</span>
      </div>
      <ol className="grid gap-3 lg:grid-cols-7">
        {days.map((d) => {
          const list = items.filter((x) => dateOfIso(b, x.start) === d);
          return (
            <li key={d} className={cn("rounded-card border bg-card p-3", d === today && "border-primary")}>
              <h3 className="mb-2 text-sm font-semibold">
                {fmtDate(d, "weekday")}
                {d === today ? <span className="ml-1 text-primary">· Today</span> : null}
              </h3>
              {list.length ? (
                <ul className="space-y-2">
                  {list.map((x) => {
                    const body = (
                      <>
                        <span className="block text-xs tabular-nums text-muted-foreground">
                          {timeOf(b, x.start)}–{timeOf(b, x.end)}
                        </span>
                        <span className="block text-sm font-medium">{x.title}</span>
                        <span className="block text-xs text-muted-foreground">{x.detail}</span>
                        <StatusBadge size="sm" {...x.badge} />
                      </>
                    );
                    return (
                      <li key={x.id} className={cn("rounded-control border-l-4 bg-muted/50 p-2", x.kind === "appointment" ? "border-l-muted-foreground" : "border-l-primary")}>
                        {x.href ? (
                          <Link href={x.href} className="block rounded-control focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                            {body}
                          </Link>
                        ) : (
                          body
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing booked.</p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ---- Jobs list and board -------------------------------------------------------------------------------------------------

export function JobsScreen({
  business: b,
  jobs,
  clients,
  services,
  view,
  initialStatus,
  creating,
}: {
  business: Business;
  jobs: WorkOrder[];
  clients: BusinessClient[];
  services: ServiceItem[];
  view: "list" | "board";
  initialStatus?: string;
  creating: boolean;
}) {
  const manage = can(b, "bookings.manage");
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus ?? "open");
  const [person, setPerson] = useState("all");
  const [client, setClient] = useState("all");
  const [scan, setScan] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [open, setOpen] = useState(creating && manage);
  const staff = [...new Map(jobs.flatMap((j) => j.staff).map((s) => [s.id, s])).values()].sort((a, c) => a.name.localeCompare(c.name));
  const rows = jobs.filter((j) => (status === "all" || (status === "open" ? j.status !== "verified" : j.status === status)) && (person === "all" || (person === "none" ? !j.staff.length : j.staff.some((s) => s.id === person))) && (client === "all" || j.clientId === client));
  const href = (view_: string) => `/business/${b.slug}/bookings/jobs${view_ === "board" ? "?view=board" : ""}`;
  const mine = jobs.filter((j) => j.staff.some((s) => s.id === b.viewer.memberId) && j.checkInCode);
  const columns: DataColumn<WorkOrder>[] = [
    {
      id: "job",
      header: "Job",
      cell: (j) => (
        <span className="flex flex-col">
          <Link href={`/business/${b.slug}/bookings/jobs/${j.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {j.number} · {j.title}
          </Link>
          <span className="text-sm text-muted-foreground">{j.clientName}</span>
        </span>
      ),
    },
    { id: "when", header: "When", sortable: true, sortValue: (j) => j.start ?? "9999", cell: (j) => (j.start ? <span className="flex flex-col"><DateText value={j.start} format="date" timeZone={b.timeZone} /><DateText value={j.start} end={j.end} format="timeRange" timeZone={b.timeZone} className="text-sm text-muted-foreground" /></span> : <span className="text-muted-foreground">Not scheduled</span>) },
    { id: "who", header: "Team", cell: (j) => (j.staff.length ? j.staff.map((s) => s.name).join(", ") : <span className="text-muted-foreground">Nobody yet</span>) },
    { id: "loc", header: "Location", cell: (j) => locationName(b, j.locationId), hideOnMobile: b.locations.length < 2 },
    ...(manage || can(b, "finance.view") ? [{ id: "value", header: "Value", align: "end" as const, cell: (j: WorkOrder) => <MoneyText value={j.value} />, hideOnMobile: true }] : []),
    { id: "status", header: "Status", cell: (j) => <span className="flex flex-wrap gap-1"><StatusBadge size="sm" {...jobBadge[j.status]} />{j.onSite ? <Badge variant="outline">On site</Badge> : null}</span> },
  ];
  return (
    <div className="space-y-4">
      <NavTabs label="Job view" active={view} scroll tabs={[{ id: "list", label: "List", href: href("list") }, { id: "board", label: "Board", href: href("board") }]} />
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "open", label: "Not verified yet" }, ...JOB_STEPS.map((s) => ({ value: s.status, label: s.label })), { value: "all", label: "All" }]} />
        {manage ? <FilterSelect label="Team" value={person} onChange={setPerson} options={[{ value: "all", label: "Anyone" }, { value: "none", label: "Nobody assigned" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]} /> : null}
        {manage ? <FilterSelect label="Client" value={client} onChange={setClient} options={[{ value: "all", label: "Every client" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]} /> : null}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {mine.length ? (
            <Button variant="outline" onClick={() => setScan(true)}>
              <QrCodeIcon aria-hidden />
              Scan job QR
            </Button>
          ) : null}
          {manage ? (
            <Button onClick={() => setOpen(true)} disabled={!clients.length || !services.some((s) => s.active)}>
              <PlusIcon aria-hidden />
              New job
            </Button>
          ) : null}
        </div>
      </Toolbar>
      {view === "board" ? (
        <JobBoard business={b} jobs={rows} />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          getRowId={(j) => j.id}
          sortMode="client"
          caption="Jobs"
          empty={<EmptyState icon={WrenchIcon} title={jobs.length ? "No jobs match" : manage ? "No jobs yet" : "No jobs for you yet"} description={jobs.length ? "Try another status or person." : manage ? "Jobs come from accepted quotes, service requests and contracts, or add one." : "Jobs you're dispatched to show here."} />}
        />
      )}
      {scan ? (
        <ResponsiveDialog open onOpenChange={setScan} title="Scan the job QR code" description="Point your camera at the QR code on the job sheet, or type the code under it.">
          {scanError ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {scanError}
            </p>
          ) : null}
          <QrScanner
            manualLabel="Job code"
            onResult={async (text) => {
              const code = (text.trim().split(/[?&=:/]/).pop() ?? text).toUpperCase();
              const j = mine.find((x) => x.checkInCode === code);
              if (!j) {
                setScanError("That code isn't for one of your jobs. Check you're at the right site.");
                return;
              }
              setScan(false);
              router.push(`/business/${b.slug}/bookings/jobs/${j.id}?checkin=${encodeURIComponent(code)}`);
            }}
          />
        </ResponsiveDialog>
      ) : null}
      {open ? <NewJobDialog business={b} clients={clients} services={services} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function JobBoard({ business: b, jobs }: { business: Business; jobs: WorkOrder[] }) {
  return (
    <ol className="grid gap-4 md:grid-cols-3 xl:grid-cols-6" aria-label="Jobs by status">
      {JOB_STEPS.map((col) => {
        const list = jobs.filter((j) => j.status === col.status);
        return (
          <li key={col.status} className="flex flex-col rounded-card border bg-muted/40 p-3">
            <h3 className="font-semibold">
              {col.label} <span className="font-normal text-muted-foreground">({list.length})</span>
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">{col.hint}</p>
            {list.length ? (
              <ul className="space-y-2">
                {list.map((j) => (
                  <li key={j.id}>
                    <Link href={`/business/${b.slug}/bookings/jobs/${j.id}`} className="block rounded-control border bg-card p-3 shadow-card hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                      <span className="block text-sm font-medium">
                        {j.number} · {j.title}
                      </span>
                      <span className="block text-sm text-muted-foreground">{j.clientName}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{j.start ? whenText(b, j.start, j.end) : "No date yet"}</span>
                      {j.staff.length ? <span className="block text-xs">{j.staff.map((s) => s.name).join(", ")}</span> : null}
                      {j.onSite ? <Badge variant="outline" className="mt-1">On site</Badge> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">None.</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function NewJobDialog({ business: b, clients, services, onClose }: { business: Business; clients: BusinessClient[]; services: ServiceItem[]; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const live = clients.filter((c) => c.status !== "inactive" && !paused(b, c.locationId));
  const [f, setF] = useState({ clientId: live[0]?.id ?? "", serviceId: services.find((s) => s.active)?.id ?? "", instructions: "" });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New job"
      description="It starts as requested. Dispatch it next to give it a date and a team."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const j = await run(() => createJobAction(b.id, { ...f, instructions: f.instructions || undefined }, key), { success: "Job created", refresh: false });
            if (j) router.push(`/business/${b.slug}/bookings/jobs/${j.id}`);
          }}
        >
          Create job
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="nj-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={live.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} />
        <SelectInput id="nj-svc" label="Service" value={f.serviceId} onChange={(serviceId) => setF({ ...f, serviceId })} options={services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} error={errors.serviceId} />
        <TextArea id="nj-ins" label="Instructions for the team (optional)" value={f.instructions} onChange={(instructions) => setF({ ...f, instructions })} maxLength={1000} />
      </div>
    </ResponsiveDialog>
  );
}

// ---- Job page ---------------------------------------------------------------------------------------------------------------

export function JobDetail({ business: b, job: j, members, resources, scannedCode }: { business: Business; job: WorkOrder; members: BusinessMember[]; resources: Resource[]; scannedCode?: string }) {
  const manage = can(b, "bookings.manage");
  const router = useRouter();
  const base = `/business/${b.slug}`;
  const write = useAdminWrite();
  const { run, pending } = write;
  const [busy, setBusy] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [filling, setFilling] = useState<JobForm | null>(null);
  const [checkIn, setCheckIn] = useState<{ method: "qr" | "app"; code?: string } | null>(scannedCode ? { method: "qr", code: scannedCode } : null);
  const [scan, setScan] = useState(false);
  const onJob = j.staff.some((s) => s.id === b.viewer.memberId);
  const myOpen = j.checkIns.find((c) => c.member.id === b.viewer.memberId && !c.outAt);
  const locked = paused(b, j.locationId);
  const qrOnly = Boolean(b.locations.find((l) => l.id === j.locationId)?.qrRequired);
  const needsForms = j.forms.filter((f) => f.attachTo === "check_in" && f.audience === "staff" && !f.response);
  useEffect(() => {
    if (scannedCode) router.replace(`${base}/bookings/jobs/${j.id}`, { scroll: false });
  }, [scannedCode, router, base, j.id]);
  const move = async (to: WorkOrder["status"]) => {
    setBusy(to);
    await run(() => setJobStatusAction(b.id, j.id, to, "", j.version), { success: `${jobBadge[to].label}` });
    setBusy(null);
  };
  const doCheckIn = async (input: { method: "qr" | "app"; code?: string }, answers?: Record<string, Answers>) => {
    const r = await run(() => jobCheckInAction(b.id, j.id, { ...input, forms: answers ? Object.entries(answers).map(([formId, a]) => ({ formId, answers: answerList(a) })) : undefined }, newKey()), { success: "Checked in. The job is in progress." });
    if (r) setCheckIn(null);
    return r;
  };
  const forward = j.next.filter((n) => JOB_STEPS.findIndex((s) => s.status === n.status) > JOB_STEPS.findIndex((s) => s.status === j.status));
  const back = j.next.filter((n) => !forward.includes(n));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge {...jobBadge[j.status]} />
        {j.onSite ? <Badge variant="outline">Someone is on site</Badge> : null}
        {j.contractId ? <Badge variant="outline">From a contract</Badge> : null}
        {locked ? <Badge variant="outline">Location paused</Badge> : null}
      </div>
      <JobSteps status={j.status} />

      <div className="flex flex-wrap gap-2">
        {!locked
          ? forward
              .filter((n) => n.status !== "in_progress" || manage)
              .filter((n) => n.status !== "dispatched" && n.status !== "scheduled")
              .map((n) =>
                n.blockedBy ? (
                  <span key={n.status} className="flex flex-col gap-1">
                    <Button variant="outline" disabled aria-describedby={`why-${n.status}`}>
                      {jobAction[n.status]}
                    </Button>
                    <span id={`why-${n.status}`} className="max-w-xs text-sm text-muted-foreground">
                      {n.blockedBy}
                    </span>
                  </span>
                ) : (
                  <SubmitButton key={n.status} pending={pending && busy === n.status} disabled={pending} onClick={() => move(n.status)}>
                    {jobAction[n.status]}
                  </SubmitButton>
                ),
              )
          : null}
        {manage && !locked && !["completed", "verified"].includes(j.status) ? (
          <Button variant={j.status === "requested" ? "default" : "outline"} onClick={() => setDispatching(true)}>
            <TruckIcon aria-hidden />
            {j.status === "requested" ? "Schedule and dispatch" : "Change date or team"}
          </Button>
        ) : null}
        {onJob && !locked && ["dispatched", "in_progress"].includes(j.status) && !myOpen ? (
          <>
            <Button onClick={() => setScan(true)}>
              <QrCodeIcon aria-hidden />
              Check in with QR
            </Button>
            {qrOnly ? null : (
              <Button variant="outline" onClick={() => (needsForms.length ? setCheckIn({ method: "app" }) : void doCheckIn({ method: "app" }))}>
                <LogInIcon aria-hidden />
                Check in without scanning
              </Button>
            )}
          </>
        ) : null}
        {myOpen ? (
          <SubmitButton variant="outline" pending={pending && busy === "out"} onClick={async () => { setBusy("out"); await run(() => jobCheckOutAction(b.id, j.id), { success: "Checked out" }); setBusy(null); }}>
            <LogOutIcon aria-hidden />
            Check out
          </SubmitButton>
        ) : null}
        {can(b, "finance.manage") && moduleOn(b, "invoicing") && ["completed", "verified"].includes(j.status) && !j.invoiceId ? (
          <SubmitButton
            variant="outline"
            pending={pending && busy === "inv"}
            onClick={async () => {
              setBusy("inv");
              const i = await run(() => invoiceJobAction(b.id, j.id, newKey()), { success: "Draft invoice created", refresh: false });
              setBusy(null);
              if (i) router.push(`${base}/finance/invoices/${i.id}`);
            }}
          >
            <ReceiptIcon aria-hidden />
            Create invoice
          </SubmitButton>
        ) : null}
        {manage && !locked
          ? back.map((n) => (
              <ConfirmDialog
                key={n.status}
                trigger={
                  <Button variant="ghost" disabled={Boolean(n.blockedBy)}>
                    {n.status === "in_progress" ? "Reopen" : jobAction[n.status]}
                  </Button>
                }
                title={n.status === "in_progress" ? "Reopen this job?" : n.status === "requested" ? "Unschedule this job?" : "Take the team off this job?"}
                description={n.status === "in_progress" ? "It goes back to in progress so the team can finish it. This is recorded in the history." : "The date and team are cleared and the booking stays as a request. This is recorded in the history."}
                confirmLabel={n.status === "in_progress" ? "Reopen" : "Confirm"}
                onConfirm={async () => Boolean(await run(() => setJobStatusAction(b.id, j.id, n.status, "", j.version), { success: "Job updated" }))}
              />
            ))
          : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <SectionCard title="Details">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Info label="Client">
                {can(b, "clients.view") ? (
                  <Link href={`${base}/clients/${j.clientId}`} className="text-primary underline-offset-4 hover:underline">
                    {j.clientName}
                  </Link>
                ) : (
                  j.clientName
                )}
              </Info>
              <Info label="Site">{j.siteAddress || "No address on file"}</Info>
              <Info label="When">{whenText(b, j.start, j.end)}</Info>
              <Info label="Team">{j.staff.length ? j.staff.map((s) => s.name).join(", ") : "Nobody yet"}</Info>
              <Info label="Vans and equipment">{j.resources.length ? j.resources.map((r) => r.name).join(", ") : "None"}</Info>
              {manage || can(b, "finance.view") ? (
                <Info label="Value">
                  <MoneyText value={j.value} />
                </Info>
              ) : null}
              {j.quoteNumber ? (
                <Info label="Quote">
                  {can(b, "finance.view") || manage ? (
                    <Link href={`${base}/finance/quotes/${j.quoteId}`} className="text-primary underline-offset-4 hover:underline">
                      {j.quoteNumber}
                    </Link>
                  ) : (
                    j.quoteNumber
                  )}
                </Info>
              ) : null}
              {j.invoiceId && can(b, "finance.view") ? (
                <Info label="Invoice">
                  <Link href={`${base}/finance/invoices/${j.invoiceId}`} className="text-primary underline-offset-4 hover:underline">
                    Open the invoice
                  </Link>
                </Info>
              ) : null}
            </dl>
            {j.instructions ? (
              <div className="mt-4 rounded-control bg-muted p-3 text-sm">
                <p className="font-medium">Instructions</p>
                <p className="whitespace-pre-line">{j.instructions}</p>
              </div>
            ) : null}
          </SectionCard>

          <SectionCard title="Forms">
            {j.forms.length ? (
              <ul className="space-y-5">
                {j.forms.map((f) => {
                  const mayFill = f.audience === "staff" && (onJob || manage) && j.status !== "verified" && !locked;
                  return (
                    <li key={f.formId} className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <span className="block font-medium">{f.name}</span>
                          <span className="block text-sm text-muted-foreground">
                            {f.audience === "customer" ? "The customer signs this off in their portal." : f.attachTo === "check_in" ? "Filled in when checking in at the site." : "Filled in by the team before completing."}
                          </span>
                        </span>
                        {mayFill ? (
                          <Button size="sm" variant="outline" onClick={() => setFilling(f)}>
                            <PencilIcon aria-hidden />
                            {f.response ? "Change answers" : "Fill in"}
                          </Button>
                        ) : f.audience === "customer" && !f.response ? (
                          <Badge variant="outline">Waiting for the customer</Badge>
                        ) : null}
                      </div>
                      <FormAnswers business={b} form={f} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No forms for this service. Attach them to the service under Services.</p>
            )}
          </SectionCard>

          <AuditTrail business={b} entries={j.history} />
        </div>

        <aside className="space-y-6">
          {j.checkInCode && j.checkInQrUrl ? <QrCodeCard imageUrl={j.checkInQrUrl} value={j.checkInCode} title="Job sheet QR" description="Print it on the job sheet. The team scans it at the site to check in." /> : null}
          <SectionCard title="Check-ins">
            {j.checkIns.length ? (
              <ul className="divide-y text-sm">
                {j.checkIns.map((c) => (
                  <li key={c.id} className="py-2">
                    <span className="block font-medium">{c.member.name}</span>
                    <span className="block text-muted-foreground">
                      {formatInZone(c.at, "datetime", b.timeZone)} to {c.outAt ? timeOf(b, c.outAt) : "now"} · {c.method === "qr" ? "QR" : "App"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nobody has checked in yet.</p>
            )}
          </SectionCard>
        </aside>
      </div>

      {dispatching ? (
        <DispatchDialog
          business={b}
          title={j.status === "requested" ? `Schedule ${j.number}` : `Change ${j.number}`}
          description="Pick a time, the people and anything they need. Clashes show straight away."
          jobId={j.id}
          locationId={j.locationId}
          initial={{ ...defaultDispatch(b, j.start, j.end), staffIds: j.staff.map((s) => s.id), resourceIds: j.resources.map((r) => r.id) }}
          people={people(members)}
          resources={resources}
          saveLabel="Save"
          pending={pending}
          errors={write.errors}
          onClose={() => setDispatching(false)}
          onSave={async (v) => {
            const r = await run(() => dispatchJobAction(b.id, j.id, v, j.version), { success: v.staffIds.length ? "Job dispatched" : "Job scheduled" });
            if (r) setDispatching(false);
          }}
        />
      ) : null}
      {filling ? (
        <FormDialog
          form={filling}
          onClose={() => setFilling(null)}
          onSubmit={async (answers, runForm) => {
            const r = await runForm(() => submitJobFormAction(b.id, j.id, filling.formId, answers), { success: `${filling.name} saved` });
            if (r) setFilling(null);
          }}
        />
      ) : null}
      {scan ? (
        <ResponsiveDialog open onOpenChange={setScan} title="Scan the job QR code" description="It's on the job sheet. Or type the code under it.">
          <QrScanner
            manualLabel="Job code"
            onResult={async (text) => {
              const code = (text.trim().split(/[?&=:/]/).pop() ?? text).toUpperCase();
              setScan(false);
              if (needsForms.length) setCheckIn({ method: "qr", code });
              else await doCheckIn({ method: "qr", code });
            }}
          />
        </ResponsiveDialog>
      ) : null}
      {checkIn ? <CheckInForms forms={needsForms} pending={pending} errors={write.errors} onClose={() => setCheckIn(null)} onSubmit={(a) => doCheckIn(checkIn, a)} /> : null}
    </div>
  );
}
function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
function CheckInForms({ forms, pending, errors, onClose, onSubmit }: { forms: JobForm[]; pending: boolean; errors: Record<string, string>; onClose: () => void; onSubmit: (a: Record<string, Answers>) => Promise<unknown> }) {
  const [a, setA] = useState<Record<string, Answers>>({});
  if (!forms.length) {
    return (
      <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title="Check in" description="Confirm you're at the site." footer={<SubmitButton pending={pending} onClick={() => onSubmit({})}>Check in</SubmitButton>}>
        <p className="text-sm">You&rsquo;ll be recorded as on site from now.</p>
      </ResponsiveDialog>
    );
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title="Before you start" description="Fill this in to check in. It's kept with the job." footer={<SubmitButton pending={pending} onClick={() => onSubmit(a)}>Check in</SubmitButton>}>
      <div className="space-y-6">
        {forms.map((f) => (
          <fieldset key={f.formId} className="space-y-3">
            <legend className="font-medium">{f.name}</legend>
            <FormFields idPrefix={`ci-${f.formId}`} fields={f.fields} value={a[f.formId] ?? {}} onChange={(v) => setA({ ...a, [f.formId]: v })} errors={errors} />
          </fieldset>
        ))}
      </div>
    </ResponsiveDialog>
  );
}

// ---- Dispatch board -----------------------------------------------------------------------------------------------------------

export function DispatchScreen({ business: b, board, members, resources, today }: { business: Business; board: DispatchBoard; members: BusinessMember[]; resources: Resource[]; today: string }) {
  const { run, pending, errors } = useAdminWrite();
  const [job, setJob] = useState<WorkOrder | null>(null);
  const base = `/business/${b.slug}/bookings/dispatch`;
  const FROM = 6;
  const TO = 22;
  const pos = (iso: string) => {
    const [h, m] = timeOf(b, iso).split(":").map(Number);
    return Math.min(100, Math.max(0, ((h! + m! / 60 - FROM) / (TO - FROM)) * 100));
  };
  const Lane = ({ busy }: { busy: { start: string; end: string; label: string }[] }) => (
    <div className="relative h-9 rounded-control bg-muted" aria-hidden>
      {busy.map((x) => (
        <div key={x.start + x.label} className="absolute inset-y-1 truncate rounded bg-primary/80 px-1 text-xs leading-7 text-primary-foreground" style={{ left: `${pos(x.start)}%`, width: `${Math.max(3, pos(x.end) - pos(x.start))}%` }}>
          {x.label}
        </div>
      ))}
    </div>
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink variant="outline" size="sm" href={`${base}?date=${addDays(board.date, -1)}`} aria-label="Previous day">
          <ChevronLeftIcon aria-hidden />
        </ButtonLink>
        <p className="font-medium">{fmtDate(board.date, "long")}</p>
        <ButtonLink variant="outline" size="sm" href={`${base}?date=${addDays(board.date, 1)}`} aria-label="Next day">
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
        {board.date !== today ? (
          <ButtonLink variant="ghost" size="sm" href={base}>
            Today
          </ButtonLink>
        ) : null}
      </div>

      <SectionCard title={`Waiting for a date or a team (${board.unscheduled.length})`}>
        {board.unscheduled.length ? (
          <ul className="divide-y">
            {board.unscheduled.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <Link href={`/business/${b.slug}/bookings/jobs/${j.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    {j.number} · {j.title}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {j.clientName} · {j.start ? whenText(b, j.start, j.end) : "No date yet"}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge size="sm" {...jobBadge[j.status]} />
                  <Button size="sm" onClick={() => setJob(j)} disabled={paused(b, j.locationId)}>
                    <TruckIcon aria-hidden />
                    Dispatch
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Every job has a date and a team.</p>
        )}
      </SectionCard>

      <SectionCard title={`Jobs on this day (${board.jobs.length})`}>
        {board.jobs.length ? (
          <ul className="divide-y">
            {board.jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <Link href={`/business/${b.slug}/bookings/jobs/${j.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                    {j.number} · {j.title}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {timeOf(b, j.start!)}–{timeOf(b, j.end!)} · {j.clientName} · {j.staff.length ? j.staff.map((s) => s.name).join(", ") : "Nobody assigned"}
                    {j.resources.length ? ` · ${j.resources.map((r) => r.name).join(", ")}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge size="sm" {...jobBadge[j.status]} />
                  {["scheduled", "dispatched"].includes(j.status) ? (
                    <Button size="sm" variant="outline" onClick={() => setJob(j)} disabled={paused(b, j.locationId)}>
                      Change
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No jobs on this day.</p>
        )}
      </SectionCard>

      <section aria-labelledby="lanes-h" className="space-y-3 rounded-card border bg-card p-4 shadow-card sm:p-6">
        <h2 id="lanes-h" className="font-heading text-lg font-semibold">
          Who and what is busy
        </h2>
        <p className="text-sm text-muted-foreground">{FROM}:00 to {TO}:00. Each bar is a job or booking; the list under each name says the same for screen readers.</p>
        <ul className="space-y-4">
          {board.staff.map((s) => (
            <li key={s.id} className="grid gap-1 sm:grid-cols-[12rem_1fr] sm:items-center">
              <span>
                <span className="block font-medium">{s.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {s.onLeave ? "On leave" : s.busy.length ? `${s.busy.length} job${s.busy.length === 1 ? "" : "s"}` : "Free all day"}
                </span>
              </span>
              {s.onLeave ? <div className="h-9 rounded-control bg-[repeating-linear-gradient(45deg,var(--muted),var(--muted)_6px,transparent_6px,transparent_12px)]" aria-hidden /> : <Lane busy={s.busy} />}
              {s.busy.length ? (
                <ul className="sr-only">
                  {s.busy.map((x) => (
                    <li key={x.start}>
                      {timeOf(b, x.start)} to {timeOf(b, x.end)}: {x.label}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
          {board.resources.map((r) => (
            <li key={r.id} className="grid gap-1 sm:grid-cols-[12rem_1fr] sm:items-center">
              <span>
                <span className="block font-medium">{r.name}</span>
                <span className="block text-xs text-muted-foreground">{r.kind === "vehicle" ? "Van" : "Equipment"}</span>
              </span>
              <Lane busy={r.busy} />
            </li>
          ))}
        </ul>
      </section>

      {job ? (
        <DispatchDialog
          business={b}
          title={`Dispatch ${job.number}`}
          description={`${job.title} for ${job.clientName}. Clashes show straight away.`}
          jobId={job.id}
          locationId={job.locationId}
          initial={{ ...defaultDispatch(b, job.start, job.end), date: job.start ? dateOfIso(b, job.start) : board.date, staffIds: job.staff.map((s) => s.id), resourceIds: job.resources.map((r) => r.id) }}
          people={people(members)}
          resources={resources}
          saveLabel="Save"
          pending={pending}
          errors={errors}
          onClose={() => setJob(null)}
          onSave={async (v) => {
            const r = await run(() => dispatchJobAction(b.id, job.id, v, job.version), { success: v.staffIds.length ? "Job dispatched" : "Job scheduled" });
            if (r) setJob(null);
          }}
        />
      ) : null}
    </div>
  );
}

// ---- Service requests ---------------------------------------------------------------------------------------------------------

export function RequestsScreen({ business: b, requests, clients, services, members, resources, creating, presetClient, today }: { business: Business; requests: ServiceRequest[]; clients: BusinessClient[]; services: ServiceItem[]; members: BusinessMember[]; resources: Resource[]; creating: boolean; presetClient?: string; today: string }) {
  const manage = can(b, "bookings.manage");
  const quote = (can(b, "finance.manage") || manage) && (moduleOn(b, "invoicing") || moduleOn(b, "bookings"));
  const router = useRouter();
  const write = useAdminWrite();
  const { run, pending, errors } = write;
  const [status, setStatus] = useState("new");
  const [busy, setBusy] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<ServiceRequest | null>(null);
  const [declining, setDeclining] = useState<ServiceRequest | null>(null);
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(creating && manage);
  const rows = requests.filter((r) => status === "all" || r.status === status);
  const columns: DataColumn<ServiceRequest>[] = [
    { id: "what", header: "Request", cell: (r) => <span className="flex flex-col"><span className="font-medium">{r.number} · {r.serviceName}</span><Link href={`/business/${b.slug}/clients/${r.clientId}`} className="text-sm text-primary underline-offset-4 hover:underline">{r.clientName}</Link></span> },
    { id: "details", header: "Details", cell: (r) => <span className="flex flex-col"><span className="line-clamp-2">{r.details}</span>{r.declineReason ? <span className="text-sm text-muted-foreground">Declined: {r.declineReason}</span> : null}</span> },
    { id: "pref", header: "Wanted", cell: (r) => (r.preferredDate ? `${fmtDate(r.preferredDate, "weekday")}, ${preferredTimeLabel[r.preferredTime].toLowerCase()}` : preferredTimeLabel[r.preferredTime]), hideOnMobile: true },
    { id: "from", header: "From", cell: (r) => <span className="flex flex-col"><span>{r.source === "portal" ? "Customer Portal" : r.by}</span><span className="text-sm text-muted-foreground">{formatInZone(r.createdAt, "datetime", b.timeZone)}</span></span>, hideOnMobile: true },
    { id: "status", header: "Status", cell: (r) => <StatusBadge size="sm" {...requestBadge[r.status]} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (r) => (
        <div className="flex flex-wrap justify-end gap-2">
          {r.jobId ? (
            <ButtonLink size="sm" variant="outline" href={`/business/${b.slug}/bookings/jobs/${r.jobId}`}>
              Open job
            </ButtonLink>
          ) : null}
          {r.quoteId && (can(b, "finance.view") || manage) ? (
            <ButtonLink size="sm" variant="outline" href={`/business/${b.slug}/finance/quotes/${r.quoteId}`}>
              Open quote
            </ButtonLink>
          ) : null}
          {r.status === "new" && quote && !paused(b, r.locationId) ? (
            <SubmitButton
              size="sm"
              variant="outline"
              pending={pending && busy === `q${r.id}`}
              disabled={pending}
              onClick={async () => {
                setBusy(`q${r.id}`);
                const q = await run(() => quoteRequestAction(b.id, r.id, r.version, newKey()), { success: "Draft quote ready", refresh: false });
                setBusy(null);
                if (q) router.push(`/business/${b.slug}/finance/quotes/${q.id}`);
              }}
            >
              Write a quote
            </SubmitButton>
          ) : null}
          {manage && (r.status === "new" || r.status === "quoted") && !paused(b, r.locationId) ? (
            <>
              <Button size="sm" onClick={() => setScheduling(r)}>
                Schedule
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeclining(r)}>
                Decline
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];
  const svc = (r: ServiceRequest) => services.find((s) => s.id === r.serviceId);
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "new", label: "New" }, { value: "quoted", label: "Quoted" }, { value: "scheduled", label: "Scheduled" }, { value: "declined", label: "Declined" }, { value: "all", label: "All" }]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setOpen(true)} disabled={!clients.length}>
            <PlusIcon aria-hidden />
            New request
          </Button>
        ) : null}
      </Toolbar>
      <p className="text-sm text-muted-foreground">Clients ask for work in their portal, or you log a request for them. Answer with a quote, or schedule it straight away.</p>
      <DataTable columns={columns} rows={rows} getRowId={(r) => r.id} caption="Service requests" empty={<EmptyState icon={ClipboardListIcon} title={requests.length ? "No requests here" : "No service requests yet"} description={requests.length ? "Try another status." : "Requests from clients and your team show here."} />} />
      {scheduling ? (
        <DispatchDialog
          business={b}
          title={`Schedule ${scheduling.number}`}
          description={`${scheduling.serviceName} for ${scheduling.clientName}. A job and a booking are created.`}
          locationId={scheduling.locationId}
          initial={{ ...defaultDispatch(b, undefined, undefined, svc(scheduling)?.minutes ?? 120), date: scheduling.preferredDate ?? today, startTime: scheduling.preferredTime === "afternoon" ? "13:00" : "09:00" }}
          people={people(members)}
          resources={resources}
          saveLabel="Create job"
          pending={pending}
          errors={errors}
          onClose={() => setScheduling(null)}
          onSave={async (v) => {
            const j = await run(() => scheduleRequestAction(b.id, scheduling.id, v, scheduling.version, newKey()), { success: "Job created", refresh: false });
            if (j) router.push(`/business/${b.slug}/bookings/jobs/${j.id}`);
          }}
        />
      ) : null}
      {declining ? (
        <ResponsiveDialog
          open
          onOpenChange={(o) => !o && setDeclining(null)}
          title={`Decline ${declining.number}?`}
          description="The client sees your reason in their portal."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => declineRequestAction(b.id, declining.id, reason, declining.version), { success: "Request declined" });
                if (r) {
                  setDeclining(null);
                  setReason("");
                }
              }}
            >
              Decline request
            </SubmitButton>
          }
        >
          <TextArea id="dr-reason" label="Reason" value={reason} onChange={setReason} error={errors.reason} maxLength={500} />
        </ResponsiveDialog>
      ) : null}
      {open ? <RequestDialog business={b} clients={clients} services={services} presetClient={presetClient} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/** Staff log a request for a client; the Customer Portal uses its own page. */
function RequestDialog({ business: b, clients, services, presetClient, onClose }: { business: Business; clients: BusinessClient[]; services: ServiceItem[]; presetClient?: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const live = clients.filter((c) => c.status !== "inactive" && !paused(b, c.locationId));
  const [f, setF] = useState({ clientId: presetClient && live.some((c) => c.id === presetClient) ? presetClient : (live[0]?.id ?? ""), serviceId: services.find((s) => s.active)?.id ?? "", preferredDate: "", preferredTime: "any", details: "" });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New service request"
      description="Log what the client asked for. Quote it or schedule it next."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const r = await run(() => createRequestAction(b.id, { ...f, preferredDate: f.preferredDate || undefined }, key), { success: "Request logged" });
            if (r) onClose();
          }}
        >
          Save request
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="rq-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={live.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} />
        <SelectInput id="rq-svc" label="Service" value={f.serviceId} onChange={(serviceId) => setF({ ...f, serviceId })} options={services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} error={errors.serviceId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput id="rq-date" label="Preferred date (optional)" value={f.preferredDate} onChange={(preferredDate) => setF({ ...f, preferredDate })} error={errors.preferredDate} />
          <SelectInput id="rq-time" label="Time of day" value={f.preferredTime} onChange={(preferredTime) => setF({ ...f, preferredTime })} options={(["any", "morning", "afternoon"] as const).map((t) => ({ value: t, label: preferredTimeLabel[t] }))} />
        </div>
        <TextArea id="rq-details" label="What they need" value={f.details} onChange={(details) => setF({ ...f, details })} error={errors.details} maxLength={1000} />
      </div>
    </ResponsiveDialog>
  );
}

// ---- Contracts -----------------------------------------------------------------------------------------------------------------

export function ContractsScreen({ business: b, contracts, clients, services, members, today }: { business: Business; contracts: RecurringContract[]; clients: BusinessClient[]; services: ServiceItem[]; members: BusinessMember[]; today: string }) {
  const manage = can(b, "bookings.manage");
  const { run, pending } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const set = async (c: RecurringContract, s: RecurringContract["status"]) => {
    setBusy(c.id + s);
    await run(() => setContractStatusAction(b.id, c.id, s, c.version), { success: s === "active" ? "Contract resumed" : s === "paused" ? "Contract paused" : "Contract ended" });
    setBusy(null);
  };
  return (
    <div className="space-y-4">
      <Toolbar>
        <p className="text-sm text-muted-foreground">Repeat work for a client. Each visit becomes a job two weeks ahead, dispatched to the person named.</p>
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setOpen(true)} disabled={!clients.length || !services.some((s) => s.active)}>
            <RepeatIcon aria-hidden />
            New contract
          </Button>
        ) : null}
      </Toolbar>
      {contracts.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {contracts.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span>
                  <span className="block font-heading font-semibold">
                    {c.number} · {c.serviceName}
                  </span>
                  <Link href={`/business/${b.slug}/clients/${c.clientId}`} className="text-sm text-primary underline-offset-4 hover:underline">
                    {c.clientName}
                  </Link>
                </span>
                <StatusBadge size="sm" {...contractBadge[c.status]} />
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-muted-foreground">Repeats</dt><dd>{repeatLabel(c.repeat)} at {c.startTime}</dd></div>
                <div><dt className="text-muted-foreground">Who</dt><dd>{c.staff?.name ?? "Assign each visit"}</dd></div>
                <div><dt className="text-muted-foreground">Per visit</dt><dd><MoneyText value={c.pricePerVisit} /></dd></div>
                <div><dt className="text-muted-foreground">Visits done</dt><dd className="tabular">{c.visitsDone}</dd></div>
                <div className="col-span-2"><dt className="text-muted-foreground">Runs</dt><dd>From {fmtDate(c.startOn, "dayMonth")}{c.endOn ? ` to ${fmtDate(c.endOn, "dayMonth")}` : ", no end date"}</dd></div>
              </dl>
              {c.upcoming.length ? (
                <div>
                  <p className="text-sm font-medium">Next visits</p>
                  <ul className="mt-1 flex flex-wrap gap-2">
                    {c.upcoming.map((u) => (
                      <li key={u.date}>
                        {u.jobId ? (
                          <Link href={`/business/${b.slug}/bookings/jobs/${u.jobId}`} className="inline-flex min-h-11 items-center rounded-control border px-2 text-sm text-primary underline-offset-4 hover:underline sm:min-h-8">
                            {fmtDate(u.date, "weekday")} · {u.jobNumber}
                          </Link>
                        ) : (
                          <span className="inline-flex min-h-8 items-center rounded-control border px-2 text-sm text-muted-foreground">{fmtDate(u.date, "weekday")}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {manage && c.status !== "ended" && !paused(b, c.locationId) ? (
                <div className="mt-auto flex flex-wrap gap-2">
                  {c.status === "active" ? (
                    <SubmitButton size="sm" variant="outline" pending={pending && busy === `${c.id}paused`} disabled={pending} onClick={() => set(c, "paused")}>
                      Pause
                    </SubmitButton>
                  ) : (
                    <SubmitButton size="sm" variant="outline" pending={pending && busy === `${c.id}active`} disabled={pending} onClick={() => set(c, "active")}>
                      Resume
                    </SubmitButton>
                  )}
                  <ConfirmDialog
                    trigger={<Button size="sm" variant="ghost">End contract</Button>}
                    title={`End ${c.number}?`}
                    description="No new visits are created after today. Jobs already created stay; cancel them one by one if needed."
                    confirmLabel="End contract"
                    tone="destructive"
                    onConfirm={async () => Boolean(await run(() => setContractStatusAction(b.id, c.id, "ended", c.version), { success: "Contract ended" }))}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={RepeatIcon} title="No contracts yet" description="Set up weekly or monthly work for a client and the visits plan themselves." />
      )}
      {open ? <ContractDialog business={b} clients={clients} services={services} members={members} today={today} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function ContractDialog({ business: b, clients, services, members, today, onClose }: { business: Business; clients: BusinessClient[]; services: ServiceItem[]; members: BusinessMember[]; today: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const live = clients.filter((c) => c.status !== "inactive" && !paused(b, c.locationId));
  const active = services.filter((s) => s.active);
  const [f, setF] = useState({ clientId: live[0]?.id ?? "", serviceId: active[0]?.id ?? "", every: "week", weekdays: [1] as number[], dayOfMonth: "1", startTime: "09:00", startOn: today, endOn: "", staffId: "", price: active[0] ? fromMinor(active[0].price.amountMinor) : "" });
  const [priceError, setPriceError] = useState<string>();
  const loc = clients.find((c) => c.id === f.clientId)?.locationId;
  const staff = people(members).filter((p) => !loc || p.locationIds.includes(loc));
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New recurring contract"
      description="Each visit becomes a job two weeks ahead."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const p = toMinor(f.price);
            if (p === null) return setPriceError("Enter a price like 250 or 250.50.");
            setPriceError(undefined);
            const r = await run(() => createContractAction(b.id, { clientId: f.clientId, serviceId: f.serviceId, repeat: f.every === "week" ? { every: "week", weekdays: f.weekdays } : { every: "month", dayOfMonth: Number(f.dayOfMonth) }, startTime: f.startTime, startOn: f.startOn, endOn: f.endOn || undefined, staffId: f.staffId, pricePerVisitMinor: p }, key), { success: "Contract started" });
            if (r) onClose();
          }}
        >
          Start contract
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="ct-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId, staffId: "" })} options={live.map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} />
        <SelectInput
          id="ct-svc"
          label="Service"
          value={f.serviceId}
          onChange={(serviceId) => {
            const s = active.find((x) => x.id === serviceId);
            setF({ ...f, serviceId, price: s ? fromMinor(s.price.amountMinor) : f.price });
          }}
          options={active.map((s) => ({ value: s.id, label: s.name }))}
          error={errors.serviceId}
        />
        <SelectInput id="ct-every" label="Repeats" value={f.every} onChange={(every) => setF({ ...f, every })} options={[{ value: "week", label: "Weekly" }, { value: "month", label: "Monthly" }]} error={errors.every} />
        {f.every === "week" ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">On</legend>
            <div className="flex flex-wrap gap-3">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <span key={d} className="flex items-center gap-2">
                  <Checkbox id={`ct-d-${d}`} checked={f.weekdays.includes(d)} onCheckedChange={(v) => setF({ ...f, weekdays: v ? [...f.weekdays, d] : f.weekdays.filter((x) => x !== d) })} />
                  <Label htmlFor={`ct-d-${d}`} className="font-normal">
                    {WEEKDAYS[d]!.slice(0, 3)}
                  </Label>
                </span>
              ))}
            </div>
            {errors.weekdays ? <p className="mt-1 text-sm text-destructive">{errors.weekdays}</p> : null}
          </fieldset>
        ) : (
          <SelectInput id="ct-dom" label="Day of the month" value={f.dayOfMonth} onChange={(dayOfMonth) => setF({ ...f, dayOfMonth })} options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} error={errors.dayOfMonth} />
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectInput id="ct-time" label="Start time" value={f.startTime} onChange={(startTime) => setF({ ...f, startTime })} options={TIMES} />
          <DateInput id="ct-from" label="First visit from" value={f.startOn} onChange={(startOn) => setF({ ...f, startOn })} error={errors.startOn} />
          <DateInput id="ct-to" label="Ends (optional)" value={f.endOn} onChange={(endOn) => setF({ ...f, endOn })} error={errors.endOn} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput id="ct-staff" label="Who does it" value={f.staffId} onChange={(staffId) => setF({ ...f, staffId })} options={[{ value: "", label: "Assign each visit" }, ...staff.map((p) => ({ value: p.id, label: p.name }))]} error={errors.staffId} />
          <TextInput id="ct-price" label={`Price per visit (${b.currency})`} value={f.price} onChange={(price) => setF({ ...f, price })} error={priceError ?? errors.pricePerVisitMinor} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Services ------------------------------------------------------------------------------------------------------------------

export function ServicesScreen({ business: b, services, forms }: { business: Business; services: ServiceItem[]; forms: DigitalForm[] }) {
  const manage = can(b, "bookings.manage");
  const [editing, setEditing] = useState<ServiceItem | "new" | null>(null);
  const [show, setShow] = useState("active");
  const rows = services.filter((s) => show === "all" || s.active);
  const columns: DataColumn<ServiceItem>[] = [
    { id: "name", header: "Service", sortable: true, sortValue: (s) => s.name, cell: (s) => <span className="flex flex-col"><span className="font-medium">{s.name}</span>{s.description ? <span className="text-sm text-muted-foreground">{s.description}</span> : null}</span> },
    { id: "cat", header: "Category", sortable: true, sortValue: (s) => s.category, cell: (s) => s.category, hideOnMobile: true },
    { id: "len", header: "Length", align: "end", cell: (s) => hoursLabel(s.minutes) },
    { id: "price", header: "Price", align: "end", sortable: true, sortValue: (s) => s.price.amountMinor, cell: (s) => <span className="flex flex-col items-end"><MoneyText value={s.price} /><span className="text-xs text-muted-foreground">+ {bpsLabel(s.taxRateBps)} tax</span></span> },
    { id: "forms", header: "Forms", cell: (s) => (s.formIds.length ? s.formIds.map((id) => forms.find((f) => f.id === id)?.name).filter(Boolean).join(", ") : <span className="text-muted-foreground">None</span>), hideOnMobile: true },
    { id: "status", header: "Status", cell: (s) => (s.active ? <StatusBadge size="sm" status="active" label="Offered" /> : <StatusBadge size="sm" status="inactive" label="Not offered" />) },
    ...(manage
      ? [
          {
            id: "edit",
            header: <span className="sr-only">Edit</span>,
            align: "end" as const,
            cell: (s: ServiceItem) => (
              <Button size="sm" variant="ghost" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                <PencilIcon aria-hidden />
                Edit
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Show" value={show} onChange={setShow} options={[{ value: "active", label: "Offered" }, { value: "all", label: "All, including retired" }]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden />
            Add service
          </Button>
        ) : null}
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(s) => s.id} sortMode="client" caption="Service catalogue" empty={<EmptyState icon={WrenchIcon} title={services.length ? "Nothing offered right now" : "No services yet"} description={services.length ? "Show all to see retired ones." : "Add what you sell, with a length and a price. Quotes and bookings use them."} />} />
      {editing ? <ServiceDialog business={b} service={editing === "new" ? null : editing} forms={forms} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function ServiceDialog({ business: b, service: s, forms, onClose }: { business: Business; service: ServiceItem | null; forms: DigitalForm[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: s?.name ?? "", description: s?.description ?? "", category: s?.category ?? "", minutes: String(s?.minutes ?? 60), price: s ? fromMinor(s.price.amountMinor) : "", tax: s ? String(s.taxRateBps / 100) : b.currency === "AED" ? "5" : "0", formIds: s?.formIds ?? [], active: s?.active ?? true });
  const [local, setLocal] = useState<Record<string, string>>({});
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={s ? `Edit ${s.name}` : "Add a service"}
      description="Prices are before tax. Changing a price doesn't change quotes or invoices already written."
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const priceMinor = toMinor(f.price);
            const taxRateBps = toBps(f.tax);
            const e: Record<string, string> = {};
            if (priceMinor === null) e.price = "Enter a price like 250 or 250.50.";
            if (taxRateBps === null) e.tax = "Enter a tax rate from 0 to 50.";
            setLocal(e);
            if (Object.keys(e).length) return;
            const input = { name: f.name, description: f.description || undefined, category: f.category, minutes: Number(f.minutes), priceMinor: priceMinor!, taxRateBps: taxRateBps!, formIds: f.formIds, active: f.active };
            const r = s ? await run(() => updateServiceAction(b.id, s.id, input, s.version), { success: "Service saved" }) : await run(() => createServiceAction(b.id, input, key), { success: `${f.name || "Service"} added` });
            if (r) onClose();
          }}
        >
          {s ? "Save" : "Add service"}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="sv-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
          <TextInput id="sv-cat" label="Category" value={f.category} onChange={(category) => setF({ ...f, category })} error={errors.category} maxLength={40} placeholder="Commercial" />
        </div>
        <TextArea id="sv-desc" label="Description (optional)" value={f.description} onChange={(description) => setF({ ...f, description })} maxLength={300} rows={2} />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectInput id="sv-len" label="Usual length" value={f.minutes} onChange={(minutes) => setF({ ...f, minutes })} options={["15", "30", "45", "60", "90", "120", "180", "240", "300", "360", "480", "600", "720"].map((m) => ({ value: m, label: hoursLabel(Number(m)) }))} error={errors.minutes} />
          <TextInput id="sv-price" label={`Price (${b.currency})`} value={f.price} onChange={(price) => setF({ ...f, price })} error={local.price ?? errors.priceMinor} />
          <TextInput id="sv-tax" label="Tax %" value={f.tax} onChange={(tax) => setF({ ...f, tax })} error={local.tax ?? errors.taxRateBps} />
        </div>
        {forms.length ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Forms on every job for this service</legend>
            <ul className="space-y-2">
              {forms.filter((x) => x.active).map((x) => (
                <li key={x.id} className="flex items-center gap-2">
                  <Checkbox id={`sv-f-${x.id}`} checked={f.formIds.includes(x.id)} onCheckedChange={(v) => setF({ ...f, formIds: v ? [...f.formIds, x.id] : f.formIds.filter((y) => y !== x.id) })} />
                  <Label htmlFor={`sv-f-${x.id}`} className="font-normal">
                    {x.name} <span className="text-muted-foreground">· {x.attachTo === "check_in" ? "at check-in" : x.audience === "customer" ? "customer sign-off" : "team"}</span>
                  </Label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : null}
        <div className="flex items-center justify-between gap-4 rounded-control border p-3">
          <Label htmlFor="sv-active" className="flex flex-col items-start gap-0.5">
            <span className="font-medium">Offered</span>
            <span className="text-sm font-normal text-muted-foreground">Retired services stay on old jobs and invoices but can&rsquo;t be booked.</span>
          </Label>
          <Switch id="sv-active" checked={f.active} onCheckedChange={(active) => setF({ ...f, active })} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Forms builder -----------------------------------------------------------------------------------------------------------

type FieldDraft = Omit<FormField, "id"> & { key: string; optionsText: string };
let fieldSeq = 0;
const blankField = (): FieldDraft => ({ key: `f${++fieldSeq}`, label: "", kind: "yes_no", required: true, optionsText: "", help: "" });

export function FormsScreen({ business: b, forms, services }: { business: Business; forms: DigitalForm[]; services: ServiceItem[] }) {
  const [editing, setEditing] = useState<DigitalForm | "new" | null>(null);
  return (
    <div className="space-y-4">
      <Toolbar>
        <p className="text-sm text-muted-foreground">Build short checklists and sign-offs. Attach them to services and they appear on every job, or at check-in.</p>
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden />
          New form
        </Button>
      </Toolbar>
      {forms.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {forms.map((f) => (
            <li key={f.id} className="flex flex-col gap-2 rounded-card border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="font-heading font-semibold">{f.name}</span>
                {f.active ? <StatusBadge size="sm" status="active" label="In use" /> : <StatusBadge size="sm" status="inactive" label="Off" />}
              </div>
              {f.description ? <p className="text-sm text-muted-foreground">{f.description}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{f.attachTo === "check_in" ? "At check-in" : "On the job"}</Badge>
                <Badge variant="outline">{f.audience === "customer" ? "Customer fills in" : "Team fills in"}</Badge>
                <Badge variant="outline">
                  {f.fields.length} question{f.fields.length === 1 ? "" : "s"}
                </Badge>
              </div>
              <p className="text-sm">
                {f.serviceIds.length ? `On: ${f.serviceIds.map((id) => services.find((s) => s.id === id)?.name).filter(Boolean).join(", ")}` : "Not attached to a service yet."}
              </p>
              <p className="text-sm text-muted-foreground">
                {f.responses} response{f.responses === 1 ? "" : "s"}
              </p>
              <Button size="sm" variant="outline" className="mt-auto self-start" onClick={() => setEditing(f)}>
                <PencilIcon aria-hidden />
                Edit
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={FileTextIcon} title="No forms yet" description="A safety check at the door, or a customer sign-off when the job is done." action={<Button onClick={() => setEditing("new")}>New form</Button>} />
      )}
      {editing ? <FormBuilder business={b} form={editing === "new" ? null : editing} services={services} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function FormBuilder({ business: b, form, services, onClose }: { business: Business; form: DigitalForm | null; services: ServiceItem[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: form?.name ?? "", description: form?.description ?? "", attachTo: form?.attachTo ?? "job", audience: form?.audience ?? "staff", serviceIds: form?.serviceIds ?? [], active: form?.active ?? true });
  const [fields, setFields] = useState<FieldDraft[]>(form ? form.fields.map((x) => ({ ...x, key: `f${++fieldSeq}`, optionsText: (x.options ?? []).join("\n"), help: x.help ?? "" })) : [blankField()]);
  const [preview, setPreview] = useState<Answers>({});
  const setField = (k: string, patch: Partial<FieldDraft>) => setFields(fields.map((x) => (x.key === k ? { ...x, ...patch } : x)));
  const moveField = (i: number, d: -1 | 1) => {
    const next = [...fields];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    setFields(next);
  };
  const clean = fields.map((x) => ({ label: x.label, kind: x.kind, required: x.required, options: x.kind === "choice" ? x.optionsText.split("\n").map((o) => o.trim()).filter(Boolean) : undefined, help: x.help || undefined }));
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={form ? `Edit ${form.name}` : "New form"}
      description={form?.responses ? "Earlier answers are kept. Questions keep their place, so reorder with care." : "Keep it short: people fill it in on their phone at the site."}
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const input = { ...f, description: f.description || undefined, audience: f.attachTo === "check_in" ? ("staff" as const) : f.audience, fields: clean };
            const r = form ? await run(() => updateFormAction(b.id, form.id, input, form.version), { success: "Form saved" }) : await run(() => createFormAction(b.id, input, key), { success: "Form created" });
            if (r) onClose();
          }}
        >
          {form ? "Save form" : "Create form"}
        </SubmitButton>
      }
    >
      <div className="space-y-5">
        <TextInput id="fb-name" label="Form name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <TextInput id="fb-desc" label="What it's for (optional)" value={f.description} onChange={(description) => setF({ ...f, description })} maxLength={300} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput id="fb-when" label="When it's filled in" value={f.attachTo} onChange={(attachTo) => setF({ ...f, attachTo: attachTo as "job" | "check_in" })} options={[{ value: "job", label: "On the job, before completing" }, { value: "check_in", label: "At check-in at the site" }]} />
          <SelectInput id="fb-who" label="Who fills it in" value={f.attachTo === "check_in" ? "staff" : f.audience} onChange={(audience) => setF({ ...f, audience: audience as "staff" | "customer" })} options={[{ value: "staff", label: "The team" }, ...(f.attachTo === "check_in" ? [] : [{ value: "customer", label: "The customer, in their portal" }])]} />
        </div>
        <fieldset className="space-y-3">
          <legend className="mb-1 font-medium">Questions</legend>
          {errors.fields ? <p className="text-sm text-destructive">{errors.fields}</p> : null}
          {fields.map((x, i) => (
            <div key={x.key} className="space-y-3 rounded-control border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-muted-foreground">Question {i + 1}</span>
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => moveField(i, -1)} aria-label={`Move question ${i + 1} up`}>
                    <ArrowUpIcon aria-hidden />
                  </Button>
                  <Button size="sm" variant="ghost" disabled={i === fields.length - 1} onClick={() => moveField(i, 1)} aria-label={`Move question ${i + 1} down`}>
                    <ArrowDownIcon aria-hidden />
                  </Button>
                  <Button size="sm" variant="ghost" disabled={fields.length === 1} onClick={() => setFields(fields.filter((y) => y.key !== x.key))} aria-label={`Remove question ${i + 1}`}>
                    <Trash2Icon aria-hidden />
                  </Button>
                </span>
              </div>
              <TextInput id={`fb-l-${x.key}`} label="Question" value={x.label} onChange={(label) => setField(x.key, { label })} maxLength={200} />
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <SelectInput id={`fb-k-${x.key}`} label="Answer type" value={x.kind} onChange={(kind) => setField(x.key, { kind: kind as FormField["kind"] })} options={(Object.keys(fieldKindLabel) as (keyof typeof fieldKindLabel)[]).map((k) => ({ value: k, label: fieldKindLabel[k] }))} />
                <span className="flex min-h-11 items-center gap-2">
                  <Checkbox id={`fb-r-${x.key}`} checked={x.required} onCheckedChange={(v) => setField(x.key, { required: Boolean(v) })} />
                  <Label htmlFor={`fb-r-${x.key}`} className="font-normal">
                    Required
                  </Label>
                </span>
              </div>
              {x.kind === "choice" ? <TextArea id={`fb-o-${x.key}`} label="Options, one per line" value={x.optionsText} onChange={(optionsText) => setField(x.key, { optionsText })} rows={3} /> : null}
            </div>
          ))}
          <Button variant="outline" onClick={() => setFields([...fields, blankField()])} disabled={fields.length >= 30}>
            <PlusIcon aria-hidden />
            Add a question
          </Button>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-medium">Attach to services</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {services.filter((s) => s.active).map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                <Checkbox id={`fb-s-${s.id}`} checked={f.serviceIds.includes(s.id)} onCheckedChange={(v) => setF({ ...f, serviceIds: v ? [...f.serviceIds, s.id] : f.serviceIds.filter((y) => y !== s.id) })} />
                <Label htmlFor={`fb-s-${s.id}`} className="font-normal">
                  {s.name}
                </Label>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-muted-foreground">New jobs for these services get the form. Existing jobs keep the forms they had.</p>
        </fieldset>
        <div className="flex items-center justify-between gap-4 rounded-control border p-3">
          <Label htmlFor="fb-active" className="font-medium">
            In use
          </Label>
          <Switch id="fb-active" checked={f.active} onCheckedChange={(active) => setF({ ...f, active })} />
        </div>
        <details className="rounded-control border p-3">
          <summary className="cursor-pointer font-medium">Preview</summary>
          <div className="mt-3">
            <FormFields idPrefix="fb-prev" fields={clean.filter((x) => x.label.trim()).map((x, i) => ({ ...x, id: `p${i}` }))} value={preview} onChange={setPreview} errors={{}} />
          </div>
        </details>
      </div>
    </ResponsiveDialog>
  );
}
