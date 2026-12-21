"use client";

// Transportation workflow (M4 Batch 5). CampConnect bus duty keeps enrolment, manifests, volunteer duties and
// notifications; a linked BusinessConnect provider runs drivers, vehicles, maintenance, shifts and invoices. The provider
// sees only the minimum for its routes: stops, pickup times and rider counts. Children's names, ages, grades and
// guardians stay behind CampConnect's enhanced access controls.

import Link from "next/link";
import { useState } from "react";
import { BusIcon, LockIcon, TruckIcon, WrenchIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DateInput, SelectInput, TextArea, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { TRANSPORT_SCOPES } from "@/lib/api/domains/connect/rules";
import type { TransportLink, TransportView, Vehicle } from "@/lib/api/domains/connect/types";
import { formatMoney } from "@/lib/format/money";
import { assignTransportAction, linkTransportAction, logMaintenanceAction } from "../actions";
import { grantBadge, scopeLabel, vehicleBadge } from "../labels";

function Stops({ l }: { l: TransportLink }) {
  if (!l.stops.length) return <p className="text-sm text-muted-foreground">Route details are no longer shared.</p>;
  return (
    <ol className="space-y-1 text-sm">
      {l.stops.map((s) => (
        <li key={s.name} className="flex justify-between gap-3">
          <span>{s.time} · {s.name}</span>
          <span className="text-muted-foreground">{s.riders} rider{s.riders === 1 ? "" : "s"}</span>
        </li>
      ))}
    </ol>
  );
}

function Invoices({ l }: { l: TransportLink }) {
  if (!l.invoices.length) return <p className="text-sm text-muted-foreground">No invoices yet.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {l.invoices.map((i) => (
        <li key={i.number} className="flex flex-wrap items-center justify-between gap-2">
          <span>{i.number} · {i.period}</span>
          <span className="flex items-center gap-2">{formatMoney(i.amount)}<StatusBadge status={i.status} size="sm" /></span>
        </li>
      ))}
    </ul>
  );
}

// ---- Camp side -----------------------------------------------------------------------------------------------------------------

export function CampTransport({ campId, base, data }: { campId: string; base: string; data: TransportView }) {
  return (
    <div className="space-y-6">
      <Alert>
        <LockIcon aria-hidden />
        <AlertTitle>Children&rsquo;s details stay in CampConnect</AlertTitle>
        <AlertDescription>Providers see stops, pickup times and how many riders board at each stop. Names, ages, grades and guardians stay on the <Link href={`${base}/manifest`} className="text-primary underline-offset-4 hover:underline">manifest</Link>, for bus personnel only.</AlertDescription>
      </Alert>
      {data.links.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {data.links.map((l) => (
            <li key={l.id}>
              <SectionCard title={`${l.route.name} · ${l.provider.name}`} action={<StatusBadge status={grantBadge[l.grant.status].status} label={grantBadge[l.grant.status].label} size="sm" />}>
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">{l.route.days} · first pickup {l.route.am}, last drop-off {l.route.pm}</p>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-muted-foreground">Driver</dt><dd>{l.driver?.name ?? "Not assigned yet"}</dd></div>
                    <div><dt className="text-muted-foreground">Vehicle</dt><dd>{l.vehicle ? `${l.vehicle.name} (${l.vehicle.plate})` : "Not assigned yet"}</dd></div>
                  </dl>
                  <div>
                    <h3 className="mb-1 text-sm font-semibold">Shared with the provider</h3>
                    <Stops l={l} />
                  </div>
                  <div>
                    <h3 className="mb-1 text-sm font-semibold">Invoices</h3>
                    <Invoices l={l} />
                  </div>
                </div>
              </SectionCard>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={BusIcon} title="No transport provider linked" description="Link a route to a BusinessConnect transport provider. Bus duty, manifests and volunteers stay as they are." />
      )}
      {data.canManage && data.routes.length ? <LinkRoute campId={campId} data={data} /> : null}
    </div>
  );
}

function LinkRoute({ campId, data }: { campId: string; data: TransportView }) {
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [key] = useState(newKey);
  const [f, setF] = useState({ routeId: data.routes[0]?.id ?? "", providerSlug: data.providers[0]?.slug ?? "", consent: false });
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!data.providers.length} className="min-h-11">
        Link a route to a provider
      </Button>
      {!data.providers.length ? <p className="text-sm text-muted-foreground">No transport providers are listed for your camp yet.</p> : null}
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Link a route"
        description="The provider gets only what's listed below, for this route, until you revoke it."
        footer={
          <SubmitButton pending={pending} disabledReason={f.consent ? undefined : "Tick the box to confirm."} onClick={() => run(() => linkTransportAction({ campId, key, ...f }), { success: "Route linked", onDone: () => setOpen(false) })}>
            Link route
          </SubmitButton>
        }
      >
        <div className="space-y-4">
          <SelectInput id="tl-route" label="Route" value={f.routeId} onChange={(routeId) => setF({ ...f, routeId })} options={data.routes.map((r) => ({ value: r.id, label: r.name }))} error={errors.routeId} />
          <SelectInput id="tl-prov" label="Provider" value={f.providerSlug} onChange={(providerSlug) => setF({ ...f, providerSlug })} options={data.providers.map((p) => ({ value: p.slug, label: p.name }))} error={errors.providerSlug} />
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {TRANSPORT_SCOPES.map((s) => (
              <li key={s}>{scopeLabel[s]}</li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">Never shared: children&rsquo;s names, ages, grades, photos or guardians.</p>
          <div className="flex items-start gap-2">
            <Checkbox id="tl-consent" checked={f.consent} onCheckedChange={(c) => setF({ ...f, consent: c === true })} />
            <Label htmlFor="tl-consent" className="leading-snug">I agree to share this route information with the provider.</Label>
          </div>
          {errors.consent ? <p className="text-sm text-destructive" role="alert">{errors.consent}</p> : null}
        </div>
      </ResponsiveDialog>
    </>
  );
}

// ---- Provider side ----------------------------------------------------------------------------------------------------------

export function ProviderTransport({ businessId, base, data }: { businessId: string; base: string; data: TransportView }) {
  const [assigning, setAssigning] = useState<TransportLink | null>(null);
  const [servicing, setServicing] = useState<Vehicle | null>(null);
  const due = data.vehicles.filter((v) => v.status !== "ok").length;
  const columns: DataColumn<Vehicle>[] = [
    { id: "name", header: "Vehicle", cell: (v) => <span className="font-medium">{v.name}<span className="block text-xs text-muted-foreground">{v.plate} · {v.seats} seats</span></span>, sortable: true, sortValue: (v) => v.name },
    { id: "status", header: "Status", cell: (v) => <StatusBadge status={vehicleBadge[v.status].status} label={vehicleBadge[v.status].label} size="sm" /> },
    { id: "last", header: "Last service", cell: (v) => fmtDate(v.lastService), hideOnMobile: true },
    { id: "next", header: "Next service", cell: (v) => fmtDate(v.nextService), sortable: true, sortValue: (v) => v.nextService },
    { id: "log", header: "Latest", cell: (v) => <span className="text-sm">{v.log[0] ? `${v.log[0].kind}: ${v.log[0].note}` : "—"}</span>, hideOnMobile: true },
    { id: "act", header: <span className="sr-only">Actions</span>, align: "end", cell: (v) => (data.canManage ? <Button size="sm" variant="outline" onClick={() => setServicing(v)} className="min-h-11">Log work</Button> : null) },
  ];
  return (
    <div className="space-y-6">
      <StatGroup
        label="Transport"
        stats={[
          { label: "Linked routes", value: data.links.length, href: base },
          { label: "Drivers", value: data.drivers.length, href: `${base}#drivers` },
          { label: "Vehicles needing work", value: due, href: `${base}#fleet` },
        ]}
      />
      {data.links.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {data.links.map((l) => (
            <li key={l.id}>
              <SectionCard title={`${l.route.name} · ${l.camp.name}`} action={<StatusBadge status={grantBadge[l.grant.status].status} label={grantBadge[l.grant.status].label} size="sm" />}>
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">{l.route.days} · first pickup {l.route.am}, last drop-off {l.route.pm}</p>
                  <Stops l={l} />
                  <p className="flex items-start gap-2 text-xs text-muted-foreground"><LockIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />Rider counts only. The camp keeps children&rsquo;s details; bus personnel see the manifest in CampConnect.</p>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-muted-foreground">Driver</dt><dd>{l.driver?.name ?? "Not assigned"}</dd></div>
                    <div><dt className="text-muted-foreground">Vehicle</dt><dd>{l.vehicle ? `${l.vehicle.name} (${l.vehicle.plate})` : "Not assigned"}</dd></div>
                  </dl>
                  {data.canManage && l.grant.status === "active" ? (
                    <Button variant="outline" onClick={() => setAssigning(l)} className="min-h-11">Assign driver and vehicle</Button>
                  ) : null}
                  <div>
                    <h3 className="mb-1 text-sm font-semibold">Invoices</h3>
                    <Invoices l={l} />
                  </div>
                </div>
              </SectionCard>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={BusIcon} title="No routes linked" description="When a camp links a bus route to you, its stops, times and rider counts show here." />
      )}
      <section id="drivers">
        <SectionCard title="Drivers">
          {data.drivers.length ? (
            <ul className="grid gap-2 sm:grid-cols-3">
              {data.drivers.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 rounded-control border p-3 text-sm">
                  {d.name}
                  {d.onShiftToday ? <StatusBadge status="active" label="On a route today" size="sm" /> : <StatusBadge status="not_scheduled" size="sm" />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Add team members with the job title Driver.</p>
          )}
          <p className="mt-3 text-sm text-muted-foreground">Shifts and timesheets are in <Link href={base.replace(/\/transport$/, "/schedule")} className="text-primary underline-offset-4 hover:underline">Schedule</Link>.</p>
        </SectionCard>
      </section>
      <section id="fleet" className="space-y-3">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold"><TruckIcon aria-hidden className="size-5 text-muted-foreground" />Vehicles and maintenance</h2>
        <DataTable
          columns={columns}
          rows={data.vehicles}
          getRowId={(v) => v.id}
          sortMode="client"
          caption="Vehicles"
          mobileRow={(v) => (
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium">{v.name}<span className="block text-xs text-muted-foreground">{v.plate}</span></span>
                <StatusBadge status={vehicleBadge[v.status].status} label={vehicleBadge[v.status].label} size="sm" />
              </div>
              <p className="text-sm text-muted-foreground">Next service {fmtDate(v.nextService)}</p>
              {data.canManage ? <Button size="sm" variant="outline" onClick={() => setServicing(v)} className="min-h-11">Log work</Button> : null}
            </div>
          )}
          empty={<EmptyState icon={WrenchIcon} title="No vehicles" description="Vehicles appear here with their service dates." />}
        />
      </section>
      {assigning ? <AssignDialog businessId={businessId} link={assigning} data={data} onClose={() => setAssigning(null)} /> : null}
      {servicing ? <ServiceDialog businessId={businessId} vehicle={servicing} onClose={() => setServicing(null)} /> : null}
    </div>
  );
}

function AssignDialog({ businessId, link: l, data, onClose }: { businessId: string; link: TransportLink; data: TransportView; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ driverId: l.driver?.id ?? data.drivers[0]?.id ?? "", vehicleId: l.vehicle?.id ?? data.vehicles.find((v) => v.status !== "off_road")?.id ?? "" });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={`Assign ${l.route.name}`}
      description="The camp sees the driver's name and the vehicle under the grant."
      footer={
        <SubmitButton pending={pending} onClick={() => run(() => assignTransportAction({ businessId, linkId: l.id, ...f, version: l.version }), { success: "Driver and vehicle shared with the camp", onDone: onClose })}>
          Save assignment
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="ta-driver" label="Driver" value={f.driverId} onChange={(driverId) => setF({ ...f, driverId })} options={data.drivers.map((d) => ({ value: d.id, label: d.name }))} error={errors.driverId} />
        <SelectInput id="ta-vehicle" label="Vehicle" value={f.vehicleId} onChange={(vehicleId) => setF({ ...f, vehicleId })} options={data.vehicles.map((v) => ({ value: v.id, label: `${v.name} (${vehicleBadge[v.status].label})` }))} error={errors.vehicleId} />
      </div>
    </ResponsiveDialog>
  );
}

function ServiceDialog({ businessId, vehicle: v, onClose }: { businessId: string; vehicle: Vehicle; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ kind: "Service", note: "", nextService: v.nextService, status: v.status as Vehicle["status"] });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => (o ? null : onClose())}
      title={`Log work on ${v.name}`}
      footer={
        <SubmitButton pending={pending} onClick={() => run(() => logMaintenanceAction({ businessId, vehicleId: v.id, ...f, version: v.version }), { success: "Maintenance logged", onDone: onClose })}>
          Save
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <SelectInput id="vm-kind" label="Kind" value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={["Service", "Repair", "Inspection", "Defect"].map((x) => ({ value: x, label: x }))} />
        <TextArea id="vm-note" label="What was done" value={f.note} onChange={(note) => setF({ ...f, note })} error={errors.note} maxLength={300} />
        <DateInput id="vm-next" label="Next service" value={f.nextService} onChange={(nextService) => setF({ ...f, nextService })} error={errors.nextService} />
        <SelectInput id="vm-status" label="Status" value={f.status} onChange={(status) => setF({ ...f, status: status as Vehicle["status"] })} options={(["ok", "due", "off_road"] as const).map((x) => ({ value: x, label: vehicleBadge[x].label }))} />
        {v.log.length ? (
          <div>
            <h3 className="text-sm font-semibold">Log</h3>
            <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
              {v.log.map((x, i) => (
                <li key={i}>{fmtDate(x.at.slice(0, 10))} · {x.kind}: {x.note} ({x.by})</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
