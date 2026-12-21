"use client";

// Clients and Bookings lists (Business Starter modules; profiles, jobs and money live in CustomerScreens, JobScreens
// and MoneyScreens; tasks and projects in TaskScreens). Lists use DataTable with a phone layout; creating needs
// the role's "manage" permission, and paused locations (over the plan's limit) are read-only.

import Link from "next/link";
import { useState } from "react";
import { CalendarPlusIcon, ContactIcon, DownloadIcon, PlusIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateInput, FilterSelect, SelectInput, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { downloadCsv } from "@/features/households/csv";
import type { Business, BusinessBooking, BusinessClient, BusinessMember } from "@/lib/api/domains/businesses/types";
import { createBookingAction, createClientAction, exportRowsAction, setBookingStatusAction } from "../actions";
import { bookingBadge, can, clientBadge, jobBadge, toMinor } from "../labels";
import { locationName } from "./BusinessBits";

const activeLocations = (b: Business, location: string | null) => b.locations.filter((l) => !l.paused && (!location || l.id === location));
const locOptions = (b: Business, location: string | null) => activeLocations(b, location).map((l) => ({ value: l.id, label: l.name }));

function Exporter({ business: b, kind, label }: { business: Business; kind: "clients" | "bookings"; label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <SubmitButton
      variant="outline"
      pending={busy}
      onClick={async () => {
        setBusy(true);
        const r = await exportRowsAction(b.id, kind);
        setBusy(false);
        if (r.ok) downloadCsv(`${b.slug}-${kind}.csv`, r.data.header, r.data.rows);
      }}
    >
      <DownloadIcon aria-hidden />
      {label}
    </SubmitButton>
  );
}

// ---- Clients -------------------------------------------------------------------------------------------------------

export function ClientsScreen({ business: b, clients, location }: { business: Business; clients: BusinessClient[]; location: string | null }) {
  const manage = can(b, "clients.manage");
  const { run, pending, errors } = useAdminWrite();
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(newKey);
  const first = activeLocations(b, location)[0]?.id ?? "";
  const blank = { name: "", contact: "", email: "", phone: "", address: "", locationId: first, status: "active" };
  const [f, setF] = useState(blank);
  const rows = clients.filter((c) => status === "all" || c.status === status);
  const columns: DataColumn<BusinessClient>[] = [
    {
      id: "name",
      header: "Client",
      sortable: true,
      sortValue: (c) => c.name,
      cell: (c) => (
        <Link href={`/business/${b.slug}/clients/${c.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
          {c.name}
        </Link>
      ),
    },
    { id: "contact", header: "Contact", cell: (c) => <span className="flex flex-col"><span>{c.contact}</span><a href={`mailto:${c.email}`} className="text-sm text-muted-foreground underline-offset-4 hover:underline">{c.email}</a></span> },
    { id: "location", header: "Location", cell: (c) => locationName(b, c.locationId), hideOnMobile: b.locations.length < 2 },
    { id: "bookings", header: "Bookings", align: "end", sortable: true, sortValue: (c) => c.bookings, cell: (c) => <span className="tabular">{c.bookings}</span> },
    ...(can(b, "finance.view") ? [{ id: "lifetime", header: "Paid to date", align: "end" as const, sortable: true, sortValue: (c: BusinessClient) => c.lifetimeMinor, cell: (c: BusinessClient) => <MoneyText value={{ amountMinor: c.lifetimeMinor, currency: b.currency }} /> }] : []),
    ...(can(b, "finance.view") ? [{ id: "owed", header: "Owed", align: "end" as const, sortable: true, sortValue: (c: BusinessClient) => c.balanceMinor, cell: (c: BusinessClient) => (c.balanceMinor ? <MoneyText value={{ amountMinor: c.balanceMinor, currency: b.currency }} /> : <span className="text-muted-foreground">Nothing</span>), hideOnMobile: true }] : []),
    {
      id: "status",
      header: "Status",
      cell: (c) => (
        <span className="flex flex-wrap gap-1">
          <StatusBadge size="sm" {...clientBadge[c.status]} />
          {c.portal ? <Badge variant="outline">Portal</Badge> : null}
          {c.followUps.overdue ? <Badge variant="destructive">Follow-up overdue</Badge> : c.followUps.open ? <Badge variant="outline">{c.followUps.open} follow-up{c.followUps.open === 1 ? "" : "s"}</Badge> : null}
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "All clients" }, { value: "active", label: "Active" }, { value: "lead", label: "Leads" }, { value: "inactive", label: "Inactive" }]} />
        <div className="flex gap-2 sm:ml-auto">
          {clients.length ? <Exporter business={b} kind="clients" label="Export CSV" /> : null}
          {manage ? (
            <Button onClick={() => setOpen(true)} disabled={!first}>
              <PlusIcon aria-hidden />
              Add client
            </Button>
          ) : null}
        </div>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(c) => c.id}
        sortMode="client"
        caption="Clients"
        empty={<EmptyState icon={ContactIcon} title={clients.length ? "No clients match" : "No clients yet"} description={clients.length ? "Try another status." : "Add the people and companies you work for."} action={!clients.length && manage ? <Button onClick={() => setOpen(true)}>Add client</Button> : undefined} />}
      />
      {open ? (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title="Add a client"
          description="You can book visits and send invoices to them."
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => createClientAction(b.id, { ...f, phone: f.phone || undefined, address: f.address || undefined }, key), { success: `${f.name || "Client"} added` });
                if (r) {
                  setOpen(false);
                  setF(blank);
                  setKey(newKey());
                }
              }}
            >
              Add client
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <TextInput id="c-name" label="Client or company name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="c-contact" label="Contact person" value={f.contact} onChange={(contact) => setF({ ...f, contact })} error={errors.contact} maxLength={80} />
              <TextInput id="c-email" type="email" label="Email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput id="c-phone" label="Phone (optional)" value={f.phone} onChange={(phone) => setF({ ...f, phone })} maxLength={30} />
              <SelectInput id="c-status" label="Status" value={f.status} onChange={(s) => setF({ ...f, status: s })} options={[{ value: "active", label: "Active" }, { value: "lead", label: "Lead" }, { value: "inactive", label: "Inactive" }]} />
            </div>
            <TextInput id="c-addr" label="Site address (optional)" value={f.address} onChange={(address) => setF({ ...f, address })} maxLength={200} description="Copied onto jobs as the site address." />
            {b.locations.length > 1 ? <SelectInput id="c-loc" label="Location" value={f.locationId} onChange={(locationId) => setF({ ...f, locationId })} options={locOptions(b, location)} error={errors.locationId} /> : null}
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

// ---- Bookings ------------------------------------------------------------------------------------------------------

/** Half-hour start times, 06:00 to 21:30. */
const TIMES = Array.from({ length: 32 }, (_, i) => { const t = `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`; return { value: t, label: t }; });

type Service = { name: string; minutes: number; price: { amountMinor: number; currency: string } };

export function BookingsScreen({
  business: b,
  bookings,
  services,
  clients,
  members,
  location,
  today,
  creating,
  initialStatus,
}: {
  business: Business;
  bookings: BusinessBooking[];
  services: Service[];
  clients: BusinessClient[];
  members: BusinessMember[];
  location: string | null;
  today: string;
  creating: boolean;
  initialStatus?: string;
}) {
  const manage = can(b, "bookings.manage");
  const { run, pending, errors } = useAdminWrite();
  const [when, setWhen] = useState(initialStatus === "requested" ? "upcoming" : "upcoming");
  const [status, setStatus] = useState(initialStatus ?? "all");
  const [open, setOpen] = useState(creating && manage);
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState<string | null>(null);
  const first = activeLocations(b, location)[0]?.id ?? "";
  const svc0 = services[0];
  const blank = { clientId: "", service: svc0?.name ?? "", locationId: first, date: today, startTime: "09:00", durationMinutes: String(svc0?.minutes ?? 60), staffId: "", price: svc0 ? (svc0.price.amountMinor / 100).toFixed(2) : "" };
  const [f, setF] = useState(blank);
  const [priceError, setPriceError] = useState<string | undefined>();
  const nowIso = new Date().toISOString();
  const rows = bookings.filter((x) => (when === "upcoming" ? x.end >= nowIso : x.end < nowIso) && (status === "all" || x.status === status));
  const sorted = when === "past" ? [...rows].reverse() : rows;
  const staff = members.filter((m) => m.status !== "ended" && m.status !== "invited" && m.role !== "customer" && m.locationIds.includes(f.locationId));
  const setStatusOf = async (x: BusinessBooking, s: BusinessBooking["status"]) => {
    setBusy(x.id);
    await run(() => setBookingStatusAction(b.id, x.id, s, x.version), { success: s === "cancelled" ? "Booking cancelled" : s === "completed" ? "Marked as done" : "Booking confirmed" });
    setBusy(null);
  };
  const columns: DataColumn<BusinessBooking>[] = [
    {
      id: "when",
      header: "When",
      cell: (x) => (
        <span className="flex flex-col">
          <DateText value={x.start} format="date" timeZone={b.timeZone} className="font-medium" />
          <DateText value={x.start} end={x.end} format="timeRange" timeZone={b.timeZone} className="text-sm text-muted-foreground" />
        </span>
      ),
    },
    { id: "client", header: "Client", cell: (x) => x.clientName },
    {
      id: "service",
      header: "Service",
      cell: (x) => (
        <span className="flex flex-col">
          <span>{x.service}</span>
          {x.job ? (
            <Link href={`/business/${b.slug}/bookings/jobs/${x.job.id}`} className="text-sm text-primary underline-offset-4 hover:underline">
              Job {x.job.number} · {jobBadge[x.job.status].label}
            </Link>
          ) : null}
        </span>
      ),
    },
    { id: "staff", header: "Staff", cell: (x) => x.staff?.name ?? <span className="text-muted-foreground">Nobody yet</span> },
    { id: "location", header: "Location", cell: (x) => locationName(b, x.locationId), hideOnMobile: b.locations.length < 2 },
    ...(can(b, "finance.view") || manage ? [{ id: "price", header: "Price", align: "end" as const, cell: (x: BusinessBooking) => <MoneyText value={x.price} />, hideOnMobile: true }] : []),
    { id: "status", header: "Status", cell: (x) => <StatusBadge size="sm" {...bookingBadge[x.status]} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (x) => {
        if (b.locations.find((l) => l.id === x.locationId)?.paused) return <Badge variant="outline">Location paused</Badge>;
        // A visit with a job is run from the job (dispatch, check-in, completion).
        if (x.job)
          return (
            <ButtonLink size="sm" variant="outline" href={`/business/${b.slug}/bookings/jobs/${x.job.id}`}>
              Open job
            </ButtonLink>
          );
        const mine = x.staff?.id === b.viewer.memberId;
        const p = pending && busy === x.id;
        return (
          <div className="flex justify-end gap-2">
            {manage && x.status === "requested" && x.staff ? (
              <SubmitButton size="sm" pending={p} disabled={pending} onClick={() => setStatusOf(x, "confirmed")}>
                Confirm
              </SubmitButton>
            ) : null}
            {(manage || mine) && x.status === "confirmed" && x.start <= nowIso ? (
              <SubmitButton size="sm" pending={p} disabled={pending} onClick={() => setStatusOf(x, "completed")}>
                Done
              </SubmitButton>
            ) : null}
            {manage && (x.status === "requested" || x.status === "confirmed") && x.end >= nowIso ? (
              <SubmitButton size="sm" variant="ghost" pending={p} disabled={pending} onClick={() => setStatusOf(x, "cancelled")}>
                Cancel
              </SubmitButton>
            ) : null}
          </div>
        );
      },
    },
  ];
  const submit = async () => {
    const priceMinor = toMinor(f.price);
    if (priceMinor === null) return setPriceError("Enter a price like 250 or 250.50.");
    setPriceError(undefined);
    const r = await run(() => createBookingAction(b.id, { clientId: f.clientId, service: f.service, locationId: f.locationId, date: f.date, startTime: f.startTime, durationMinutes: Number(f.durationMinutes), staffId: f.staffId || undefined, priceMinor }, key), {
      success: f.staffId ? "Booking confirmed" : "Booking added. Assign someone to confirm it.",
    });
    if (r) {
      setOpen(false);
      setF(blank);
      setKey(newKey());
    }
  };
  return (
    <div className="space-y-4">
      <Toolbar>
        <FilterSelect label="When" value={when} onChange={setWhen} options={[{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past" }]} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, { value: "requested", label: "Requested" }, { value: "confirmed", label: "Confirmed" }, { value: "completed", label: "Done" }, { value: "cancelled", label: "Cancelled" }]} />
        <div className="flex gap-2 sm:ml-auto">
          {bookings.length && (manage || can(b, "finance.view")) ? <Exporter business={b} kind="bookings" label="Export CSV" /> : null}
          {manage ? (
            <Button onClick={() => setOpen(true)} disabled={!first || !clients.length}>
              <CalendarPlusIcon aria-hidden />
              New booking
            </Button>
          ) : null}
        </div>
      </Toolbar>
      {manage && !clients.length ? (
        <p className="text-sm text-muted-foreground">
          Add a client first, then book them in. <Link href={`/business/${b.slug}/clients`} className="font-medium text-primary underline-offset-4 hover:underline">Go to Clients</Link>
        </p>
      ) : null}
      <DataTable
        columns={columns}
        rows={sorted}
        getRowId={(x) => x.id}
        caption="Bookings"
        empty={
          <EmptyState
            icon={CalendarPlusIcon}
            title={bookings.length ? "No bookings match" : manage ? "No bookings yet" : "No jobs assigned to you"}
            description={bookings.length ? "Try upcoming or past, or another status." : manage ? "Book client visits and jobs, and assign someone to each." : "Jobs your manager assigns you show here."}
          />
        }
      />
      {open ? (
        <ResponsiveDialog open onOpenChange={setOpen} title="New booking" description="Assign someone to confirm it straight away, or leave it as a request." footer={<SubmitButton pending={pending} onClick={submit}>Save booking</SubmitButton>}>
          <div className="space-y-4">
            <SelectInput id="bk-client" label="Client" value={f.clientId} onChange={(clientId) => setF({ ...f, clientId })} options={clients.filter((c) => c.status !== "inactive").map((c) => ({ value: c.id, label: c.name }))} error={errors.clientId} />
            <SelectInput
              id="bk-svc"
              label="Service"
              value={f.service}
              onChange={(service) => {
                const s = services.find((x) => x.name === service);
                setF({ ...f, service, durationMinutes: String(s?.minutes ?? f.durationMinutes), price: s ? (s.price.amountMinor / 100).toFixed(2) : f.price });
              }}
              options={services.map((s) => ({ value: s.name, label: s.name }))}
              error={errors.service}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <DateInput id="bk-date" label="Date" value={f.date} onChange={(date) => setF({ ...f, date })} error={errors.date} />
              <SelectInput id="bk-time" label="Start" value={f.startTime} onChange={(startTime) => setF({ ...f, startTime })} options={TIMES} error={errors.startTime} />
              <SelectInput id="bk-len" label="Length" value={f.durationMinutes} onChange={(durationMinutes) => setF({ ...f, durationMinutes })} options={["30", "45", "60", "90", "120", "180", "240"].map((m) => ({ value: m, label: Number(m) < 60 ? `${m} min` : `${Number(m) / 60} h` }))} error={errors.durationMinutes} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {b.locations.length > 1 ? <SelectInput id="bk-loc" label="Location" value={f.locationId} onChange={(locationId) => setF({ ...f, locationId, staffId: "" })} options={locOptions(b, location)} error={errors.locationId} /> : null}
              <SelectInput id="bk-staff" label="Staff" value={f.staffId} onChange={(staffId) => setF({ ...f, staffId })} options={[{ value: "", label: "Assign later" }, ...staff.map((m) => ({ value: m.id, label: m.name }))]} error={errors.staffId} />
            </div>
            <TextInput id="bk-price" label={`Price (${b.currency})`} value={f.price} onChange={(price) => setF({ ...f, price })} error={priceError ?? errors.priceMinor} />
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}
