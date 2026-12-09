"use client";

// Grocery parts shared by HCL-07 and STF-03: the item form (request or add) and the shopping-list detail with
// purchase ticks (queue offline), "Finish shopping", the receipt upload and (managers) reconcile into inventory
// and household expenses.

import { zodResolver } from "@hookform/resolvers/zod";
import { ReceiptIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";
import { ComboboxField } from "@/components/forms/fields-choice";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import type { InventoryLocation, ListItem, PaidBy, ShoppingListDetail } from "@/lib/api/domains/home-connect/types";
import { makeUploader } from "@/lib/uploads/upload";
import { cn } from "@/lib/utils";
import { attachReceiptAction, completeListAction, createGroceryAction, purchaseAction, reconcileAction, staffRequestItemAction } from "../actions";
import { CATEGORIES, categoryLabel, fmtDate, fmtMoney, listBadge, locationLabel, paidByLabel, priorityLabel, problemText, UNITS, unitLabel } from "../labels";
import { newKey, PlainSelect, useHcAction, useHcOutbox, type HcPayload } from "./HcClient";

// ---- Item form -----------------------------------------------------------------------------------------------

const itemSchema = z.object({
  name: z.string().trim().min(1, "Enter the item.").max(80),
  quantity: z.string().refine((v) => Number(v) > 0 && Number(v) <= 9999, "Enter a quantity."),
  unit: z.enum(["each", "pack", "kg", "g", "l", "ml", "dozen", "bunch"]),
  store: z.string().max(60),
  category: z.enum(["produce", "dairy", "meat_fish", "bakery", "pantry", "frozen", "household", "personal_care", "other"]),
  priority: z.enum(["low", "normal", "urgent"]),
  budgetLabel: z.string().max(40),
  cost: z.number().int().min(0).nullable(),
  note: z.string().max(300),
});
type ItemValues = z.infer<typeof itemSchema>;

/** "Add item" (household, goes straight to approved for managers) or "Request item" (staff, waits for review). */
export function GroceryItemDialog({ campId, currency, stores, budgetLabels, householdId, onClose }: { campId: string; currency: string; stores: string[]; budgetLabels: string[]; householdId?: string; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const staff = !!householdId;
  const form = useForm<ItemValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: { name: "", quantity: "1", unit: "each", store: "", category: "produce", priority: "normal", budgetLabel: "", cost: null, note: "" },
  });
  const save = form.handleSubmit(async (v) => {
    const item = {
      name: v.name,
      quantity: Number(v.quantity),
      unit: v.unit,
      store: v.store || undefined,
      category: v.category,
      priority: v.priority,
      budgetLabel: v.budgetLabel || undefined,
      estimatedCost: v.cost ? { amountMinor: v.cost, currency } : undefined,
      note: v.note || undefined,
    };
    const r = staff
      ? await exec("item", () => staffRequestItemAction({ campId, key, item: { ...item, householdId } }), { success: "Requested. The household will review it." })
      : await exec("item", () => createGroceryAction({ campId, key, item }), { success: (g) => (g.status === "requested" ? "Added for a manager to review" : "Added to the approved list") });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={staff ? "Request an item" : "Add an item"}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-item" pending={busy === "item"} className="min-h-11">
            {staff ? "Send request" : "Add item"}
          </SubmitButton>
        </>
      }
    >
      <form id="hc-item" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="name" label="Item" placeholder="For example, Basmati rice" />
        <div className="grid grid-cols-2 gap-4">
          <TextField control={form.control} name="quantity" label="Quantity" inputMode="decimal" placeholder="1" />
          <SelectField control={form.control} name="unit" label="Unit" options={UNITS.map((u) => ({ value: u, label: unitLabel[u] }))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={form.control} name="category" label="Category" options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))} />
          <SelectField control={form.control} name="priority" label="Priority" options={(["low", "normal", "urgent"] as const).map((p) => ({ value: p, label: priorityLabel[p] }))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <ComboboxField control={form.control} name="store" label="Store (optional)" options={stores.map((s) => ({ value: s, label: s }))} placeholder="Choose a store" emptyText="No stores yet" />
          <ComboboxField control={form.control} name="budgetLabel" label="Budget (optional)" options={budgetLabels.map((s) => ({ value: s, label: s }))} placeholder="Choose a budget" emptyText="No budgets yet" />
        </div>
        <MoneyField control={form.control} name="cost" label="Estimated cost (optional)" currency={currency} />
        <TextareaField control={form.control} name="note" label="Note (optional)" rows={2} placeholder="Brand, size or anything the shopper should know" />
      </form>
    </ResponsiveDialog>
  );
}

// ---- Shopping list -------------------------------------------------------------------------------------------

type ListCtx = { campId: string; currency: string; staff: boolean; manager: boolean; online: boolean };

export function ListDetail({ ctx, detail }: { ctx: ListCtx; detail: ShoppingListDetail }) {
  const { exec, busy } = useHcAction();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const send = useCallback(
    (p: HcPayload, key: string) =>
      purchaseAction({ campId: ctx.campId, key, listId: p.listId as string, itemId: p.itemId as string, staff: p.staff as boolean, purchase: { state: p.state as "purchased" | "not_available" | "open", clientAt: p.clientAt as string } }),
    [ctx.campId],
  );
  const box = useHcOutbox(ctx.campId, "purchase_tick", send, ctx.staff ? "staff" : "household");
  const [local, setLocal] = useState<Record<string, "purchased" | "not_available" | "open">>({});
  const [err, setErr] = useState<string | null>(null);
  const l = detail.list;
  const canShop = detail.isShopper && (l.status === "assigned" || l.status === "shopping");
  const stateOf = (i: ListItem) => local[i.id] ?? i.purchase?.state ?? "open";
  const bought = detail.items.filter((i) => stateOf(i) !== "open").length;

  const mark = async (i: ListItem, state: "purchased" | "not_available" | "open") => {
    setErr(null);
    setLocal((x) => ({ ...x, [i.id]: state }));
    const payload = { ref: `${l.id}~${i.id}`, listId: l.id, itemId: i.id, staff: ctx.staff, state, clientAt: new Date().toISOString() };
    if (!box.online) return void box.queue(payload);
    const r = await send({ ...payload, domain: "home_connect" }, newKey()).catch(() => null);
    if (!r || !r.ok) {
      setLocal((x) => ({ ...x, [i.id]: i.purchase?.state ?? "open" }));
      setErr(r && !r.ok ? problemText(r.problem) : "You’re offline or the server didn’t answer. Try again.");
    }
  };

  const byCat = CATEGORIES.map((c) => ({ c, items: detail.items.filter((i) => i.category === c) })).filter((g) => g.items.length);
  const over = l.budget && l.actualTotal.amountMinor > l.budget.amountMinor;

  return (
    <div className="grid gap-6">
      <SectionCard title={l.title} action={<StatusBadge status={listBadge[l.status].status} label={listBadge[l.status].label} size="sm" />}>
        <MetaList
          items={[
            { label: "Shopper", value: l.shopper.name },
            ...(l.store ? [{ label: "Store", value: l.store }] : []),
            { label: "Due", value: fmtDate(l.dueDate, "weekday") },
            ...(l.budget ? [{ label: "Budget", value: fmtMoney(l.budget) }] : []),
            { label: "Estimated", value: fmtMoney(l.estimatedTotal) },
            ...(l.actualTotal.amountMinor ? [{ label: "Spent", value: <span className={cn(over && "font-medium text-destructive")}>{fmtMoney(l.actualTotal)}{over ? " (over budget)" : ""}</span> }] : []),
          ]}
        />
        <div className="mt-4 flex items-center gap-3">
          <Progress value={detail.items.length ? (bought / detail.items.length) * 100 : 0} className="flex-1" aria-label="Bought" />
          <span className="text-sm tabular">
            {bought} of {detail.items.length}
          </span>
        </div>
      </SectionCard>

      <SectionCard title="Items">
        {!detail.isShopper && (l.status === "assigned" || l.status === "shopping") ? <p className="mb-3 text-sm text-muted-foreground">Only {l.shopper.name} ticks items on this list.</p> : null}
        <div className="grid gap-5">
          {byCat.map((g) => (
            <div key={g.c}>
              <h3 className="mb-1 text-sm font-semibold">{categoryLabel[g.c]}</h3>
              <ul className="grid gap-1">
                {g.items.map((i) => {
                  const s = stateOf(i);
                  const q = box.queued[`${l.id}~${i.id}`];
                  return (
                    <li key={i.id} className="flex flex-wrap items-center gap-2 border-b py-1 last:border-0">
                      <label className="flex min-h-11 flex-1 items-center gap-3">
                        <Checkbox checked={s === "purchased"} disabled={!canShop} onCheckedChange={(on) => void mark(i, on ? "purchased" : "open")} className="size-5" />
                        <span className={cn(s !== "open" && "text-muted-foreground line-through")}>
                          {i.name} · {i.quantity} {unitLabel[i.unit]}
                          {i.note ? <span className="block text-xs text-muted-foreground no-underline">{i.note}</span> : null}
                        </span>
                      </label>
                      {s === "not_available" ? <StatusBadge status="not_available" label="Not available" size="sm" /> : null}
                      {i.purchase?.actualCost ? <span className="text-sm tabular">{fmtMoney(i.purchase.actualCost)}</span> : null}
                      {canShop && s === "open" ? (
                        <Button size="sm" variant="ghost" className="min-h-11" onClick={() => void mark(i, "not_available")}>
                          Not available
                        </Button>
                      ) : null}
                      {canShop && s === "not_available" ? (
                        <Button size="sm" variant="ghost" className="min-h-11" onClick={() => void mark(i, "open")}>
                          Undo
                        </Button>
                      ) : null}
                      {q ? <PendingSyncBadge state={q.state} onRetry={() => void box.retry(`${l.id}~${i.id}`)} /> : null}
                      {q?.state === "failed" && q.error ? <p className="w-full text-sm text-destructive">{q.error}</p> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {err ? <p className="mt-2 text-sm text-destructive">{err}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {canShop ? (
            <Button
              className="min-h-11"
              disabled={!box.online || busy !== null || box.count > 0 || bought === 0}
              title={box.count > 0 ? "Wait for your ticks to sync first." : undefined}
              onClick={() => void exec("complete", () => completeListAction({ campId: ctx.campId, key: newKey(), listId: l.id, staff: ctx.staff }), { success: "Shopping finished. Attach the receipt next." })}
            >
              Finish shopping
            </Button>
          ) : null}
          {(detail.isShopper || ctx.manager) && l.status === "purchased" ? (
            <Button className="min-h-11" disabled={!box.online} onClick={() => setReceiptOpen(true)}>
              <ReceiptIcon aria-hidden /> Attach receipt
            </Button>
          ) : null}
          {ctx.manager && !ctx.staff && l.status === "receipt_attached" ? (
            <Button className="min-h-11" disabled={!box.online} onClick={() => setReconcileOpen(true)}>
              Reconcile
            </Button>
          ) : null}
        </div>
      </SectionCard>

      {detail.receipts.length ? (
        <SectionCard title="Receipts">
          <ul className="grid gap-3 text-sm">
            {detail.receipts.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {fmtMoney(r.totalPaid)} · {fmtDate(r.purchasedAt.slice(0, 10))}
                </span>
                <span className="flex flex-wrap gap-2">
                  {r.files.map((f) => (
                    <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-4 hover:underline">
                      {f.name}
                    </a>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {detail.expense ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Recorded as a household expense: {fmtMoney(detail.expense.amount)}, {paidByLabel[detail.expense.paidBy].toLowerCase()}.
            </p>
          ) : null}
        </SectionCard>
      ) : null}

      {receiptOpen ? <ReceiptDialog ctx={ctx} detail={detail} onClose={() => setReceiptOpen(false)} /> : null}
      {reconcileOpen ? <ReconcileDialog ctx={ctx} detail={detail} onClose={() => setReconcileOpen(false)} /> : null}
    </div>
  );
}

const receiptSchema = z.object({ total: z.number().int().min(1, "Enter the total paid.").nullable(), purchasedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date.") });

function ReceiptDialog({ ctx, detail, onClose }: { ctx: ListCtx; detail: ShoppingListDetail; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const form = useForm<z.infer<typeof receiptSchema>>({ resolver: zodResolver(receiptSchema), defaultValues: { total: detail.list.actualTotal.amountMinor || null, purchasedAt: detail.list.dueDate } });
  const uploader = makeUploader(ctx.campId, "grocery_receipt");
  const submit = (allowDuplicate: boolean) =>
    form.handleSubmit(async (v) => {
      const ids = files.filter((f) => f.status === "done" && f.uploadId).map((f) => f.uploadId!);
      if (!ids.length) return setFileError("Attach a photo or PDF of the receipt.");
      if (files.some((f) => f.status === "uploading")) return setFileError("Wait for the upload to finish.");
      const r = await exec(
        "receipt",
        () =>
          attachReceiptAction({
            campId: ctx.campId,
            key: allowDuplicate ? newKey() : key,
            listId: detail.list.id,
            staff: ctx.staff,
            receipt: { uploadIds: ids, totalPaid: { amountMinor: v.total ?? 0, currency: ctx.currency }, purchasedAt: v.purchasedAt, allowDuplicate: allowDuplicate || undefined },
          }),
        {
          success: "Receipt attached. A household manager will reconcile it.",
          onProblem: (p) => {
            if (p.code === "duplicate_receipt") {
              setDuplicate(problemText(p));
              return true;
            }
            return false;
          },
        },
      );
      if (r.ok) onClose();
    });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Attach receipt"
      description={`For ${detail.list.title}. Photos or PDFs, up to 3 files.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-receipt" pending={busy === "receipt"} className="min-h-11">
            Attach receipt
          </SubmitButton>
        </>
      }
    >
      <form id="hc-receipt" noValidate onSubmit={submit(false)} className="grid gap-4 py-2">
        {duplicate ? (
          <Alert>
            <AlertTitle>Possible duplicate</AlertTitle>
            <AlertDescription className="grid gap-2">
              <p>{duplicate}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="min-h-11" onClick={() => void submit(true)()}>
                  Attach anyway
                </Button>
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setDuplicate(null)}>
                  Choose another file
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}
        <FileDropzone
          id="receipt-files"
          label="Receipt"
          accept={["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]}
          maxSizeBytes={10 * 1024 * 1024}
          maxFiles={3}
          value={files}
          onChange={(f) => {
            setFiles(f);
            setFileError(null);
          }}
          uploader={uploader}
          invalid={!!fileError}
        />
        {fileError ? <p className="text-sm text-destructive">{fileError}</p> : null}
        <MoneyField control={form.control} name="total" label="Total paid" currency={ctx.currency} />
        <DateField control={form.control} name="purchasedAt" label="Date of purchase" />
      </form>
    </ResponsiveDialog>
  );
}

function ReconcileDialog({ ctx, detail, onClose }: { ctx: ListCtx; detail: ShoppingListDetail; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const boughtItems = detail.items.filter((i) => i.purchase?.state === "purchased");
  const [rows, setRows] = useState(() => Object.fromEntries(boughtItems.map((i) => [i.id, { toInventory: i.category !== "household" && i.category !== "personal_care", location: (i.category === "frozen" ? "freezer" : i.category === "dairy" || i.category === "meat_fish" || i.category === "produce" ? "fridge" : "pantry") as InventoryLocation }])));
  const paid = detail.receipts.reduce((s, r) => s + r.totalPaid.amountMinor, 0) || detail.list.actualTotal.amountMinor;
  const form = useForm<{ amount: number | null; paidBy: PaidBy }>({ defaultValues: { amount: paid || null, paidBy: "household_card" } });
  const save = form.handleSubmit(async (v) => {
    if (!v.amount) return form.setError("amount", { message: "Enter the amount spent." });
    const r = await exec(
      "rec",
      () =>
        reconcileAction({
          campId: ctx.campId,
          key,
          listId: detail.list.id,
          version: detail.version,
          items: boughtItems.map((i) => ({ itemId: i.id, toInventory: rows[i.id]!.toInventory, location: rows[i.id]!.toInventory ? rows[i.id]!.location : undefined })),
          expense: { amount: { amountMinor: v.amount ?? 0, currency: ctx.currency }, paidBy: v.paidBy },
        }),
      { success: "Reconciled. Inventory and expenses are updated." },
    );
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Reconcile purchase"
      description="Add what was bought to the inventory and record the household expense."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-rec" pending={busy === "rec"} className="min-h-11">
            Reconcile
          </SubmitButton>
        </>
      }
    >
      <form id="hc-rec" noValidate onSubmit={save} className="grid gap-4 py-2">
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Inventory</legend>
          {boughtItems.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-control border p-2">
              <label className="flex min-h-11 flex-1 items-center gap-2 text-sm">
                <Checkbox checked={rows[i.id]!.toInventory} onCheckedChange={(on) => setRows((x) => ({ ...x, [i.id]: { ...x[i.id]!, toInventory: !!on } }))} />
                {i.name} · {i.quantity} {unitLabel[i.unit]}
              </label>
              {rows[i.id]!.toInventory ? (
                <div className="w-36">
                  <PlainSelect
                    id={`loc-${i.id}`}
                    label={`Where ${i.name} goes`}
                    hideLabel
                    value={rows[i.id]!.location}
                    onChange={(v) => setRows((x) => ({ ...x, [i.id]: { ...x[i.id]!, location: v as InventoryLocation } }))}
                    options={(Object.keys(locationLabel) as InventoryLocation[]).map((k) => ({ value: k, label: locationLabel[k] }))}
                  />
                </div>
              ) : null}
            </div>
          ))}
          {!boughtItems.length ? <p className="text-sm text-muted-foreground">Nothing was bought on this list.</p> : null}
        </fieldset>
        <MoneyField control={form.control} name="amount" label="Amount spent" currency={ctx.currency} />
        <SelectField control={form.control} name="paidBy" label="Paid by" options={(Object.keys(paidByLabel) as PaidBy[]).map((k) => ({ value: k, label: paidByLabel[k] }))} />
      </form>
    </ResponsiveDialog>
  );
}
