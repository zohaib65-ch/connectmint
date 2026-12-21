"use client";

// Inventory and purchasing (Business Pro): stock per location with reorder alerts, movements, counts, purchase requests
// with approval (never your own) and suppliers. The allowed steps on a request come from the API (`next`).

import Link from "next/link";
import { useState } from "react";
import { ClipboardCheckIcon, DownloadIcon, MinusIcon, PackageIcon, PencilIcon, PlusIcon, ShoppingCartIcon, TriangleAlertIcon, TruckIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DateInput, FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { downloadCsv } from "@/features/households/csv";
import { formatInZone } from "@/lib/format/date";
import type { Business, InventoryItem, InventoryOverview, PurchaseRequest, StockMovement, Supplier } from "@/lib/api/domains/businesses/types";
import { countStockAction, createItemAction, createPurchaseAction, createSupplierAction, moveStockAction, purchaseStepAction, updateItemAction, updateSupplierAction } from "../actions";
import { can, fromMinor, movementLabel, purchaseActionLabel, purchaseBadge, toMinor } from "../labels";
import { locationName } from "./BusinessBits";
import { AuditTrail, moneyOf } from "./SalesBits";

export type InventoryTab = "stock" | "movements" | "purchases" | "suppliers";
export function InventoryNav({ business: b, active, pending }: { business: Business; active: InventoryTab; pending?: number }) {
  const base = `/business/${b.slug}/inventory`;
  return (
    <NavTabs
      label="Inventory"
      active={active}
      scroll
      className="mb-6"
      tabs={[
        { id: "stock", label: "Stock", href: base },
        { id: "movements", label: "Movements", href: `${base}/movements` },
        { id: "purchases", label: "Purchases", href: `${base}/purchases`, count: pending || undefined },
        { id: "suppliers", label: "Suppliers", href: `${base}/suppliers` },
      ]}
    />
  );
}
const writableLocs = (b: Business) => b.locations.filter((l) => !l.paused && b.viewer.locationIds.concat(["owner", "admin", "finance"].includes(b.viewer.role) ? b.locations.map((x) => x.id) : []).includes(l.id));
const num = (s: string) => (/^-?\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

// ---- Stock -------------------------------------------------------------------------------------------------------------

export function StockScreen({ business: b, data, lowOnly }: { business: Business; data: InventoryOverview; lowOnly: boolean }) {
  const manage = can(b, "inventory.manage");
  const [category, setCategory] = useState("all");
  const [low, setLow] = useState(lowOnly);
  const [editing, setEditing] = useState<InventoryItem | "new" | null>(null);
  const [moving, setMoving] = useState<{ item: InventoryItem; kind: "received" | "used" | "adjusted" } | null>(null);
  const [counting, setCounting] = useState(false);
  const base = `/business/${b.slug}/inventory`;
  const items = data.items.filter((x) => x.active || manage);
  const rows = items.filter((x) => (category === "all" || x.category === category) && (!low || x.low));
  const lowItems = items.filter((x) => x.low);
  const unordered = lowItems.filter((x) => !x.onOrder);
  const value = items.reduce((n, x) => n + x.value.amountMinor, 0);
  const columns: DataColumn<InventoryItem>[] = [
    { id: "name", header: "Item", sortable: true, sortValue: (x) => x.name, cell: (x) => <span className="flex flex-col"><span className="font-medium">{x.name}{x.active ? null : <Badge variant="outline" className="ml-2">Archived</Badge>}</span><span className="text-sm text-muted-foreground">{x.sku} · {x.category}</span></span> },
    { id: "loc", header: "Location", cell: (x) => locationName(b, x.locationId), hideOnMobile: b.locations.length < 2 },
    { id: "onHand", header: "In stock", align: "end", sortable: true, sortValue: (x) => x.onHand, cell: (x) => <span className="flex flex-col items-end"><span className={x.low ? "font-semibold text-destructive" : "font-medium"}>{x.onHand} {x.unit}{x.onHand === 1 ? "" : "s"}</span><span className="text-xs text-muted-foreground">reorder at {x.reorderLevel}</span></span> },
    { id: "status", header: "Status", cell: (x) => (x.low ? <span className="flex flex-col gap-1"><StatusBadge size="sm" status="overdue" label="Below reorder level" />{x.onOrder ? <span className="text-xs text-muted-foreground">{x.onOrder} on order</span> : null}</span> : x.onOrder ? <StatusBadge size="sm" status="sent" label={`${x.onOrder} on order`} /> : <StatusBadge size="sm" status="active" label="OK" />) },
    { id: "value", header: "Value", align: "end", sortable: true, sortValue: (x) => x.value.amountMinor, cell: (x) => <MoneyText value={x.value} />, hideOnMobile: true },
    { id: "supplier", header: "Supplier", cell: (x) => x.supplierName ?? "—", hideOnMobile: true },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (x) =>
        x.active ? (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" onClick={() => setMoving({ item: x, kind: "used" })} aria-label={`Record use of ${x.name}`}>
              <MinusIcon aria-hidden />
              Use
            </Button>
            {manage ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => setMoving({ item: x, kind: "received" })} aria-label={`Receive ${x.name}`}>
                  <PlusIcon aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(x)} aria-label={`Edit ${x.name}`}>
                  <PencilIcon aria-hidden />
                </Button>
              </>
            ) : null}
          </div>
        ) : manage ? (
          <Button size="sm" variant="ghost" onClick={() => setEditing(x)}>
            Edit
          </Button>
        ) : null,
    },
  ];
  return (
    <div className="space-y-6">
      {unordered.length && manage ? (
        <Alert>
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>{unordered.length === 1 ? "One item needs reordering" : `${unordered.length} items need reordering`}</AlertTitle>
          <AlertDescription>
            <p>{unordered.map((x) => `${x.name} (${x.onHand} left)`).join(", ")}. Nothing is on order for {unordered.length === 1 ? "it" : "them"} yet.</p>
            <Link href={`${base}/purchases?new=1&items=${unordered.map((x) => x.id).join(",")}`} className="font-medium text-primary underline-offset-4 hover:underline">
              Request a purchase
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}
      <StatGroup
        label="Stock summary"
        stats={[
          { label: "Items", value: items.filter((x) => x.active).length, hint: `${data.categories.length} categories`, href: base },
          { label: "Below reorder level", value: lowItems.length, hint: lowItems.length ? `${lowItems.length - unordered.length} on order` : "All stocked", href: `${base}?low=1` },
          { label: "Stock value", value: moneyOf(b, value), hint: "At unit cost", href: base },
        ]}
      />
      <Toolbar>
        <FilterSelect label="Category" value={category} onChange={setCategory} options={[{ value: "all", label: "Every category" }, ...data.categories.map((c) => ({ value: c, label: c }))]} />
        <div className="flex items-center gap-2">
          <Switch id="inv-low" checked={low} onCheckedChange={setLow} />
          <Label htmlFor="inv-low">Below reorder level only</Label>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {items.length ? (
            <Button variant="outline" onClick={() => downloadCsv(`${b.slug}-stock.csv`, ["SKU", "Item", "Category", "Location", "In stock", "Unit", "Reorder level", "Unit cost", "Value", "Currency"], rows.map((x) => [x.sku, x.name, x.category, locationName(b, x.locationId), x.onHand, x.unit, x.reorderLevel, fromMinor(x.unitCost.amountMinor), fromMinor(x.value.amountMinor), x.value.currency]))}>
              <DownloadIcon aria-hidden />
              Export CSV
            </Button>
          ) : null}
          {manage ? (
            <>
              <Button variant="outline" onClick={() => setCounting(true)} disabled={!items.length}>
                <ClipboardCheckIcon aria-hidden />
                Count stock
              </Button>
              <Button onClick={() => setEditing("new")} disabled={!writableLocs(b).length}>
                <PackageIcon aria-hidden />
                Add item
              </Button>
            </>
          ) : null}
        </div>
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(x) => x.id} sortMode="client" caption="Stock" empty={<EmptyState icon={PackageIcon} title={items.length ? "No items match" : "No stock yet"} description={items.length ? "Try another category or switch off the low-stock filter." : "Add the supplies you keep, with the level that should trigger a reorder."} />} />
      {editing ? <ItemDialog business={b} item={editing === "new" ? undefined : editing} suppliers={data.suppliers} categories={data.categories} onClose={() => setEditing(null)} /> : null}
      {moving ? <MoveDialog business={b} item={moving.item} kind={moving.kind} onClose={() => setMoving(null)} /> : null}
      {counting ? <CountDialog business={b} items={items.filter((x) => x.active)} onClose={() => setCounting(false)} /> : null}
    </div>
  );
}

function ItemDialog({ business: b, item, suppliers, categories, onClose }: { business: Business; item?: InventoryItem; suppliers: Supplier[]; categories: string[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const locs = writableLocs(b);
  const [f, setF] = useState({ name: item?.name ?? "", sku: item?.sku ?? "", category: item?.category ?? categories[0] ?? "", unit: item?.unit ?? "", locationId: item?.locationId ?? locs[0]?.id ?? "", reorderLevel: String(item?.reorderLevel ?? 5), reorderQty: String(item?.reorderQty ?? 10), cost: item ? fromMinor(item.unitCost.amountMinor) : "", supplierId: item?.supplierId ?? "", onHand: "0", active: item?.active ?? true });
  const [local, setLocal] = useState<Record<string, string>>({});
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={item ? `Edit ${item.name}` : "Add an item"}
      description={item ? "Changes to the stock level go through Use, Receive or a count, so the history stays right." : "Stock is tracked per location."}
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const e: Record<string, string> = {};
            const unitCostMinor = toMinor(f.cost);
            if (unitCostMinor === null) e.cost = "Enter the cost per unit, like 38 or 38.50.";
            if (Number.isNaN(num(f.reorderLevel))) e.reorderLevel = "Enter a whole number.";
            if (Number.isNaN(num(f.reorderQty))) e.reorderQty = "Enter a whole number.";
            if (!item && Number.isNaN(num(f.onHand))) e.onHand = "Enter a whole number.";
            setLocal(e);
            if (Object.keys(e).length) return;
            const input = { name: f.name, sku: f.sku, category: f.category, unit: f.unit, reorderLevel: num(f.reorderLevel), reorderQty: num(f.reorderQty), unitCostMinor: unitCostMinor!, supplierId: f.supplierId };
            const r = item
              ? await run(() => updateItemAction(b.id, item.id, { ...input, active: f.active }, item.version), { success: "Item saved" })
              : await run(() => createItemAction(b.id, { ...input, locationId: f.locationId, onHand: num(f.onHand) }, key), { success: "Item added" });
            if (r) onClose();
          }}
        >
          Save item
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput id="it-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <TextInput id="it-sku" label="SKU" value={f.sku} onChange={(sku) => setF({ ...f, sku })} error={errors.sku} maxLength={30} />
        <TextInput id="it-cat" label="Category" value={f.category} onChange={(category) => setF({ ...f, category })} error={errors.category} maxLength={40} description={categories.length ? `For example ${categories.slice(0, 3).join(", ")}` : undefined} />
        <TextInput id="it-unit" label="Unit" value={f.unit} onChange={(unit) => setF({ ...f, unit })} error={errors.unit} maxLength={20} placeholder="box, can, piece" />
        {item ? null : b.locations.length > 1 ? <SelectInput id="it-loc" label="Location" value={f.locationId} onChange={(locationId) => setF({ ...f, locationId })} options={locs.map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
        {item ? null : <TextInput id="it-on" label="In stock now" type="number" value={f.onHand} onChange={(onHand) => setF({ ...f, onHand })} error={local.onHand ?? errors.onHand} />}
        <TextInput id="it-rl" label="Reorder when at or below" type="number" value={f.reorderLevel} onChange={(reorderLevel) => setF({ ...f, reorderLevel })} error={local.reorderLevel ?? errors.reorderLevel} />
        <TextInput id="it-rq" label="Usual order quantity" type="number" value={f.reorderQty} onChange={(reorderQty) => setF({ ...f, reorderQty })} error={local.reorderQty ?? errors.reorderQty} />
        <TextInput id="it-cost" label={`Cost per unit (${b.currency})`} value={f.cost} onChange={(cost) => setF({ ...f, cost })} error={local.cost ?? errors.unitCostMinor} />
        <SelectInput id="it-sup" label="Supplier" value={f.supplierId || "none"} onChange={(v) => setF({ ...f, supplierId: v === "none" ? "" : v })} options={[{ value: "none", label: "No supplier" }, ...suppliers.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))]} error={errors.supplierId} />
        {item ? (
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch id="it-active" checked={f.active} onCheckedChange={(active) => setF({ ...f, active })} />
            <Label htmlFor="it-active">Still stocked (switch off to archive)</Label>
          </div>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

function MoveDialog({ business: b, item, kind: initial, onClose }: { business: Business; item: InventoryItem; kind: "received" | "used" | "adjusted"; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [kind, setKind] = useState(initial);
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [local, setLocal] = useState<string>();
  const manage = can(b, "inventory.manage");
  const n = num(qty);
  const after = Number.isNaN(n) ? null : item.onHand + (kind === "used" ? -n : n);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${movementLabel[kind]}: ${item.name}`}
      description={`${item.onHand} ${item.unit}${item.onHand === 1 ? "" : "s"} in stock at ${locationName(b, item.locationId)}.`}
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            if (Number.isNaN(n) || n === 0) return setLocal("Enter a whole number other than 0.");
            setLocal(undefined);
            const r = await run(() => moveStockAction(b.id, item.id, { kind, quantity: n, note: note || undefined }, item.version, key), { success: "Stock updated" });
            if (r) onClose();
          }}
        >
          Save
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        {manage ? <SelectInput id="mv-kind" label="What happened" value={kind} onChange={(v) => setKind(v as typeof kind)} options={[{ value: "used", label: "Used on a job" }, { value: "received", label: "Received a delivery" }, { value: "adjusted", label: "Correction (damaged, lost, found)" }]} /> : null}
        <TextInput id="mv-qty" label={kind === "adjusted" ? "Change (use a minus for less, like -2)" : "Quantity"} value={qty} onChange={setQty} error={local ?? errors.quantity} />
        {after !== null && !Number.isNaN(after) ? <p className={after <= item.reorderLevel ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>After this: {after} in stock{after <= item.reorderLevel ? " — below the reorder level" : ""}.</p> : null}
        <TextArea id="mv-note" label={kind === "adjusted" ? "Why" : "Note (optional)"} value={note} onChange={setNote} error={errors.note} maxLength={200} />
      </div>
    </ResponsiveDialog>
  );
}

function CountDialog({ business: b, items, onClose }: { business: Business; items: InventoryItem[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const locs = [...new Set(items.map((x) => x.locationId))].filter((l) => writableLocs(b).some((x) => x.id === l));
  const [loc, setLoc] = useState(locs[0] ?? "");
  const here = items.filter((x) => x.locationId === loc);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const changed = here.filter((x) => counts[x.id] !== undefined && counts[x.id] !== "" && num(counts[x.id]!) !== x.onHand);
  const bad = here.some((x) => counts[x.id] && (Number.isNaN(num(counts[x.id]!)) || num(counts[x.id]!) < 0));
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Count stock"
      description="Enter what's on the shelf. Only items you change are recorded, each as a count in the history."
      footer={
        <SubmitButton
          pending={pending}
          disabled={!changed.length || bad}
          onClick={async () => {
            const r = await run(() => countStockAction(b.id, { locationId: loc, counts: changed.map((x) => ({ itemId: x.id, counted: num(counts[x.id]!) })) }, key), { success: `${changed.length} count${changed.length === 1 ? "" : "s"} saved` });
            if (r) onClose();
          }}
        >
          Save {changed.length || ""} count{changed.length === 1 ? "" : "s"}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        {locs.length > 1 ? <SelectInput id="ct-loc" label="Location" value={loc} onChange={(v) => { setLoc(v); setCounts({}); }} options={locs.map((l) => ({ value: l, label: locationName(b, l) }))} /> : null}
        {errors.counts ? <p className="text-sm text-destructive" role="alert">{errors.counts}</p> : null}
        <ul className="divide-y">
          {here.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3 py-2">
              <Label htmlFor={`ct-${x.id}`} className="flex-1 font-normal">
                <span className="block font-medium">{x.name}</span>
                <span className="block text-xs text-muted-foreground">System: {x.onHand} {x.unit}{x.onHand === 1 ? "" : "s"}</span>
              </Label>
              <Input id={`ct-${x.id}`} inputMode="numeric" className="w-24" placeholder={String(x.onHand)} value={counts[x.id] ?? ""} onChange={(e) => setCounts({ ...counts, [x.id]: e.target.value })} aria-invalid={Boolean(counts[x.id] && Number.isNaN(num(counts[x.id]!)))} />
            </li>
          ))}
        </ul>
      </div>
    </ResponsiveDialog>
  );
}

// ---- Movements --------------------------------------------------------------------------------------------------------

export function MovementsScreen({ business: b, movements }: { business: Business; movements: StockMovement[] }) {
  const [kind, setKind] = useState("all");
  const rows = movements.filter((m) => kind === "all" || m.kind === kind);
  const columns: DataColumn<StockMovement>[] = [
    { id: "at", header: "When", sortable: true, sortValue: (m) => m.at, cell: (m) => formatInZone(m.at, "datetime", b.timeZone) },
    { id: "item", header: "Item", cell: (m) => <span className="flex flex-col"><span className="font-medium">{m.itemName}</span><span className="text-sm text-muted-foreground">{locationName(b, m.locationId)}</span></span> },
    { id: "kind", header: "What", cell: (m) => <span className="flex flex-col"><span>{movementLabel[m.kind]}{m.purchaseNumber ? ` · ${m.purchaseNumber}` : ""}</span>{m.note ? <span className="text-sm text-muted-foreground">{m.note}</span> : null}</span> },
    { id: "qty", header: "Change", align: "end", cell: (m) => <span className={m.quantity < 0 ? "text-destructive" : m.quantity > 0 ? "text-success" : undefined}>{m.kind === "opening" ? m.quantity : `${m.quantity > 0 ? "+" : ""}${m.quantity}`}</span> },
    { id: "bal", header: "Balance", align: "end", cell: (m) => `${m.balance} ${m.unit}${m.balance === 1 ? "" : "s"}` },
    { id: "by", header: "By", cell: (m) => m.by, hideOnMobile: true },
  ];
  return (
    <div className="space-y-6">
      <Toolbar>
        <FilterSelect label="What" value={kind} onChange={setKind} options={[{ value: "all", label: "Every movement" }, ...(Object.keys(movementLabel) as (keyof typeof movementLabel)[]).map((k) => ({ value: k, label: movementLabel[k] }))]} />
        {movements.length ? (
          <Button variant="outline" className="sm:ml-auto" onClick={() => downloadCsv(`${b.slug}-stock-movements.csv`, ["When", "Item", "Location", "What", "Change", "Balance", "By", "Note"], rows.map((m) => [m.at, m.itemName, locationName(b, m.locationId), movementLabel[m.kind], m.quantity, m.balance, m.by, m.note ?? m.purchaseNumber ?? ""]))}>
            <DownloadIcon aria-hidden />
            Export CSV
          </Button>
        ) : null}
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(m) => m.id} sortMode="client" caption="Stock movements" empty={<EmptyState icon={PackageIcon} title="No movements" description="Use, deliveries, corrections and counts show here." />} />
    </div>
  );
}

// ---- Purchases ---------------------------------------------------------------------------------------------------------

export function PurchasesScreen({ business: b, data, creating, preset }: { business: Business; data: InventoryOverview; creating: boolean; preset: string[] }) {
  const manage = can(b, "inventory.manage");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState<PurchaseRequest | null>(null);
  const [newOpen, setNewOpen] = useState(creating && manage);
  const rows = data.purchases.filter((p) => status === "all" || (status === "open" ? ["pending", "approved", "ordered"].includes(p.status) : p.status === status));
  const columns: DataColumn<PurchaseRequest>[] = [
    { id: "number", header: "Request", cell: (p) => <span className="flex flex-col items-start"><Button variant="link" className="h-auto min-h-11 p-0 sm:min-h-0" onClick={() => setOpen(p)}>{p.number}</Button><span className="text-sm text-muted-foreground">{p.supplierName}</span></span> },
    { id: "loc", header: "Location", cell: (p) => locationName(b, p.locationId), hideOnMobile: b.locations.length < 2 },
    { id: "items", header: "Items", cell: (p) => p.lines.map((l) => `${l.quantity} × ${l.itemName}`).join(", "), hideOnMobile: true },
    { id: "by", header: "Requested", sortable: true, sortValue: (p) => p.requestedOn, cell: (p) => <span className="flex flex-col"><span>{p.requestedBy.name}</span><span className="text-sm text-muted-foreground">{fmtDate(p.requestedOn, "dayMonth")}</span></span>, hideOnMobile: true },
    { id: "total", header: "Total", align: "end", sortable: true, sortValue: (p) => p.total.amountMinor, cell: (p) => <MoneyText value={p.total} /> },
    { id: "status", header: "Status", cell: (p) => <StatusBadge size="sm" {...purchaseBadge[p.status]} /> },
  ];
  const toApprove = data.purchases.filter((p) => p.next.some((n) => n.action === "approve" && !n.blockedBy));
  return (
    <div className="space-y-6">
      {toApprove.length ? (
        <Alert>
          <ShoppingCartIcon aria-hidden />
          <AlertTitle>{toApprove.length === 1 ? "One request waits for you" : `${toApprove.length} requests wait for you`}</AlertTitle>
          <AlertDescription>{toApprove.map((p) => `${p.number} from ${p.requestedBy.name} (${moneyOf(b, p.total.amountMinor)})`).join("; ")}</AlertDescription>
        </Alert>
      ) : null}
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "Any status" }, { value: "open", label: "Open" }, ...(Object.keys(purchaseBadge) as (keyof typeof purchaseBadge)[]).map((k) => ({ value: k, label: purchaseBadge[k].label }))]} />
        {manage ? (
          <Button className="sm:ml-auto" onClick={() => setNewOpen(true)} disabled={!data.suppliers.some((s) => s.active) || !data.items.length}>
            <ShoppingCartIcon aria-hidden />
            Request a purchase
          </Button>
        ) : null}
      </Toolbar>
      <DataTable columns={columns} rows={rows} getRowId={(p) => p.id} sortMode="client" caption="Purchase requests" empty={<EmptyState icon={ShoppingCartIcon} title={data.purchases.length ? "No requests match" : "No purchase requests"} description={data.purchases.length ? "Try another status." : "Request stock from a supplier; someone with approval rights approves it."} />} />
      {open ? <PurchaseDialog business={b} purchase={data.purchases.find((p) => p.id === open.id) ?? open} onClose={() => setOpen(null)} /> : null}
      {newOpen ? <NewPurchaseDialog business={b} data={data} preset={preset} onClose={() => setNewOpen(false)} /> : null}
    </div>
  );
}

function PurchaseDialog({ business: b, purchase: p, onClose }: { business: Business; purchase: PurchaseRequest; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const needsNote = p.next.some((n) => n.action === "reject" && !n.blockedBy);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${p.number} · ${p.supplierName}`}
      description={`${locationName(b, p.locationId)} · requested by ${p.requestedBy.name} on ${fmtDate(p.requestedOn, "dayMonth")}${p.neededBy ? ` · needed by ${fmtDate(p.neededBy, "dayMonth")}` : ""}`}
      footer={
        p.next.length ? (
          <div className="flex w-full flex-col gap-2">
            {p.next.some((n) => n.blockedBy) ? <p className="text-sm text-muted-foreground">{p.next.find((n) => n.blockedBy)!.blockedBy}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              {p.next.map((n) => (
                <SubmitButton
                  key={n.action}
                  variant={n.action === "reject" || n.action === "cancel" ? "outline" : "default"}
                  disabled={Boolean(n.blockedBy) || pending}
                  pending={pending && busy === n.action}
                  onClick={async () => {
                    setBusy(n.action);
                    const r = await run(() => purchaseStepAction(b.id, p.id, n.action, note, p.version), { success: `${p.number}: ${purchaseActionLabel[n.action].toLowerCase()}` });
                    setBusy(null);
                    if (r) onClose();
                  }}
                >
                  {n.action === "receive" ? <TruckIcon aria-hidden /> : null}
                  {purchaseActionLabel[n.action]}
                </SubmitButton>
              ))}
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <StatusBadge {...purchaseBadge[p.status]} />
        <ul className="divide-y rounded-control border">
          {p.lines.map((l) => (
            <li key={l.itemId} className="flex items-center justify-between gap-2 p-3 text-sm">
              <span>
                {l.quantity} × {l.itemName} <span className="text-muted-foreground">at <MoneyText value={l.unitCost} /></span>
              </span>
              <MoneyText value={l.total} />
            </li>
          ))}
          <li className="flex items-center justify-between p-3 font-semibold">
            <span>Total</span>
            <MoneyText value={p.total} />
          </li>
        </ul>
        {p.note ? <p className="rounded-control bg-muted p-3 text-sm">{p.note}</p> : null}
        {p.decision?.note ? <p className="text-sm text-muted-foreground">{p.decision.by}: “{p.decision.note}”</p> : null}
        {needsNote ? <TextArea id="pr-note" label="Note (required to reject)" value={note} onChange={setNote} error={errors.note} maxLength={300} /> : null}
        <AuditTrail business={b} entries={p.history} />
      </div>
    </ResponsiveDialog>
  );
}

function NewPurchaseDialog({ business: b, data, preset, onClose }: { business: Business; data: InventoryOverview; preset: string[]; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const presetItems = data.items.filter((x) => preset.includes(x.id));
  const locs = writableLocs(b).filter((l) => data.items.some((x) => x.locationId === l.id));
  const [loc, setLoc] = useState(presetItems[0]?.locationId ?? locs[0]?.id ?? "");
  const suppliers = data.suppliers.filter((s) => s.active);
  const [supplierId, setSupplierId] = useState(presetItems[0]?.supplierId ?? suppliers[0]?.id ?? "");
  const [qty, setQty] = useState<Record<string, string>>(Object.fromEntries(presetItems.filter((x) => x.locationId === loc).map((x) => [x.id, String(x.reorderQty)])));
  const [neededBy, setNeededBy] = useState("");
  const [note, setNote] = useState("");
  const here = data.items.filter((x) => x.active && x.locationId === loc);
  const lines = here.filter((x) => qty[x.id] && num(qty[x.id]!) > 0).map((x) => ({ itemId: x.id, quantity: num(qty[x.id]!) }));
  const total = lines.reduce((n, l) => n + l.quantity * (here.find((x) => x.id === l.itemId)?.unitCost.amountMinor ?? 0), 0);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Request a purchase"
      description={can(b, "purchasing.approve") ? "Someone else with approval rights approves it." : "Finance or an admin approves it."}
      footer={
        <SubmitButton
          pending={pending}
          disabled={!lines.length}
          onClick={async () => {
            const r = await run(() => createPurchaseAction(b.id, { supplierId, locationId: loc, lines, neededBy, note }, key), { success: "Purchase request sent for approval" });
            if (r) onClose();
          }}
        >
          Send for approval ({moneyOf(b, total)})
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {locs.length > 1 ? <SelectInput id="np-loc" label="Location" value={loc} onChange={(v) => { setLoc(v); setQty({}); }} options={locs.map((l) => ({ value: l.id, label: l.name }))} error={errors.locationId} /> : null}
          <SelectInput id="np-sup" label="Supplier" value={supplierId} onChange={setSupplierId} options={suppliers.map((s) => ({ value: s.id, label: `${s.name} (${s.leadDays} day${s.leadDays === 1 ? "" : "s"})` }))} error={errors.supplierId} />
          <DateInput id="np-need" label="Needed by (optional)" value={neededBy} onChange={setNeededBy} error={errors.neededBy} />
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Quantities</legend>
          {errors.lines ? <p className="text-sm text-destructive" role="alert">{errors.lines}</p> : null}
          <ul className="divide-y">
            {here.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 py-2">
                <Label htmlFor={`np-${x.id}`} className="flex-1 font-normal">
                  <span className="block font-medium">{x.name}{x.supplierId === supplierId ? null : <span className="ml-1 text-xs text-muted-foreground">(other supplier)</span>}</span>
                  <span className={x.low ? "block text-xs text-destructive" : "block text-xs text-muted-foreground"}>
                    {x.onHand} in stock · reorder at {x.reorderLevel}{x.onOrder ? ` · ${x.onOrder} on order` : ""}
                  </span>
                </Label>
                <Input id={`np-${x.id}`} inputMode="numeric" className="w-24" placeholder="0" value={qty[x.id] ?? ""} onChange={(e) => setQty({ ...qty, [x.id]: e.target.value })} />
              </li>
            ))}
          </ul>
        </fieldset>
        <TextArea id="np-note" label="Note (optional)" value={note} onChange={setNote} maxLength={300} />
      </div>
    </ResponsiveDialog>
  );
}

// ---- Suppliers -------------------------------------------------------------------------------------------------------

export function SuppliersScreen({ business: b, suppliers }: { business: Business; suppliers: Supplier[] }) {
  const manage = can(b, "inventory.manage");
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const columns: DataColumn<Supplier>[] = [
    { id: "name", header: "Supplier", sortable: true, sortValue: (s) => s.name, cell: (s) => <span className="flex flex-col"><span className="font-medium">{s.name}{s.active ? null : <Badge variant="outline" className="ml-2">Inactive</Badge>}</span><span className="text-sm text-muted-foreground">{s.categories.join(", ")}</span></span> },
    { id: "contact", header: "Contact", cell: (s) => <span className="flex flex-col text-sm">{s.contact ? <span>{s.contact}</span> : null}{s.email ? <a href={`mailto:${s.email}`} className="text-primary underline-offset-4 hover:underline">{s.email}</a> : null}{s.phone ? <span className="text-muted-foreground">{s.phone}</span> : null}</span>, hideOnMobile: true },
    { id: "lead", header: "Lead time", align: "end", sortable: true, sortValue: (s) => s.leadDays, cell: (s) => `${s.leadDays} day${s.leadDays === 1 ? "" : "s"}` },
    { id: "open", header: "Open orders", align: "end", cell: (s) => s.openOrders || "—" },
    ...(manage ? [{ id: "edit", header: <span className="sr-only">Actions</span>, align: "end" as const, cell: (s: Supplier) => <Button size="sm" variant="ghost" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}><PencilIcon aria-hidden /></Button> }] : []),
  ];
  return (
    <div className="space-y-6">
      {manage ? (
        <Toolbar>
          <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
            <TruckIcon aria-hidden />
            Add supplier
          </Button>
        </Toolbar>
      ) : null}
      <DataTable columns={columns} rows={suppliers} getRowId={(s) => s.id} sortMode="client" caption="Suppliers" empty={<EmptyState icon={TruckIcon} title="No suppliers yet" description="Add who you buy from, so purchase requests can go to them." />} />
      {editing ? <SupplierDialog business={b} supplier={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function SupplierDialog({ business: b, supplier: s, onClose }: { business: Business; supplier?: Supplier; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [f, setF] = useState({ name: s?.name ?? "", contact: s?.contact ?? "", email: s?.email ?? "", phone: s?.phone ?? "", categories: s?.categories.join(", ") ?? "", leadDays: String(s?.leadDays ?? 3), active: s?.active ?? true });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={s ? `Edit ${s.name}` : "Add supplier"}
      footer={
        <SubmitButton
          pending={pending}
          onClick={async () => {
            const input = { name: f.name, contact: f.contact || undefined, email: f.email || undefined, phone: f.phone || undefined, categories: f.categories.split(",").map((c) => c.trim()).filter(Boolean), leadDays: Number.isNaN(num(f.leadDays)) ? -1 : num(f.leadDays) };
            const r = s ? await run(() => updateSupplierAction(b.id, s.id, { ...input, active: f.active }, s.version), { success: "Supplier saved" }) : await run(() => createSupplierAction(b.id, input, key), { success: "Supplier added" });
            if (r) onClose();
          }}
        >
          Save supplier
        </SubmitButton>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput id="sp-name" label="Name" value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} maxLength={80} />
        <TextInput id="sp-contact" label="Contact (optional)" value={f.contact} onChange={(contact) => setF({ ...f, contact })} maxLength={80} />
        <TextInput id="sp-email" label="Email (optional)" type="email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} maxLength={120} />
        <TextInput id="sp-phone" label="Phone (optional)" value={f.phone} onChange={(phone) => setF({ ...f, phone })} maxLength={40} />
        <TextInput id="sp-cat" label="Categories" value={f.categories} onChange={(categories) => setF({ ...f, categories })} description="Separate with commas." maxLength={200} />
        <TextInput id="sp-lead" label="Lead time (days)" type="number" value={f.leadDays} onChange={(leadDays) => setF({ ...f, leadDays })} error={errors.leadDays} />
        {s ? (
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch id="sp-active" checked={f.active} onCheckedChange={(active) => setF({ ...f, active })} />
            <Label htmlFor="sp-active">Active</Label>
          </div>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

