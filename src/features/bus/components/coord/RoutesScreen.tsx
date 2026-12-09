"use client";

// BUS-12 Routes, stops and vehicles: seats, age-based supervision rules, buses for the term, and a capacity-based
// assignment preview that the coordinator adjusts and confirms. Confirming posts a new roster version per bus changed.

import { ArrowDownIcon, ArrowUpIcon, MapPinIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOnline } from "@/hooks/use-online";
import type { Proposal, Route, Stop, SupervisionRule, TermBus, Vehicle } from "@/lib/api/domains/bus/types";
import { WEEKDAYS } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import {
  confirmProposalAction,
  deleteRouteAction,
  deleteStopAction,
  generateProposalAction,
  moveInProposalAction,
  reorderStopsAction,
  saveRouteAction,
  saveStopAction,
  saveSupervisionAction,
  saveTermBusAction,
  saveVehicleAction,
} from "../../actions";
import { directionLabel, weekdayShort } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

type Ctx = { campId: string; timeZone: string; termId: string; termManager: boolean };
type Data = { routes: Route[]; supervision: SupervisionRule[]; vehicles: Vehicle[]; buses: TermBus[]; proposal: Proposal | null };

export function RoutesScreen({ ctx, data }: { ctx: Ctx; data: Data }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const ro = !ctx.termManager;
  const [routeEdit, setRouteEdit] = useState<Route | "new" | null>(null);
  const [stopEdit, setStopEdit] = useState<{ route: Route; stop: Stop | null } | null>(null);
  const [vehicleEdit, setVehicleEdit] = useState<Vehicle | "new" | null>(null);
  const [busEdit, setBusEdit] = useState<TermBus | "new" | null>(null);
  const [sup, setSup] = useState(data.supervision.map((s) => ({ underAge: String(s.underAge), adults: String(s.adults) })));

  const move = (r: Route, i: number, d: -1 | 1) => {
    const ids = r.stops.map((s) => s.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void exec(`ro-${r.id}`, () => reorderStopsAction({ campId: ctx.campId, routeId: r.id, stopIds: ids, version: r.version }), { success: "Stop order saved" });
  };

  const vehicleCols: DataColumn<Vehicle>[] = [
    { id: "name", header: "Vehicle", cell: (v) => `${v.name}${v.plate ? ` (${v.plate})` : ""}` },
    { id: "seats", header: "Seats", align: "end", cell: (v) => <span className="tabular-nums">{v.seats}</span> },
    { id: "acc", header: "Accessible", cell: (v) => (v.accessible ? "Yes" : "No"), hideOnMobile: true },
    { id: "active", header: "Status", cell: (v) => <StatusBadge status={v.active ? "approved" : "expired"} label={v.active ? "Active" : "Inactive"} size="sm" /> },
    { id: "edit", header: <span className="sr-only">Edit</span>, align: "end", cell: (v) => (!ro ? <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setVehicleEdit(v)}>Edit</Button> : null) },
  ];
  const busCols: DataColumn<TermBus>[] = [
    { id: "name", header: "Bus", cell: (b) => b.name },
    { id: "route", header: "Route", cell: (b) => b.routeName },
    { id: "veh", header: "Vehicle", cell: (b) => `${b.vehicleName}, ${b.capacity} seats`, hideOnMobile: true },
    { id: "age", header: "Youngest", align: "end", cell: (b) => (b.youngestAge !== undefined ? b.youngestAge : "–") },
    { id: "adults", header: "Adults on board", align: "end", cell: (b) => b.adultsRequired },
    { id: "edit", header: <span className="sr-only">Edit</span>, align: "end", cell: (b) => (!ro ? <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setBusEdit(b)}>Edit</Button> : null) },
  ];

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Changes need a connection." /> : null}
      {ro ? (
        <Alert>
          <AlertDescription>You can view routes and buses. Only the Bus Duty Coordinator or a camp admin can change them.</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Routes and stops</h2>
        {!ro ? (
          <Button variant="outline" className="min-h-11" onClick={() => setRouteEdit("new")}>
            <PlusIcon aria-hidden /> Add route
          </Button>
        ) : null}
      </div>
      {data.routes.length ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.routes.map((r) => (
            <SectionCard
              key={r.id}
              title={r.name}
              headingLevel={3}
              action={
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.etaEnabled ? "approved" : "draft"} label={r.etaEnabled ? "ETA on" : "ETA off"} size="sm" />
                  {!ro ? <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setRouteEdit(r)}>Edit</Button> : null}
                </div>
              }
            >
              <p className="mb-2 text-sm text-muted-foreground">Used by {r.usedBy.length ? r.usedBy.join(", ") : "no bus yet"}</p>
              {r.stops.length ? (
                <ol className="divide-y">
                  {r.stops.map((s, i) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {i + 1}. {s.name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {[s.amTime && `AM ${s.amTime}`, s.pmTime && `PM ${s.pmTime}`, s.landmark, `${s.riders} riders`].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {!ro ? (
                        <div className="flex shrink-0">
                          <Button size="icon" variant="ghost" className="size-11" aria-label={`Move ${s.name} up`} disabled={i === 0 || busy === `ro-${r.id}`} onClick={() => move(r, i, -1)}>
                            <ArrowUpIcon aria-hidden />
                          </Button>
                          <Button size="icon" variant="ghost" className="size-11" aria-label={`Move ${s.name} down`} disabled={i === r.stops.length - 1 || busy === `ro-${r.id}`} onClick={() => move(r, i, 1)}>
                            <ArrowDownIcon aria-hidden />
                          </Button>
                          <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setStopEdit({ route: r, stop: s })}>
                            Edit
                          </Button>
                          <ConfirmDialog
                            trigger={<Button size="icon" variant="ghost" className="size-11" aria-label={`Delete ${s.name}`}><Trash2Icon aria-hidden /></Button>}
                            title={`Delete ${s.name}?`}
                            description={s.riders ? `${s.riders} riders use this stop; move them first.` : "The stop is removed from this route."}
                            confirmLabel="Delete stop"
                            tone="destructive"
                            onConfirm={async () => (await exec(`ds-${s.id}`, () => deleteStopAction({ campId: ctx.campId, stopId: s.id }), { success: "Stop deleted" })).ok}
                          />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">No stops yet.</p>
              )}
              {!ro ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="min-h-11" onClick={() => setStopEdit({ route: r, stop: null })}>
                    <PlusIcon aria-hidden /> Add stop
                  </Button>
                  <ConfirmDialog
                    trigger={<Button size="sm" variant="ghost" className="min-h-11">Delete route</Button>}
                    title={`Delete ${r.name}?`}
                    description={r.usedBy.length ? `${r.usedBy.join(", ")} use this route. Move them to another route first.` : "The route and its stops are removed."}
                    confirmLabel="Delete route"
                    tone="destructive"
                    onConfirm={async () => (await exec(`dr-${r.id}`, () => deleteRouteAction({ campId: ctx.campId, routeId: r.id }), { success: "Route deleted" })).ok}
                  />
                </div>
              ) : null}
            </SectionCard>
          ))}
        </div>
      ) : (
        <EmptyState icon={MapPinIcon} title="No routes yet" description="Add a route with its stops and times." />
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Vehicles" action={!ro ? <Button size="sm" variant="outline" className="min-h-11" onClick={() => setVehicleEdit("new")}><PlusIcon aria-hidden /> Add</Button> : undefined}>
          <DataTable columns={vehicleCols} rows={data.vehicles} getRowId={(v) => v.id} mobile="table" bare empty={<p className="text-sm text-muted-foreground">No vehicles yet.</p>} />
        </SectionCard>
        <SectionCard title="Supervision by age">
          <p className="mb-3 text-sm text-muted-foreground">When the youngest rider on a bus is under an age, that many adult volunteers must be on board.</p>
          <fieldset disabled={ro} className="grid gap-2">
            {sup.map((row, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <div className="grid w-28 gap-1">
                  <Label htmlFor={`sup-a-${i}`}>Under age</Label>
                  <Input placeholder="Age" id={`sup-a-${i}`} inputMode="numeric" className="min-h-11" value={row.underAge} onChange={(e) => setSup(sup.map((x, j) => (j === i ? { ...x, underAge: e.target.value } : x)))} />
                </div>
                <div className="grid w-28 gap-1">
                  <Label htmlFor={`sup-n-${i}`}>Adults</Label>
                  <Input placeholder="0" id={`sup-n-${i}`} inputMode="numeric" className="min-h-11" value={row.adults} onChange={(e) => setSup(sup.map((x, j) => (j === i ? { ...x, adults: e.target.value } : x)))} />
                </div>
                <Button type="button" size="icon" variant="ghost" className="size-11" aria-label="Remove rule" onClick={() => setSup(sup.filter((_, j) => j !== i))}>
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
            ))}
            {!ro ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => setSup([...sup, { underAge: "6", adults: "2" }])}>
                  <PlusIcon aria-hidden /> Add rule
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11"
                  disabled={busy === "sup" || sup.some((x) => !/^\d+$/.test(x.underAge) || !/^\d+$/.test(x.adults))}
                  onClick={() => void exec("sup", () => saveSupervisionAction({ campId: ctx.campId, rules: sup.map((x) => ({ underAge: Number(x.underAge), adults: Number(x.adults) })) }), { success: "Supervision rules saved" })}
                >
                  Save rules
                </Button>
              </div>
            ) : null}
          </fieldset>
        </SectionCard>
      </div>

      <SectionCard title="Buses this term" action={!ro ? <Button size="sm" variant="outline" className="min-h-11" onClick={() => setBusEdit("new")}><PlusIcon aria-hidden /> Add bus</Button> : undefined}>
        <DataTable columns={busCols} rows={data.buses} getRowId={(b) => b.id} mobile="table" bare empty={<p className="text-sm text-muted-foreground">No buses for this term yet.</p>} />
      </SectionCard>

      <ProposalCard ctx={ctx} proposal={data.proposal} buses={data.buses} ro={ro} />

      {routeEdit ? <RouteDialog route={routeEdit === "new" ? null : routeEdit} pending={busy === "route"} onClose={() => setRouteEdit(null)} onSave={async (v) => (await exec("route", () => saveRouteAction({ campId: ctx.campId, routeId: routeEdit === "new" ? undefined : routeEdit.id, version: routeEdit === "new" ? undefined : routeEdit.version, ...v }), { success: "Route saved" })).ok && setRouteEdit(null)} /> : null}
      {stopEdit ? <StopDialog stop={stopEdit.stop} pending={busy === "stop"} onClose={() => setStopEdit(null)} onSave={async (v) => (await exec("stop", () => saveStopAction({ campId: ctx.campId, routeId: stopEdit.route.id, stopId: stopEdit.stop?.id, ...v }), { success: "Stop saved" })).ok && setStopEdit(null)} /> : null}
      {vehicleEdit ? <VehicleDialog vehicle={vehicleEdit === "new" ? null : vehicleEdit} pending={busy === "veh"} onClose={() => setVehicleEdit(null)} onSave={async (v) => (await exec("veh", () => saveVehicleAction({ campId: ctx.campId, vehicleId: vehicleEdit === "new" ? undefined : vehicleEdit.id, version: vehicleEdit === "new" ? undefined : vehicleEdit.version, vehicle: v }), { success: "Vehicle saved" })).ok && setVehicleEdit(null)} /> : null}
      {busEdit ? <BusDialog bus={busEdit === "new" ? null : busEdit} routes={data.routes} vehicles={data.vehicles.filter((v) => v.active)} pending={busy === "bus"} onClose={() => setBusEdit(null)} onSave={async (v) => (await exec("bus", () => saveTermBusAction({ campId: ctx.campId, termId: ctx.termId, busId: busEdit === "new" ? undefined : busEdit.id, version: busEdit === "new" ? undefined : busEdit.version, ...v }), { success: "Bus saved" })).ok && setBusEdit(null)} /> : null}
    </div>
  );
}

function ProposalCard({ ctx, proposal, buses, ro }: { ctx: Ctx; proposal: Proposal | null; buses: TermBus[]; ro: boolean }) {
  const { exec, busy } = useBusAction();
  const [moves, setMoves] = useState<Record<string, string>>({});
  const pending = Object.entries(moves).filter(([id, bus]) => bus && (proposal?.placements.find((p) => p.enrollmentChildId === id)?.busId ?? "") !== bus);
  const busName = (id: string) => buses.find((b) => b.id === id)?.name ?? id;
  return (
    <SectionCard
      title="Assignment preview"
      action={
        !ro ? (
          <Button size="sm" variant="outline" className="min-h-11" disabled={busy === "gen"} onClick={() => void exec("gen", () => generateProposalAction({ campId: ctx.campId, termId: ctx.termId }), { success: "Preview generated" })}>
            {proposal ? "Generate again" : "Generate preview"}
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-sm text-muted-foreground">Places each rider on a bus serving their stop with a seat on every ride. Nothing changes until you confirm.</p>
      {proposal ? (
        <div className="grid gap-4">
          <p className="text-sm">
            {proposal.totalRiders} riders · made {formatInZone(proposal.createdAt, "datetime", ctx.timeZone)} · {proposal.unplaced.length} without a seat
          </p>
          {/* Phones: one card per bus instead of the 11-column grid. */}
          <ul className="grid gap-3 md:hidden" aria-label="Riders per bus, day and direction, against seats">
            {proposal.buses.map((b) => (
              <li key={b.busId} className="rounded-md border p-3">
                <p className="mb-2 text-sm font-medium">
                  {b.busName} <span className="text-muted-foreground">({b.capacity} seats)</span>
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {b.cells.map((c) => (
                    <div key={`${c.weekday}${c.direction}`} className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">
                        {weekdayShort[c.weekday]} {directionLabel(c.direction)}
                      </dt>
                      <dd className={`tabular-nums ${c.riders > b.capacity ? "font-semibold text-destructive" : ""}`}>
                        {c.riders}
                        {c.riders > b.capacity ? <span className="sr-only"> (over capacity)</span> : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <Table className="hidden md:table">
            <TableCaption className="sr-only">Riders per bus, day and direction, against seats</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Bus</TableHead>
                {WEEKDAYS.flatMap((wd) => (["am", "pm"] as const).map((d) => <TableHead key={`${wd}${d}`} scope="col" className="text-end">{weekdayShort[wd]} {directionLabel(d)}</TableHead>))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {proposal.buses.map((b) => (
                <TableRow key={b.busId}>
                  <TableHead scope="row" className="font-medium">{b.busName} <span className="text-muted-foreground">({b.capacity})</span></TableHead>
                  {b.cells.map((c) => <TableCell key={`${c.weekday}${c.direction}`} className={`text-end tabular-nums ${c.riders > b.capacity ? "font-semibold text-destructive" : ""}`}>{c.riders}{c.riders > b.capacity ? <span className="sr-only"> (over capacity)</span> : null}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {proposal.unplaced.length ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Without a seat</h3>
              <ul className="grid gap-2">
                {proposal.unplaced.map((u) => (
                  <li key={u.enrollmentChildId} className="flex flex-wrap items-end justify-between gap-2 rounded-md border p-2">
                    <span className="text-sm">
                      <span className="font-medium">{u.childLabel}</span> · {u.grade} · {u.reason}
                    </span>
                    {!ro ? (
                      <div className="w-40">
                        <PlainSelect id={`mv-${u.enrollmentChildId}`} label={`Bus for ${u.childLabel}`} hideLabel value={moves[u.enrollmentChildId] ?? ""} placeholder="Place on…" onChange={(v) => setMoves({ ...moves, [u.enrollmentChildId]: v })} options={buses.map((b) => ({ value: b.id, label: b.name }))} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <details>
            <summary className="cursor-pointer text-sm font-medium">Placed riders ({proposal.placements.length})</summary>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {proposal.placements.map((p) => (
                <li key={p.enrollmentChildId} className="flex items-end justify-between gap-2 rounded-md border p-2 text-sm">
                  <span>
                    {p.childLabel} · {busName(p.busId)}
                  </span>
                  {!ro ? (
                    <div className="w-36">
                      <PlainSelect id={`pl-${p.enrollmentChildId}`} label={`Move ${p.childLabel}`} hideLabel value={moves[p.enrollmentChildId] ?? p.busId} onChange={(v) => setMoves({ ...moves, [p.enrollmentChildId]: v })} options={buses.map((b) => ({ value: b.id, label: b.name }))} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
          {!ro ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="min-h-11" disabled={!pending.length || busy === "move"} onClick={async () => (await exec("move", () => moveInProposalAction({ campId: ctx.campId, termId: ctx.termId, version: proposal.version, moves: pending.map(([enrollmentChildId, busId]) => ({ enrollmentChildId, busId })) }), { success: "Preview updated" })).ok && setMoves({})}>
                Apply {pending.length || ""} moves
              </Button>
              <ConfirmDialog
                trigger={<Button className="min-h-11" disabled={busy === "confirm"}>Confirm assignment</Button>}
                title="Confirm the bus assignment?"
                description="Riders move to the buses shown. Each bus that changes gets a new roster version, posted to its channel."
                confirmLabel="Confirm"
                onConfirm={async () => (await exec("confirm", () => confirmProposalAction({ campId: ctx.campId, termId: ctx.termId, version: proposal.version, key: newKey() }), { success: (d) => `Assignment confirmed${d.rosterVersions.length ? `; ${d.rosterVersions.length} rosters updated` : ""}` })).ok}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No preview yet.</p>
      )}
    </SectionCard>
  );
}

function Field({ id, label, value, onChange, inputMode }: { id: string; label: string; value: string; onChange: (v: string) => void; inputMode?: "numeric" }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input placeholder={inputMode === "numeric" ? "0" : `Enter ${label.toLowerCase()}`} id={id} className="min-h-11" inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Dialog({ title, pending, onClose, onSave, error, children }: { title: string; pending: boolean; onClose: () => void; onSave: () => void; error: string | null; children: React.ReactNode }) {
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button className="min-h-11" disabled={pending} onClick={onSave}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {children}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      </div>
    </ResponsiveDialog>
  );
}

function RouteDialog({ route, pending, onClose, onSave }: { route: Route | null; pending: boolean; onClose: () => void; onSave: (v: { name: string; etaEnabled: boolean }) => void }) {
  const [name, setName] = useState(route?.name ?? "");
  const [eta, setEta] = useState(route?.etaEnabled ?? false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog title={route ? "Edit route" : "New route"} pending={pending} onClose={onClose} error={error} onSave={() => (name.trim() ? onSave({ name: name.trim(), etaEnabled: eta }) : setError("Name the route."))}>
      <Field id="rt-name" label="Name" value={name} onChange={setName} />
      <Label className="flex min-h-11 items-center gap-3">
        <Switch checked={eta} onCheckedChange={(v) => setEta(Boolean(v))} /> Allow ETA sharing (volunteers still have to consent)
      </Label>
    </Dialog>
  );
}

function StopDialog({ stop, pending, onClose, onSave }: { stop: Stop | null; pending: boolean; onClose: () => void; onSave: (v: { name: string; amTime?: string; pmTime?: string; landmark?: string }) => void }) {
  const [name, setName] = useState(stop?.name ?? "");
  const [am, setAm] = useState(stop?.amTime ?? "");
  const [pm, setPm] = useState(stop?.pmTime ?? "");
  const [landmark, setLandmark] = useState(stop?.landmark ?? "");
  const [error, setError] = useState<string | null>(null);
  const t = /^\d{2}:\d{2}$/;
  return (
    <Dialog
      title={stop ? "Edit stop" : "New stop"}
      pending={pending}
      onClose={onClose}
      error={error}
      onSave={() => {
        if (!name.trim()) return setError("Name the stop.");
        if (!am && !pm) return setError("Add a morning or afternoon time.");
        if ((am && !t.test(am)) || (pm && !t.test(pm))) return setError("Use 24-hour times like 07:15.");
        onSave({ name: name.trim(), amTime: am || undefined, pmTime: pm || undefined, landmark: landmark.trim() || undefined });
      }}
    >
      <Field id="st-name" label="Name" value={name} onChange={setName} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="st-am" label="Morning time (HH:MM)" value={am} onChange={setAm} />
        <Field id="st-pm" label="Afternoon time (HH:MM)" value={pm} onChange={setPm} />
      </div>
      <Field id="st-lm" label="Landmark (optional)" value={landmark} onChange={setLandmark} />
    </Dialog>
  );
}

function VehicleDialog({ vehicle, pending, onClose, onSave }: { vehicle: Vehicle | null; pending: boolean; onClose: () => void; onSave: (v: Omit<Vehicle, "id" | "version">) => void }) {
  const [name, setName] = useState(vehicle?.name ?? "");
  const [plate, setPlate] = useState(vehicle?.plate ?? "");
  const [seats, setSeats] = useState(String(vehicle?.seats ?? 30));
  const [accessible, setAccessible] = useState(vehicle?.accessible ?? false);
  const [active, setActive] = useState(vehicle?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      title={vehicle ? "Edit vehicle" : "New vehicle"}
      pending={pending}
      onClose={onClose}
      error={error}
      onSave={() => {
        if (!name.trim()) return setError("Name the vehicle.");
        const n = Number(seats);
        if (!Number.isInteger(n) || n < 4 || n > 80) return setError("Seats run from 4 to 80.");
        onSave({ name: name.trim(), plate: plate.trim() || undefined, seats: n, accessible, active });
      }}
    >
      <Field id="vh-name" label="Name" value={name} onChange={setName} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="vh-plate" label="Plate (optional)" value={plate} onChange={setPlate} />
        <Field id="vh-seats" label="Seats" value={seats} onChange={setSeats} inputMode="numeric" />
      </div>
      <Label className="flex min-h-11 items-center gap-3">
        <Switch checked={accessible} onCheckedChange={(v) => setAccessible(Boolean(v))} /> Wheelchair accessible
      </Label>
      <Label className="flex min-h-11 items-center gap-3">
        <Switch checked={active} onCheckedChange={(v) => setActive(Boolean(v))} /> Active
      </Label>
    </Dialog>
  );
}

function BusDialog({ bus, routes, vehicles, pending, onClose, onSave }: { bus: TermBus | null; routes: Route[]; vehicles: Vehicle[]; pending: boolean; onClose: () => void; onSave: (v: { name: string; routeId: string; vehicleId: string }) => void }) {
  const [name, setName] = useState(bus?.name ?? "");
  const [routeId, setRouteId] = useState(bus?.routeId ?? "");
  const [vehicleId, setVehicleId] = useState(bus?.vehicleId ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      title={bus ? `Edit ${bus.name}` : "New bus"}
      pending={pending}
      onClose={onClose}
      error={error}
      onSave={() => {
        if (!name.trim()) return setError("Name the bus.");
        if (!routeId) return setError("Choose a route.");
        if (!vehicleId) return setError("Choose a vehicle.");
        onSave({ name: name.trim(), routeId, vehicleId });
      }}
    >
      <Field id="bs-name" label="Name" value={name} onChange={setName} />
      <PlainSelect id="bs-route" label="Route" value={routeId} onChange={setRouteId} options={routes.map((r) => ({ value: r.id, label: r.name }))} />
      <PlainSelect id="bs-veh" label="Vehicle" value={vehicleId} onChange={setVehicleId} options={vehicles.map((v) => ({ value: v.id, label: `${v.name}, ${v.seats} seats` }))} />
    </Dialog>
  );
}
