"use client";

// HCL-07 Grocery Manager: staff requests → household review → approved list → shopping list with a shopper →
// purchased → receipt → inventory and expenses. Group by store, category, priority, budget or menu.
// M3: the inventory is the pantry (low-stock levels); full HomeConnect adds its own tabs (budgets, recurring orders).

import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveIcon, ArrowLeftIcon, CheckIcon, PackageIcon, PlusIcon, ShoppingCartIcon, WalletIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";
import { ComboboxField, PersonField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { useOnline } from "@/hooks/use-online";
import type { GroceryItem, HcPerson, HouseholdExpense, InventoryEntry, Money, ShoppingListDetail, ShoppingListSummary } from "@/lib/api/domains/home-connect/types";
import type { Problem, Result } from "@/lib/api/problem";
import { adjustInventoryAction, setInventoryLowAtAction, createListAction, requestFromInventoryAction, reviewGroceriesAction } from "../actions";
import { categoryLabel, fmtDate, fmtMoney, groceryBadge, listBadge, locationLabel, mealLabel, paidByLabel, priorityLabel, problemText, unitLabel } from "../labels";
import { HcLiveRefresh, newKey, PlainSelect, useHcAction } from "./HcClient";
import { GroceryItemDialog, ListDetail } from "./GroceryParts";

type Tab = "requests" | "lists" | "inventory" | "expenses";
type GroupBy = "status" | "store" | "category" | "priority" | "budget" | "menu";
type Ctx = { campId: string; hcBase: string; householdId: string; currency: string; manager: boolean; today: string; base: string; /** M3 full HomeConnect: pantry low-stock levels. */ full?: boolean };

const groupLabel: Record<GroupBy, string> = { status: "Status", store: "Store", category: "Category", priority: "Priority", budget: "Budget", menu: "Menu" };
const STATUS_ORDER = ["requested", "approved", "on_list", "purchased", "not_available", "rejected"] as const;

export function GroceriesScreen({
  ctx,
  tab,
  groupBy,
  listStatus,
  month,
  items,
  stores,
  budgetLabels,
  people,
  lists,
  list,
  inventory,
  expenses,
  extraTabs,
  extra,
}: {
  ctx: Ctx;
  tab: Tab | (string & {});
  groupBy: GroupBy;
  listStatus: "active" | "reconciled";
  month: string;
  items: GroceryItem[];
  stores: string[];
  budgetLabels: string[];
  people: HcPerson[];
  lists: ShoppingListSummary[];
  list: ShoppingListDetail | null;
  inventory: Result<InventoryEntry[]> | null;
  expenses: Result<{ items: HouseholdExpense[]; total: Money; months: string[] }> | null;
  /** M3: more grocery tabs (full HomeConnect). `extra` renders when one of them is open. */
  extraTabs?: { id: string; label: string; count?: number }[];
  extra?: ReactNode;
}) {
  const online = useOnline();
  const path = usePathname();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [making, setMaking] = useState(false);
  const toReview = items.filter((i) => i.status === "requested").length;
  const approved = items.filter((i) => i.status === "approved");

  return (
    <div className="grid gap-4">
      <HcLiveRefresh householdIds={[ctx.householdId]} />
      {!online ? <OfflineBanner message="You’re offline. Showing groceries as they were when you last loaded them. Purchase ticks on a list you’re shopping are saved on this device." /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Grocery views"
          active={tab}
          tabs={[
            { id: "requests", label: "Requests and approved", href: path, count: toReview || undefined },
            { id: "lists", label: "Shopping lists", href: `${path}?tab=lists` },
            { id: "inventory", label: ctx.full ? "Pantry" : "Inventory", href: `${path}?tab=inventory` },
            { id: "expenses", label: "Purchase history", href: `${path}?tab=expenses` },
            ...(extraTabs ?? []).map((t) => ({ id: t.id, label: t.label, href: `${path}?tab=${t.id}`, count: t.count })),
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-11" disabled={!online} onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden /> Add item
          </Button>
          {ctx.manager ? (
            <Button className="min-h-11" disabled={!online || !approved.length} title={!approved.length ? "Approve some items first." : undefined} onClick={() => setMaking(true)}>
              <ShoppingCartIcon aria-hidden /> New shopping list
            </Button>
          ) : null}
        </div>
      </div>

      {extraTabs?.some((t) => t.id === tab) ? extra : null}

      {tab === "requests" ? <RequestsTab ctx={ctx} items={items} groupBy={groupBy} online={online} onGroup={(g) => router.push(`${path}?group=${g}`)} /> : null}

      {tab === "lists" ? (
        list ? (
          <div className="grid gap-3">
            <ButtonLink href={`${path}?tab=lists`} variant="ghost" className="min-h-11 w-fit">
              <ArrowLeftIcon aria-hidden className="size-4" />
              All lists
            </ButtonLink>
            <ListDetail ctx={{ campId: ctx.campId, currency: ctx.currency, staff: false, manager: ctx.manager, online }} detail={list} />
          </div>
        ) : (
          <div className="grid gap-3">
            <NavTabs
              label="List status"
              active={listStatus}
              scroll
              tabs={[
                { id: "active", label: "Active", href: `${path}?tab=lists` },
                { id: "reconciled", label: "Done", href: `${path}?tab=lists&lists=reconciled` },
              ]}
            />
            {lists.length ? (
              <ItemGroup className="gap-2">
                {lists.map((l) => (
                  <Item key={l.id} variant="outline" render={<Link href={`${path}?tab=lists${listStatus === "reconciled" ? "&lists=reconciled" : ""}&list=${l.id}`} />}>
                    <ItemContent>
                      <ItemTitle>
                        {l.title}
                        <StatusBadge status={listBadge[l.status].status} label={listBadge[l.status].label} size="sm" />
                      </ItemTitle>
                      <ItemDescription>
                        {l.shopper.name}
                        {l.store ? ` · ${l.store}` : ""} · due {fmtDate(l.dueDate, "dayMonth")} · {l.bought} of {l.total} bought
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <span className="text-sm tabular">{fmtMoney(l.actualTotal.amountMinor ? l.actualTotal : l.estimatedTotal)}</span>
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <EmptyState
                icon={listStatus === "reconciled" ? ArchiveIcon : ShoppingCartIcon}
                title={listStatus === "reconciled" ? "No finished lists yet" : "No shopping lists"}
                description={listStatus === "reconciled" ? "Reconciled lists stay here as purchase history." : "Approve requested items, then make a shopping list and assign a shopper."}
              />
            )}
          </div>
        )
      ) : null}

      {tab === "inventory" && inventory ? (
        inventory.ok ? (
          <InventoryTab ctx={ctx} entries={inventory.data} online={online} />
        ) : (
          <TabDenied problem={inventory.problem} base={ctx.hcBase} />
        )
      ) : null}

      {tab === "expenses" && expenses ? (
        expenses.ok ? (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-56">
                <PlainSelect
                  id="exp-month"
                  label="Month"
                  value={month || expenses.data.months[0] || ""}
                  onChange={(v) => router.push(`${path}?tab=expenses&month=${v}`)}
                  options={expenses.data.months.map((m) => ({ value: m, label: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`)) }))}
                />
              </div>
              <p className="text-sm">
                Total <span className="font-semibold tabular">{fmtMoney(expenses.data.total)}</span>
              </p>
            </div>
            <DataTable
              rows={expenses.data.items}
              getRowId={(x) => x.id}
              empty={<EmptyState icon={WalletIcon} title="No purchases this month" description="Reconciled shopping lists are recorded here as household expenses." className="border-0" />}
              columns={[
                { id: "date", header: "Date", cell: (x) => fmtDate(x.date) },
                {
                  id: "list",
                  header: "List",
                  cell: (x) => (
                    <Link href={`${path}?tab=lists&lists=reconciled&list=${x.listId}`} className="underline-offset-4 hover:underline">
                      {x.listTitle}
                    </Link>
                  ),
                },
                { id: "store", header: "Store", cell: (x) => x.store ?? "", hideOnMobile: true },
                { id: "paid", header: "Paid by", cell: (x) => paidByLabel[x.paidBy], hideOnMobile: true },
                { id: "amount", header: "Amount", align: "end", cell: (x) => <span className="tabular">{fmtMoney(x.amount)}</span> },
              ]}
            />
          </div>
        ) : (
          <TabDenied problem={expenses.problem} base={ctx.hcBase} />
        )
      ) : null}

      {adding ? <GroceryItemDialog campId={ctx.campId} currency={ctx.currency} stores={stores} budgetLabels={budgetLabels} onClose={() => setAdding(false)} /> : null}
      {making ? <NewListDialog ctx={ctx} approved={approved} people={people} stores={stores} onClose={() => setMaking(false)} /> : null}
    </div>
  );
}

function TabDenied({ problem, base }: { problem: Problem; base: string }) {
  return problem.status === 403 ? <PermissionDenied reason={problem.detail} backHref={`${base}/groceries`} backLabel="Go to Groceries" /> : <p className="text-sm text-destructive">{problemText(problem)}</p>;
}

// ---- Requests and approved -----------------------------------------------------------------------------------

function keyOf(i: GroceryItem, g: GroupBy): string {
  switch (g) {
    case "status":
      return groceryBadge[i.status].label;
    case "store":
      return i.store ?? "Any store";
    case "category":
      return categoryLabel[i.category];
    case "priority":
      return priorityLabel[i.priority];
    case "budget":
      return i.budgetLabel ?? "No budget";
    case "menu":
      return i.mealEntry ? `${fmtDate(i.mealEntry.date, "weekday")} ${mealLabel[i.mealEntry.meal].toLowerCase()}: ${i.mealEntry.title}` : "Not for a planned meal";
  }
}

function RequestsTab({ ctx, items, groupBy, online, onGroup }: { ctx: Ctx; items: GroceryItem[]; groupBy: GroupBy; online: boolean; onGroup: (g: GroupBy) => void }) {
  const { exec, busy } = useHcAction();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState<GroceryItem[] | null>(null);
  const shown = items.filter((i) => i.status !== "purchased" && i.status !== "rejected");
  const done = items.filter((i) => i.status === "purchased" || i.status === "rejected").slice(0, 20);
  const requested = shown.filter((i) => i.status === "requested");
  const groups = new Map<string, GroceryItem[]>();
  const sorted = [...shown].sort((a, b) => (groupBy === "status" ? STATUS_ORDER.indexOf(a.status as never) - STATUS_ORDER.indexOf(b.status as never) : 0) || (a.priority === "urgent" ? -1 : 0) - (b.priority === "urgent" ? -1 : 0));
  for (const i of sorted) groups.set(keyOf(i, groupBy), [...(groups.get(keyOf(i, groupBy)) ?? []), i]);
  const selected = requested.filter((i) => picked.has(i.id));

  const approve = (list: GroceryItem[]) =>
    exec("approve", () => reviewGroceriesAction({ campId: ctx.campId, key: newKey(), decisions: list.map((i) => ({ itemId: i.id, version: i.version, decision: "approve" as const })) }), {
      success: `${list.length} ${list.length === 1 ? "item" : "items"} approved`,
      onOk: () => setPicked(new Set()),
    });

  if (!items.length)
    return (
      <EmptyState icon={ShoppingCartIcon} title="No grocery items yet" description="Staff requests and items you add show here. Add an item or wait for a request." />
    );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-56">
          <PlainSelect id="group" label="Group by" value={groupBy} onChange={(v) => onGroup(v as GroupBy)} options={(Object.keys(groupLabel) as GroupBy[]).map((g) => ({ value: g, label: groupLabel[g] }))} />
        </div>
        {ctx.manager && requested.length ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Review selected">
            <Button className="min-h-11" disabled={!online || busy !== null} onClick={() => void approve(selected.length ? selected : requested)}>
              <CheckIcon aria-hidden /> {selected.length ? `Approve ${selected.length} selected` : `Approve all ${requested.length}`}
            </Button>
            <Button variant="outline" className="min-h-11" disabled={!online || !selected.length} onClick={() => setRejecting(selected)}>
              <XIcon aria-hidden /> Reject selected
            </Button>
          </div>
        ) : null}
      </div>
      {!ctx.manager && requested.length ? <p className="text-sm text-muted-foreground">Only household managers can review requests.</p> : null}

      {[...groups.entries()].map(([label, list]) => (
        <SectionCard key={label} title={label} headingLevel={3}>
          <ul className="grid gap-1">
            {list.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 border-b py-2 last:border-0">
                {ctx.manager && i.status === "requested" ? (
                  <Checkbox
                    aria-label={`Select ${i.name}`}
                    className="size-5"
                    checked={picked.has(i.id)}
                    onCheckedChange={(on) =>
                      setPicked((p) => {
                        const n = new Set(p);
                        if (on) n.add(i.id);
                        else n.delete(i.id);
                        return n;
                      })
                    }
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {i.name} · {i.quantity} {unitLabel[i.unit]}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {i.requestedBy.name}
                    {i.store && groupBy !== "store" ? ` · ${i.store}` : ""}
                    {i.estimatedCost ? ` · about ${fmtMoney(i.estimatedCost)}` : ""}
                    {i.mealEntry && groupBy !== "menu" ? ` · for ${i.mealEntry.title}` : ""}
                  </p>
                  {i.note ? <p className="text-sm text-muted-foreground">“{i.note}”</p> : null}
                </div>
                {i.priority === "urgent" && groupBy !== "priority" ? <StatusBadge status="urgent" label="Urgent" size="sm" /> : null}
                {groupBy !== "status" ? <StatusBadge status={groceryBadge[i.status].status} label={groceryBadge[i.status].label} size="sm" /> : null}
                {ctx.manager && i.status === "requested" ? (
                  <span className="flex gap-1">
                    <Button size="sm" variant="outline" className="min-h-11" disabled={!online || busy !== null} onClick={() => void approve([i])} aria-label={`Approve ${i.name}`}>
                      <CheckIcon aria-hidden />
                    </Button>
                    <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setRejecting([i])} aria-label={`Reject ${i.name}`}>
                      <XIcon aria-hidden />
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      ))}

      {done.length ? (
        <SectionCard title="Recently bought or rejected" headingLevel={3}>
          <ul className="grid gap-1 text-sm">
            {done.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2">
                <span>
                  {i.name} · {i.quantity} {unitLabel[i.unit]}
                  {i.rejectReason ? <span className="text-muted-foreground"> · {i.rejectReason}</span> : null}
                </span>
                <StatusBadge status={groceryBadge[i.status].status} label={groceryBadge[i.status].label} size="sm" />
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      {rejecting ? <RejectDialog campId={ctx.campId} items={rejecting} onClose={() => setRejecting(null)} onDone={() => setPicked(new Set())} /> : null}
    </div>
  );
}

const rejectSchema = z.object({ reason: z.string().max(200) });

function RejectDialog({ campId, items, onClose, onDone }: { campId: string; items: GroceryItem[]; onClose: () => void; onDone: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof rejectSchema>>({ resolver: zodResolver(rejectSchema), defaultValues: { reason: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("reject", () => reviewGroceriesAction({ campId, key, decisions: items.map((i) => ({ itemId: i.id, version: i.version, decision: "reject" as const, reason: v.reason || undefined })) }), {
      success: `${items.length === 1 ? "Item" : `${items.length} items`} not approved. The requester can see why.`,
    });
    if (r.ok) {
      onDone();
      onClose();
    }
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={items.length === 1 ? `Don’t approve ${items[0]!.name}?` : `Don’t approve ${items.length} items?`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-reject" pending={busy === "reject"} className="min-h-11">
            Don’t approve
          </SubmitButton>
        </>
      }
    >
      <form id="hc-reject" noValidate onSubmit={save} className="py-2">
        <TextareaField control={form.control} name="reason" label="Reason (optional)" rows={2} placeholder="For example, We still have some" />
      </form>
    </ResponsiveDialog>
  );
}

// ---- New shopping list ---------------------------------------------------------------------------------------

const listSchema = z.object({
  title: z.string().trim().min(1, "Name the list.").max(80),
  shopperId: z.string().min(1, "Choose who shops."),
  store: z.string().max(60),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  budget: z.number().int().min(0).nullable(),
});

function NewListDialog({ ctx, approved, people, stores, onClose }: { ctx: Ctx; approved: GroceryItem[]; people: HcPerson[]; stores: string[]; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const [ids, setIds] = useState<Set<string>>(new Set(approved.map((i) => i.id)));
  const [idsError, setIdsError] = useState<string | null>(null);
  const shoppers = people.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.kind === "staff" ? `${p.name} (staff)` : p.name }));
  const form = useForm<z.infer<typeof listSchema>>({ resolver: zodResolver(listSchema), defaultValues: { title: `Shopping ${fmtDate(ctx.today, "dayMonth")}`, shopperId: "", store: "", dueDate: ctx.today, budget: null } });
  const save = form.handleSubmit(async (v) => {
    if (!ids.size) return setIdsError("Choose at least one item.");
    const r = await exec(
      "list",
      () => createListAction({ campId: ctx.campId, key, list: { title: v.title, itemIds: [...ids], shopperId: v.shopperId, store: v.store || undefined, dueDate: v.dueDate, budget: v.budget ? { amountMinor: v.budget, currency: ctx.currency } : undefined } }),
      {
        success: (l) => `List created. ${l.shopper.name} has been notified.`,
        onProblem: (p) => {
          const e = p.errors?.find((x) => x.field.endsWith("shopperId"));
          if (e) form.setError("shopperId", { message: e.message });
          return !!e;
        },
      },
    );
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New shopping list"
      description="Staff can shop only if their role allows it. They see the list in their workspace."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-list" pending={busy === "list"} className="min-h-11">
            Create list
          </SubmitButton>
        </>
      }
    >
      <form id="hc-list" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="title" label="List name" />
        <PersonField control={form.control} name="shopperId" label="Shopper" people={shoppers} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ComboboxField control={form.control} name="store" label="Store (optional)" options={stores.map((s) => ({ value: s, label: s }))} placeholder="Choose a store" />
          <DateField control={form.control} name="dueDate" label="Shop by" />
        </div>
        <MoneyField control={form.control} name="budget" label="Budget (optional)" currency={ctx.currency} />
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-medium">Items</legend>
          {approved.map((i) => (
            <label key={i.id} className="flex min-h-11 items-center gap-3 text-sm">
              <Checkbox
                checked={ids.has(i.id)}
                onCheckedChange={(on) => {
                  setIdsError(null);
                  setIds((s) => {
                    const n = new Set(s);
                    if (on) n.add(i.id);
                    else n.delete(i.id);
                    return n;
                  });
                }}
              />
              {i.name} · {i.quantity} {unitLabel[i.unit]}
              {i.store ? <span className="text-muted-foreground">· {i.store}</span> : null}
            </label>
          ))}
          {idsError ? <p className="text-sm text-destructive">{idsError}</p> : null}
        </fieldset>
      </form>
    </ResponsiveDialog>
  );
}

// ---- Inventory -----------------------------------------------------------------------------------------------

const isLow = (e: InventoryEntry) => e.lowAt !== undefined && e.quantity <= e.lowAt;

function InventoryTab({ ctx, entries, online }: { ctx: Ctx; entries: InventoryEntry[]; online: boolean }) {
  const { exec, busy } = useHcAction();
  const [editing, setEditing] = useState<InventoryEntry | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const low = entries.filter(isLow);
  const rows = lowOnly ? low : entries;
  return (
    <>
      {low.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border bg-card p-4">
          <p className="text-sm">
            <span className="font-medium">{low.length === 1 ? "1 item is low in stock" : `${low.length} items are low in stock`}</span>
            <span className="text-muted-foreground">: {low.map((e) => e.name).join(", ")}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="min-h-11" aria-pressed={lowOnly} onClick={() => setLowOnly((v) => !v)}>
              {lowOnly ? "Show everything" : "Show low items"}
            </Button>
            {ctx.manager ? (
              <Button
                className="min-h-11"
                disabled={!online || busy !== null}
                onClick={() =>
                  void exec("req:low", async () => {
                    let last: Awaited<ReturnType<typeof requestFromInventoryAction>> = { ok: true, data: undefined as never };
                    for (const e of low) {
                      last = await requestFromInventoryAction({ campId: ctx.campId, key: newKey(), entryId: e.id });
                      if (!last.ok && last.problem.code !== "duplicate") return last;
                    }
                    return last.ok || last.problem.code === "duplicate" ? { ok: true as const, data: undefined } : last;
                  }, { success: "Low items added to the approved list" })
                }
              >
                <ShoppingCartIcon aria-hidden /> Buy all low items
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      <DataTable
        rows={rows}
        getRowId={(e) => e.id}
        empty={<EmptyState icon={PackageIcon} title="Inventory is empty" description="Reconciled purchases are added here. Adjust quantities as things are used." className="border-0" />}
        columns={[
          { id: "name", header: "Item", cell: (e) => <span className="font-medium">{e.name}</span> },
          {
            id: "qty",
            header: "Quantity",
            cell: (e) => (
              <span className="flex flex-wrap items-center gap-2">
                <span className={e.quantity === 0 ? "text-destructive" : undefined}>
                  {e.quantity} {unitLabel[e.unit]}
                </span>
                {isLow(e) ? <StatusBadge status={e.quantity === 0 ? "overdue" : "pending"} label={e.quantity === 0 ? "Out" : "Low"} size="sm" /> : null}
              </span>
            ),
          },
          ...(ctx.full ? [{ id: "low", header: "Low at", cell: (e: InventoryEntry) => (e.lowAt !== undefined ? `${e.lowAt} ${unitLabel[e.unit]}` : "Not set"), hideOnMobile: true }] : []),
          { id: "loc", header: "Where", cell: (e) => locationLabel[e.location] },
          { id: "last", header: "Last bought", cell: (e) => (e.lastPurchasedAt ? fmtDate(e.lastPurchasedAt.slice(0, 10), "dayMonth") : ""), hideOnMobile: true },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (e) => (
              <span className="flex justify-end gap-1">
                <Button size="sm" variant="outline" className="min-h-11" disabled={!online} onClick={() => setEditing(e)}>
                  Adjust
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-11"
                  disabled={!online || busy !== null}
                  onClick={() => void exec(`req:${e.id}`, () => requestFromInventoryAction({ campId: ctx.campId, key: newKey(), entryId: e.id }), { success: `${e.name} added to the approved list` })}
                >
                  Buy more
                </Button>
              </span>
            ),
          },
        ]}
      />
      {editing ? <AdjustDialog campId={ctx.campId} entry={editing} full={ctx.full} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

const adjustSchema = z.object({
  quantity: z.string().refine((v) => v !== "" && Number(v) >= 0 && Number(v) <= 9999, "Enter 0 or more."),
  lowAt: z.string().refine((v) => v === "" || (Number(v) >= 0 && Number(v) <= 9999), "Enter 0 or more, or leave it empty."),
});

function AdjustDialog({ campId, entry, full, onClose }: { campId: string; entry: InventoryEntry; full?: boolean; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const form = useForm<z.infer<typeof adjustSchema>>({ resolver: zodResolver(adjustSchema), defaultValues: { quantity: String(entry.quantity), lowAt: entry.lowAt !== undefined ? String(entry.lowAt) : "" } });
  const save = form.handleSubmit(async (v) => {
    const lowAt = v.lowAt === "" ? null : Number(v.lowAt);
    const lowChanged = full && lowAt !== (entry.lowAt ?? null);
    const qtyChanged = Number(v.quantity) !== entry.quantity;
    const r = await exec(
      "adj",
      async () => {
        let version = entry.version;
        if (qtyChanged) {
          const q = await adjustInventoryAction({ campId, entryId: entry.id, version, quantity: Number(v.quantity) });
          if (!q.ok) return q;
          version = q.data.version;
        }
        if (lowChanged) return setInventoryLowAtAction({ campId, entryId: entry.id, version, lowAt });
        return { ok: true as const, data: undefined };
      },
      { success: full ? "Pantry updated" : "Inventory updated" },
    );
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Adjust ${entry.name}`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-adj" pending={busy === "adj"} className="min-h-11">
            Save
          </SubmitButton>
        </>
      }
    >
      <form id="hc-adj" noValidate onSubmit={save} className="py-2">
        <div className="grid gap-4">
          <TextField control={form.control} name="quantity" label={`Quantity (${unitLabel[entry.unit]})`} inputMode="decimal" />
          {full ? <TextField control={form.control} name="lowAt" label={`Low-stock level (${unitLabel[entry.unit]}, optional)`} description="At or below this, the item shows as low." inputMode="decimal" /> : null}
        </div>
      </form>
    </ResponsiveDialog>
  );
}
