"use client";

import { HousePlusIcon, UserPlusIcon, UsersRoundIcon } from "lucide-react";
import { useState } from "react";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import type { AdminHousehold, AdminResident, ChildrenView, HouseholdDetail, Page } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { FilterSelect, SearchBox, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav, DateInput } from "./kit";

const statusOf = {
  active: { s: "verified", l: "Active" },
  pending_verification: { s: "awaiting_verification", l: "Pending verification" },
  inactive: { s: "closed", l: "Inactive" },
} as const;

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  tab: "households" | "residents";
  households: Page<AdminHousehold> | null;
  residents: Page<AdminResident> | null;
  houseOptions: { id: string; houseNumber: string }[];
  query: { q?: string; status?: string; tab?: string };
};

const today = () => new Date().toISOString().slice(0, 10);

export function ResidentsScreen({ campId, base, timeZone, tab, households, residents, houseOptions, query }: Props) {
  const path = `${base}/admin/residents`;
  const nav = useParamNav(path, query);
  const { run, pending, online, errors } = useAdminWrite();
  const [open, setOpen] = useState<HouseholdDetail | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [children, setChildren] = useState<ChildrenView | null>(null);
  const [addHouse, setAddHouse] = useState(false);
  const [houseNumber, setHouseNumber] = useState("");
  const [addResident, setAddResident] = useState(false);
  const [r, setR] = useState({ firstName: "", lastName: "", email: "", phone: "", householdId: "", primary: false, sendInvite: true });
  const [edit, setEdit] = useState<AdminResident | null>(null);
  const [move, setMove] = useState<{ kind: "household" | "resident"; id: string; name: string } | null>(null);
  const [moveTo, setMoveTo] = useState({ target: "", effectiveOn: today() });
  const [deactivate, setDeactivate] = useState<{ kind: "household" | "resident"; id: string; name: string } | null>(null);
  const [why, setWhy] = useState("");

  const openHousehold = async (id: string) => {
    setLoadingId(id);
    setChildren(null);
    const d = await run(() => adminAction("adminHousehold", campId, id), { refresh: false });
    setLoadingId(null);
    if (d) setOpen(d);
  };
  const refreshOpen = async () => {
    if (!open) return;
    const d = await run(() => adminAction("adminHousehold", campId, open.id), { refresh: false });
    if (d) setOpen(d);
  };
  const loadChildren = async () => {
    if (!open) return;
    const c = await run(() => adminAction("householdChildren", campId, open.id), { refresh: false });
    if (c) setChildren(c);
  };

  const hCols: DataColumn<AdminHousehold>[] = [
    { id: "house", header: "House", cell: (h) => <HouseChip number={h.houseNumber} /> },
    { id: "primary", header: "Primary contact", cell: (h) => h.primaryContact?.name ?? <span className="text-muted-foreground">Not set</span> },
    { id: "adults", header: "Adults", align: "end", hideOnMobile: true, cell: (h) => <span className="tabular">{h.adults}</span> },
    { id: "status", header: "Status", cell: (h) => <StatusBadge status={statusOf[h.status].s} label={statusOf[h.status].l} size="sm" /> },
    { id: "since", header: "Since", hideOnMobile: true, cell: (h) => <DateText value={h.since} format="dateLong" timeZone={timeZone} /> },
  ];
  const rCols: DataColumn<AdminResident>[] = [
    {
      id: "name",
      header: "Name",
      cell: (p) => (
        <span className="flex flex-col">
          <span className="font-medium">
            {p.name}
            {p.primary ? <Badge variant="secondary" className="ml-2">Primary</Badge> : null}
          </span>
          <span className="text-[13px] text-muted-foreground">{p.email}</span>
        </span>
      ),
    },
    { id: "house", header: "House", cell: (p) => (p.house ? <HouseChip number={p.house} /> : "—") },
    { id: "status", header: "Status", cell: (p) => <StatusBadge status={p.verified ? statusOf[p.status].s : "awaiting_verification"} label={p.verified ? statusOf[p.status].l : "Not verified"} size="sm" /> },
    { id: "actions", header: <span className="sr-only">Actions</span>, align: "end", cell: (p) => <ResidentMenu p={p} /> },
  ];

  function ResidentMenu({ p }: { p: AdminResident }) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" variant="outline" disabled={!online || pending} aria-label={`Actions for ${p.name}`} />}>Manage</DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setEdit(p)}>Edit details</DropdownMenuItem>
          {!p.verified ? <DropdownMenuItem onClick={() => run(() => adminAction("verifyResident", campId, p.id), { success: `${p.name} is verified` })}>Verify</DropdownMenuItem> : null}
          {p.status !== "inactive" ? (
            <>
              <DropdownMenuItem onClick={() => { setMoveTo({ target: "", effectiveOn: today() }); setMove({ kind: "resident", id: p.id, name: p.name }); }}>Move to another household</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => { setWhy(""); setDeactivate({ kind: "resident", id: p.id, name: p.name }); }}>Deactivate</DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onClick={() => run(() => adminAction("reactivateResident", campId, p.id), { success: `${p.name} is active again` })}>Reactivate</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const statusOptions = [
    { value: "all", label: "Any status" },
    { value: "active", label: "Active" },
    { value: "pending_verification", label: "Pending verification" },
    { value: "inactive", label: "Inactive" },
  ];

  return (
    <div className="space-y-4">
      <NavTabs
        label="Residents views"
        active={tab}
        tabs={[
          { id: "households", label: "Households", href: `${path}?tab=households`, count: households?.total },
          { id: "residents", label: "Residents", href: `${path}?tab=residents`, count: residents?.total },
        ]}
      />
      <Toolbar>
        <SearchBox label={tab === "households" ? "Search house or contact" : "Search name, email or house"} value={query.q ?? ""} onSearch={(q) => nav({ q })} />
        <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={statusOptions} />
        <span className="flex flex-wrap gap-2 sm:ml-auto">
          <Button variant="outline" onClick={() => setAddHouse(true)} disabled={!online}>
            <HousePlusIcon aria-hidden />
            Add household
          </Button>
          <Button onClick={() => setAddResident(true)} disabled={!online}>
            <UserPlusIcon aria-hidden />
            Add resident
          </Button>
          <ButtonLink href={`${path}/import`} variant="outline">
            Import CSV
          </ButtonLink>
        </span>
      </Toolbar>

      {tab === "households" && households ? (
        <DataTable
          caption="Households"
          columns={hCols}
          rows={households.items}
          getRowId={(h) => h.id}
          page={households.page}
          pageSize={households.pageSize}
          total={households.total}
          basePath={path}
          onRowClick={(h) => openHousehold(h.id)}
          rowClassName={(h) => (loadingId === h.id ? "opacity-60" : undefined)}
          mobileRow={(h) => (
            <Button type="button" variant="ghost" className="h-auto justify-start whitespace-normal p-0 font-normal hover:bg-transparent flex w-full items-center justify-between gap-3 text-left" onClick={() => openHousehold(h.id)}>
              <span>
                <HouseChip number={h.houseNumber} />
                <span className="mt-1 block text-[13px] text-muted-foreground">{h.primaryContact?.name ?? "No primary contact"} · {h.adults} adults</span>
              </span>
              <StatusBadge status={statusOf[h.status].s} label={statusOf[h.status].l} size="sm" />
            </Button>
          )}
          empty={<EmptyState icon={UsersRoundIcon} title="No households match" description="Try another house number or status, or add a household." />}
        />
      ) : null}
      {tab === "residents" && residents ? (
        <DataTable
          caption="Residents"
          columns={rCols}
          rows={residents.items}
          getRowId={(p) => p.id}
          page={residents.page}
          pageSize={residents.pageSize}
          total={residents.total}
          basePath={path}
          mobileRow={(p) => (
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-medium">{p.name}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{[p.house && `House ${p.house}`, p.email].filter(Boolean).join(" · ")}</span>
              </span>
              <ResidentMenu p={p} />
            </div>
          )}
          empty={<EmptyState icon={UsersRoundIcon} title="No residents match" description="Try another name or status, or add a resident." />}
        />
      ) : null}

      {/* Household detail */}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>House {open.houseNumber}</SheetTitle>
                <SheetDescription>{statusOf[open.status].l}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5 px-4 pb-6">
                <MetaList
                  items={[
                    { label: "Primary contact", value: open.primaryContact?.name ?? "Not set" },
                    { label: "Adults", value: open.adults },
                    { label: "In the camp since", value: <DateText value={open.since} format="dateLong" timeZone={timeZone} /> },
                    { label: "Verified", value: open.verifiedOn ? <DateText value={open.verifiedOn} format="dateLong" timeZone={timeZone} /> : "Not yet" },
                  ]}
                />
                <div className="flex flex-wrap gap-2">
                  {open.status === "pending_verification" ? (
                    <Button disabled={!online || pending} onClick={async () => { await run(() => adminAction("verifyHousehold", campId, open.id), { success: `House ${open.houseNumber} is verified` }); refreshOpen(); }}>
                      Verify household
                    </Button>
                  ) : null}
                  {open.status !== "inactive" ? (
                    <>
                      <Button variant="outline" disabled={!online || pending} onClick={() => { setMoveTo({ target: "", effectiveOn: today() }); setMove({ kind: "household", id: open.id, name: `House ${open.houseNumber}` }); }}>
                        Move to another house
                      </Button>
                      <Button variant="ghost" disabled={!online || pending} onClick={() => { setWhy(""); setDeactivate({ kind: "household", id: open.id, name: `House ${open.houseNumber}` }); }}>
                        Deactivate
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" disabled={!online || pending} onClick={async () => { await run(() => adminAction("reactivateHousehold", campId, open.id), { success: "Household reactivated" }); refreshOpen(); }}>
                      Reactivate
                    </Button>
                  )}
                </div>
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Residents</h3>
                  {open.residents.length ? (
                    <ul className="divide-y rounded-card border">
                      {open.residents.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                          <span>
                            {p.name}
                            {p.primary ? <Badge variant="secondary" className="ml-2">Primary</Badge> : null}
                          </span>
                          {!p.primary && p.status !== "inactive" ? (
                            <Button size="sm" variant="ghost" disabled={!online || pending} onClick={async () => { await run(() => adminAction("setPrimaryContact", campId, open.id, p.id, open.version), { success: `${p.name} is the primary contact` }); refreshOpen(); }}>
                              Make primary
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No residents yet.</p>
                  )}
                </section>
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Children</h3>
                  {children ? (
                    children.hiddenByGuardian ? (
                      <p className="text-sm text-muted-foreground">The guardians keep their children’s details private.</p>
                    ) : children.items.length ? (
                      <ul className="text-sm">
                        {children.items.map((c) => (
                          <li key={c.id}>
                            {c.firstName} · {c.grade}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">No children recorded.</p>
                    )
                  ) : pending ? (
                    <Skeleton className="h-5 w-40" />
                  ) : (
                    <Button size="sm" variant="outline" onClick={loadChildren} disabled={!online}>
                      Show children
                    </Button>
                  )}
                </section>
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">History</h3>
                  {open.history.length ? (
                    <ul className="space-y-1 text-sm">
                      {open.history.map((h) => (
                        <li key={h.id}>
                          <span className="font-medium">{h.action}</span> · {h.actor} · <DateText value={h.at} format="date" timeZone={timeZone} />
                          {h.reason ? <span className="block text-muted-foreground">{h.reason}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
                  )}
                </section>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <ResponsiveDialog
        open={addHouse}
        onOpenChange={(o) => !pending && setAddHouse(o)}
        title="Add household"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddHouse(false)} disabled={pending}>Cancel</Button>
            <Button disabled={pending || !online || !houseNumber.trim()} onClick={async () => { if (await run(() => adminAction("addHousehold", campId, houseNumber.trim()), { success: `House ${houseNumber} added` })) { setAddHouse(false); setHouseNumber(""); } }}>
              Add household
            </Button>
          </>
        }
      >
        <TextInput id="house-number" label="House number" value={houseNumber} onChange={setHouseNumber} error={errors.houseNumber} maxLength={10} />
      </ResponsiveDialog>

      <ResponsiveDialog
        open={addResident}
        onOpenChange={(o) => !pending && setAddResident(o)}
        title="Add resident"
        description="Adults only. Children are added by their guardians."
        footer={
          <>
            <Button variant="outline" onClick={() => setAddResident(false)} disabled={pending}>Cancel</Button>
            <Button
              disabled={pending || !online}
              onClick={async () => {
                const done = await run(() => adminAction("addResident", campId, { ...r, email: r.email || undefined, phone: r.phone || undefined }));
                if (done) {
                  setAddResident(false);
                  setR({ firstName: "", lastName: "", email: "", phone: "", householdId: "", primary: false, sendInvite: true });
                  const { toast } = await import("@/components/ui/toast");
                  toast.add({ title: `${done.resident.name} added`, description: done.invited ? "We sent them an invitation." : undefined, type: "success" });
                }
              }}
            >
              Add resident
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="r-first" label="First name" value={r.firstName} onChange={(v) => setR({ ...r, firstName: v })} error={errors.firstName} />
          <TextInput id="r-last" label="Last name" value={r.lastName} onChange={(v) => setR({ ...r, lastName: v })} error={errors.lastName} />
          <TextInput id="r-email" type="email" label="Email" value={r.email} onChange={(v) => setR({ ...r, email: v })} error={errors.email} />
          <TextInput id="r-phone" label="Phone (optional)" value={r.phone} onChange={(v) => setR({ ...r, phone: v })} error={errors.phone} />
          <div className="sm:col-span-2">
            <SelectInput id="r-house" label="Household" value={r.householdId} onChange={(v) => setR({ ...r, householdId: v })} options={houseOptions.map((h) => ({ value: h.id, label: `House ${h.houseNumber}` }))} error={errors.householdId} />
          </div>
          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <Label htmlFor="r-primary">Primary contact for the household</Label>
            <Switch id="r-primary" checked={r.primary} onCheckedChange={(v) => setR({ ...r, primary: v })} />
          </div>
          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <Label htmlFor="r-invite">Send an invitation now</Label>
            <Switch id="r-invite" checked={r.sendInvite} onCheckedChange={(v) => setR({ ...r, sendInvite: v })} />
          </div>
        </div>
      </ResponsiveDialog>

      {edit ? <EditResident key={edit.id} campId={campId} resident={edit} onClose={() => setEdit(null)} /> : null}

      <ResponsiveDialog
        open={!!move}
        onOpenChange={(o) => !pending && !o && setMove(null)}
        title={move ? `Move ${move.name}` : "Move"}
        description={move?.kind === "household" ? "The household keeps its residents and history and moves to the new house number." : "They leave their current household on the date you choose."}
        footer={
          <>
            <Button variant="outline" onClick={() => setMove(null)} disabled={pending}>Cancel</Button>
            <Button
              disabled={pending || !online || !moveTo.target}
              onClick={async () => {
                if (!move) return;
                const ok =
                  move.kind === "household"
                    ? await run(() => adminAction("moveHousehold", campId, move.id, moveTo.target, moveTo.effectiveOn), { success: `${move.name} moved` })
                    : await run(() => adminAction("moveResident", campId, move.id, moveTo.target, moveTo.effectiveOn), { success: `${move.name} moved` });
                if (ok) {
                  setMove(null);
                  if (move.kind === "household") refreshOpen();
                }
              }}
            >
              Move
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {move?.kind === "household" ? (
            <TextInput id="move-house" label="New house number" value={moveTo.target} onChange={(v) => setMoveTo({ ...moveTo, target: v })} error={errors.houseNumber} />
          ) : (
            <SelectInput id="move-hh" label="New household" value={moveTo.target} onChange={(v) => setMoveTo({ ...moveTo, target: v })} options={houseOptions.map((h) => ({ value: h.id, label: `House ${h.houseNumber}` }))} error={errors.householdId} />
          )}
          <DateInput id="move-date" label="Effective on" value={moveTo.effectiveOn} onChange={(v) => setMoveTo({ ...moveTo, effectiveOn: v })} error={errors.effectiveOn} />
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={!!deactivate}
        onOpenChange={(o) => !o && setDeactivate(null)}
        title={deactivate ? `Deactivate ${deactivate.name}?` : "Deactivate"}
        description={deactivate?.kind === "household" ? "Everyone in the household loses access to the camp. The headcount updates at once. You can reactivate later." : "They lose access to the camp. You can reactivate them later."}
        confirmLabel="Deactivate"
        tone="destructive"
        onConfirm={async () => {
          if (!deactivate || !why.trim()) return false;
          const ok =
            deactivate.kind === "household"
              ? await run(() => adminAction("deactivateHousehold", campId, deactivate.id, why.trim(), today()), { success: `${deactivate.name} deactivated` })
              : await run(() => adminAction("deactivateResident", campId, deactivate.id, why.trim(), today()), { success: `${deactivate.name} deactivated` });
          if (ok && deactivate.kind === "household") refreshOpen();
          return !!ok;
        }}
      >
        <TextArea id="deact-why" label="Reason (kept in the audit log)" value={why} onChange={setWhy} />
      </ConfirmDialog>
    </div>
  );
}

function EditResident({ campId, resident, onClose }: { campId: string; resident: AdminResident; onClose: () => void }) {
  const { run, pending, online, errors } = useAdminWrite();
  const [v, setV] = useState({ firstName: resident.firstName, lastName: resident.lastName, email: resident.email, phone: resident.phone ?? "", primary: resident.primary });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={`Edit ${resident.name}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button
            disabled={pending || !online}
            onClick={async () => {
              if (await run(() => adminAction("updateResident", campId, resident.id, { ...v, email: v.email || undefined, phone: v.phone || undefined }, resident.version), { success: "Details saved" })) onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput id="e-first" label="First name" value={v.firstName} onChange={(x) => setV({ ...v, firstName: x })} error={errors.firstName} />
        <TextInput id="e-last" label="Last name" value={v.lastName} onChange={(x) => setV({ ...v, lastName: x })} error={errors.lastName} />
        <TextInput id="e-email" type="email" label="Email" value={v.email} onChange={(x) => setV({ ...v, email: x })} error={errors.email} />
        <TextInput id="e-phone" label="Phone" value={v.phone} onChange={(x) => setV({ ...v, phone: x })} error={errors.phone} />
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <Label htmlFor="e-primary">Primary contact</Label>
          <Switch id="e-primary" checked={v.primary} onCheckedChange={(x) => setV({ ...v, primary: x })} />
        </div>
      </div>
    </ResponsiveDialog>
  );
}
