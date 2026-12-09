// HomeConnect groceries mock (HCL-07, STF-03): request → review → approved list → shopper → purchased → receipt →
// reconcile into inventory and one household expense. Household expenses never touch camp finance (rule 16).
import "server-only";
import { delay } from "../../mock/core";
import { store } from "../../mock/store";
import { mockUploadUrl } from "../../mock/uploads";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import type { StoredGrocery, StoredList } from "../../mock/seeds/home-connect";
import type { HomeConnectApi, PurchaseInput, ReceiptInput } from "./contract";
import { groceryDto, listDetail, listSummary, money } from "./mock-dto";
import { bad, stale } from "./mock-household";
import { openDuplicate } from "./mock-home";
import { emitHc, employmentOf, fmtDay, hcDb, householdWho, nextId, nowIso, once, requireAssignable, requireManager, requireStaffPermission, staffRecordFor, staffWho } from "./mock-shared";
import type { GroceryItemInput, InventoryEntry } from "./types";

const UNITS = ["each", "pack", "kg", "g", "l", "ml", "dozen", "bunch"];
const CATEGORIES = ["produce", "dairy", "meat_fish", "bakery", "pantry", "frozen", "household", "personal_care", "other"];
const OPEN: StoredList["status"][] = ["assigned", "shopping"];

export function checkItem(input: Partial<GroceryItemInput>, full: boolean) {
  const errs: { field: string; code: string; message: string }[] = [];
  if (full || input.name !== undefined) if (!input.name?.trim() || input.name.length > 80) errs.push({ field: "name", code: "required", message: "Enter the item name." });
  if (full || input.quantity !== undefined) if (!(Number(input.quantity) > 0) || Number(input.quantity) > 9999 || !/^\d+(\.\d{1,2})?$/.test(String(input.quantity))) errs.push({ field: "quantity", code: "min", message: "Enter a quantity above zero." });
  if (full || input.unit !== undefined) if (!UNITS.includes(input.unit ?? "")) errs.push({ field: "unit", code: "required", message: "Choose a unit." });
  if (full || input.category !== undefined) if (!CATEGORIES.includes(input.category ?? "")) errs.push({ field: "category", code: "required", message: "Choose a category." });
  if (full || input.priority !== undefined) if (!["low", "normal", "urgent"].includes(input.priority ?? "")) errs.push({ field: "priority", code: "required", message: "Choose a priority." });
  if ((input.store ?? "").length > 60) errs.push({ field: "store", code: "length", message: "Keep the store name under 60 characters." });
  if ((input.budgetLabel ?? "").length > 40) errs.push({ field: "budgetLabel", code: "length", message: "Keep the budget label under 40 characters." });
  if (input.estimatedCost && input.estimatedCost.amountMinor < 0) errs.push({ field: "estimatedCost", code: "min", message: "Enter an amount of zero or more." });
  if ((input.note ?? "").length > 300) errs.push({ field: "note", code: "length", message: "Keep the note under 300 characters." });
  if (errs.length) throw validation(errs);
}

export function createItem(campId: string, householdId: string, byId: string, approved: boolean, input: GroceryItemInput): StoredGrocery {
  checkItem(input, true);
  const dup = openDuplicate(householdId, input.name);
  if (dup) throw problem(409, "duplicate", "Already requested", `${dup.name} is already requested. Change the quantity on that request instead.`, { current: { itemId: dup.id } });
  const db = hcDb();
  let mealEntry: StoredGrocery["mealEntry"];
  if (input.mealEntryRef) {
    const plan = db.meals.get(`${householdId}~${input.mealEntryRef.weekStart}`);
    const e = plan?.entries.find((x) => x.id === input.mealEntryRef!.entryId);
    if (!e) throw bad("mealEntryRef", "Choose a meal from the list.");
    mealEntry = { weekStart: input.mealEntryRef.weekStart, date: e.date, meal: e.meal, title: e.title ?? "Meal" };
    e.groceryRequested = true;
  }
  const g: StoredGrocery = {
    id: nextId("gi"),
    householdId,
    name: input.name.trim(),
    quantity: Number(input.quantity),
    unit: input.unit,
    store: input.store?.trim() || undefined,
    category: input.category,
    priority: input.priority,
    budgetLabel: input.budgetLabel?.trim() || undefined,
    estimatedCost: input.estimatedCost,
    mealEntry,
    note: input.note?.trim() || undefined,
    status: approved ? "approved" : "requested",
    requestedById: byId,
    requestedAt: nowIso(),
    reviewedById: approved ? byId : undefined,
    version: 1,
  };
  db.groceries.set(g.id, g);
  emitHc(campId, householdId, "grocery.item.updated", { itemId: g.id, status: g.status, staffIds: [] });
  return g;
}

function listOf(householdId: string, listId: string): StoredList {
  const l = hcDb().lists.get(listId);
  if (!l || l.householdId !== householdId) throw notFound();
  return l;
}
const locked = () => problem(409, "list_locked", "List locked", "This list is already purchased. Start a new list for extra items.");

export function purchase(campId: string, l: StoredList, byId: string, itemId: string, input: PurchaseInput) {
  if (l.shopperId !== byId) throw forbidden("Only this list's shopper can tick items.");
  if (!OPEN.includes(l.status)) throw locked();
  if (!l.itemIds.includes(itemId)) throw notFound();
  if (input.actualCost && input.actualCost.amountMinor < 0) throw bad("actualCost", "Enter an amount of zero or more.");
  if (input.state === "open") delete l.purchases[itemId];
  else l.purchases[itemId] = { state: input.state, actualCost: input.state === "purchased" ? input.actualCost : undefined, at: input.clientAt || nowIso(), by: byId };
  l.status = "shopping";
  l.version += 1;
  emitHc(campId, l.householdId, "grocery.list.updated", { listId: l.id, status: l.status, staffIds: [l.shopperId] });
  const d = listDetail(l, byId, false);
  return { item: d.items.find((i) => i.id === itemId)!, list: d.list };
}

export function complete(campId: string, l: StoredList, byId: string) {
  if (l.shopperId !== byId) throw forbidden("Only this list's shopper can finish it.");
  if (!OPEN.includes(l.status)) throw locked();
  if (!Object.values(l.purchases).some((p) => p.state === "purchased")) throw problem(409, "conflict", "Nothing ticked", "Tick at least one item you bought first.");
  const db = hcDb();
  for (const id of l.itemIds) {
    const g = db.groceries.get(id)!;
    if (l.purchases[id]?.state === "purchased") g.status = "purchased";
    else {
      // Not bought: back to Approved so it can go on the next list.
      g.status = "approved";
      g.listId = undefined;
    }
    g.version += 1;
  }
  l.status = "purchased";
  l.version += 1;
  emitHc(campId, l.householdId, "grocery.list.updated", { listId: l.id, status: l.status, staffIds: [l.shopperId] });
  return listSummary(l);
}

export function attachReceipt(campId: string, l: StoredList, input: ReceiptInput, today: string) {
  if (l.status !== "purchased" && l.status !== "receipt_attached") throw l.status === "reconciled" ? problem(409, "list_locked", "Already reconciled", "This purchase is already reconciled.") : problem(409, "conflict", "Not purchased yet", "Mark the shopping done before you attach a receipt.");
  const errs: { field: string; code: string; message: string }[] = [];
  if (!input.uploadIds?.length || input.uploadIds.length > 3) errs.push({ field: "files", code: "count", message: "Upload one to three receipt files." });
  if (!(input.totalPaid?.amountMinor > 0)) errs.push({ field: "totalPaid", code: "min", message: "Enter the total on the receipt." });
  if (!input.purchasedAt) errs.push({ field: "purchasedAt", code: "required", message: "Enter the purchase date." });
  else if (input.purchasedAt > today) errs.push({ field: "purchasedAt", code: "future", message: "The purchase date can't be in the future." });
  if (errs.length) throw validation(errs);
  const uploads = store().uploads;
  for (const id of input.uploadIds) if (uploads.get(id)?.status !== "ready") throw problem(422, "upload_not_ready", "Upload not ready", "One of the files is still uploading or was rejected. Try again in a moment.");
  if (!input.allowDuplicate) {
    const hashes = new Set(input.uploadIds.map((id) => uploads.get(id)?.sha256).filter(Boolean));
    for (const other of hcDb().lists.values()) {
      if (other.householdId !== l.householdId) continue;
      for (const r of other.receipts)
        if (r.uploadIds.some((u) => hashes.has(uploads.get(u)?.sha256)))
          throw problem(409, "duplicate_receipt", "Possible duplicate", `This receipt looks like one already attached to the ${fmtDay(r.purchasedAt)} list. Attach it anyway?`);
    }
  }
  l.receipts.push({
    id: nextId("rc"),
    uploadIds: input.uploadIds,
    files: input.uploadIds.map((id) => ({ url: mockUploadUrl(id), contentType: uploads.get(id)?.contentType ?? "image/jpeg", name: uploads.get(id)?.fileName ?? "receipt" })),
    totalPaid: input.totalPaid,
    purchasedAt: input.purchasedAt,
  });
  l.status = "receipt_attached";
  l.version += 1;
  emitHc(campId, l.householdId, "grocery.list.updated", { listId: l.id, status: l.status, staffIds: [l.shopperId] });
  return listSummary(l);
}

export const hcGroceriesMock: Pick<
  HomeConnectApi,
  | "hcGroceryItems"
  | "hcCreateGroceryItem"
  | "hcUpdateGroceryItem"
  | "hcReviewGroceries"
  | "hcLists"
  | "hcCreateList"
  | "hcList"
  | "hcUpdateList"
  | "hcPurchase"
  | "hcCompleteList"
  | "hcAttachReceipt"
  | "hcReconcile"
  | "hcInventory"
  | "hcAdjustInventory"
  | "hcRequestFromInventory"
  | "hcExpenses"
  | "staffGroceries"
  | "staffRequestItem"
  | "staffList"
  | "staffPurchase"
  | "staffCompleteList"
  | "staffAttachReceipt"
> = {
  async hcGroceryItems(session, campId, query = {}) {
    await delay();
    const w = householdWho(session, campId);
    const all = [...hcDb().groceries.values()].filter((g) => g.householdId === w.householdId);
    const items = all.filter((g) => !query.status || g.status === query.status).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)).map(groceryDto);
    const stores = [...new Set(all.map((g) => g.store).filter((x): x is string => Boolean(x)))].sort();
    const budgetLabels = [...new Set(all.map((g) => g.budgetLabel).filter((x): x is string => Boolean(x)))].sort();
    return { items, stores, budgetLabels };
  },

  async hcCreateGroceryItem(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => groceryDto(createItem(campId, w.householdId, w.personId, w.manager, input)));
  },

  async hcUpdateGroceryItem(session, campId, itemId, input, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    const g = hcDb().groceries.get(itemId);
    if (!g || g.householdId !== w.householdId) throw notFound();
    if (!w.manager && !(g.requestedById === w.personId && g.status === "requested")) throw forbidden("Only the person who asked for this item, or a household manager, can change it.");
    if (g.listId || g.status === "on_list" || g.status === "purchased") throw conflict("conflict", "This item is already on a shopping list. Change it on the list instead.");
    if (g.version !== ifMatch) throw stale(groceryDto(g), "This item");
    checkItem(input, false);
    Object.assign(g, {
      ...input,
      name: input.name?.trim() ?? g.name,
      quantity: input.quantity !== undefined ? Number(input.quantity) : g.quantity,
      store: input.store !== undefined ? input.store.trim() || undefined : g.store,
      budgetLabel: input.budgetLabel !== undefined ? input.budgetLabel.trim() || undefined : g.budgetLabel,
      note: input.note !== undefined ? input.note.trim() || undefined : g.note,
    });
    delete (g as { mealEntryRef?: unknown }).mealEntryRef;
    g.version += 1;
    return groceryDto(g);
  },

  async hcReviewGroceries(session, campId, decisions, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "review requests");
    return once(key, () => {
      const db = hcDb();
      if (!decisions.length) throw bad("decisions", "Choose at least one item.");
      const items = decisions.map((d) => {
        const g = db.groceries.get(d.itemId);
        if (!g || g.householdId !== w.householdId) throw notFound();
        return g;
      });
      const changed = items.filter((g, i) => g.status !== "requested" || g.version !== decisions[i]!.version);
      if (changed.length) throw problem(409, "already_decided", "Already reviewed", `${changed.length === 1 ? "1 of these items was" : `${changed.length} of these items were`} already reviewed. The list is up to date.`, { current: changed.map(groceryDto) });
      decisions.forEach((d, i) => {
        if (d.reason && d.reason.length > 300) throw bad("reason", "Keep the reason under 300 characters.");
        const g = items[i]!;
        g.status = d.decision === "approve" ? "approved" : "rejected";
        g.reviewedById = w.personId;
        g.rejectReason = d.decision === "reject" ? d.reason?.trim() || undefined : undefined;
        g.version += 1;
      });
      emitHc(campId, w.householdId, "grocery.item.updated", { itemIds: items.map((g) => g.id), staffIds: [...new Set(items.map((g) => g.requestedById))] });
      return { items: items.map(groceryDto) };
    });
  },

  async hcLists(session, campId, status) {
    await delay();
    const w = householdWho(session, campId);
    return { items: [...hcDb().lists.values()].filter((l) => l.householdId === w.householdId && (status === "reconciled" ? l.status === "reconciled" : l.status !== "reconciled")).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map(listSummary) };
  },

  async hcCreateList(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "create shopping lists");
    return once(key, () => {
      const errs: { field: string; code: string; message: string }[] = [];
      if ((input.title ?? "").trim().length < 2 || input.title.length > 60) errs.push({ field: "title", code: "length", message: "Enter a list title of 2 to 60 characters." });
      if (!input.itemIds?.length) errs.push({ field: "itemIds", code: "required", message: "Choose at least one approved item." });
      if (!input.shopperId) errs.push({ field: "shopperId", code: "required", message: "Choose who will shop." });
      if (!input.dueDate || input.dueDate < w.today) errs.push({ field: "dueDate", code: "past", message: "Choose today or a later date." });
      if (input.budget && !(input.budget.amountMinor > 0)) errs.push({ field: "budget", code: "min", message: "Enter a budget above zero, or leave it empty." });
      if (errs.length) throw validation(errs);
      requireAssignable(w.householdId, input.shopperId, "shopperId");
      const shopperStaff = staffRecordFor(w.householdId, input.shopperId);
      if (shopperStaff && !shopperStaff.employment.permissions.includes("shop")) throw bad("shopperId", `${shopperStaff.name.split(" ")[0]} isn't allowed to shop for your household. Change their role first.`);
      const db = hcDb();
      const items = input.itemIds.map((id) => db.groceries.get(id));
      if (items.some((g) => !g || g.householdId !== w.householdId || g.status !== "approved" || g.listId)) throw conflict("conflict", "Some items are no longer approved or are already on a list. Refresh and choose again.");
      const id = nextId("gl");
      const l: StoredList = { id, householdId: w.householdId, title: input.title.trim(), shopperId: input.shopperId, store: input.store?.trim() || undefined, dueDate: input.dueDate, budget: input.budget, status: "assigned", itemIds: input.itemIds, purchases: {}, receipts: [], createdAt: nowIso(), version: 1 };
      for (const g of items as StoredGrocery[]) {
        g.status = "on_list";
        g.listId = id;
        g.version += 1;
      }
      db.lists.set(id, l);
      emitHc(campId, w.householdId, "grocery.list.updated", { listId: id, status: l.status, staffIds: [l.shopperId] });
      return listSummary(l);
    });
  },

  async hcList(session, campId, listId) {
    await delay();
    const w = householdWho(session, campId);
    return listDetail(listOf(w.householdId, listId), w.personId, w.manager);
  },

  async hcUpdateList(session, campId, listId, patch, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "change shopping lists");
    const l = listOf(w.householdId, listId);
    if (!OPEN.includes(l.status)) throw locked();
    if (l.version !== ifMatch) throw stale(listDetail(l, w.personId, true), "This list");
    const db = hcDb();
    if (patch.title !== undefined && (patch.title.trim().length < 2 || patch.title.length > 60)) throw bad("title", "Enter a list title of 2 to 60 characters.");
    if (patch.dueDate !== undefined && patch.dueDate < w.today) throw bad("dueDate", "Choose today or a later date.");
    if (patch.shopperId) {
      requireAssignable(w.householdId, patch.shopperId, "shopperId");
      const s = staffRecordFor(w.householdId, patch.shopperId);
      if (s && !s.employment.permissions.includes("shop")) throw bad("shopperId", `${s.name.split(" ")[0]} isn't allowed to shop for your household. Change their role first.`);
    }
    for (const id of patch.addItemIds ?? []) {
      const g = db.groceries.get(id);
      if (!g || g.householdId !== w.householdId || g.status !== "approved" || g.listId) throw conflict("conflict", "Some items are no longer approved or are already on a list.");
      g.status = "on_list";
      g.listId = l.id;
      g.version += 1;
      l.itemIds.push(id);
    }
    for (const id of patch.removeItemIds ?? []) {
      const g = db.groceries.get(id);
      if (!g || !l.itemIds.includes(id)) continue;
      g.status = "approved";
      g.listId = undefined;
      g.version += 1;
      l.itemIds = l.itemIds.filter((x) => x !== id);
      delete l.purchases[id];
    }
    const prevShopper = l.shopperId;
    Object.assign(l, { title: patch.title?.trim() ?? l.title, shopperId: patch.shopperId ?? l.shopperId, store: patch.store !== undefined ? patch.store.trim() || undefined : l.store, dueDate: patch.dueDate ?? l.dueDate, budget: patch.budget !== undefined ? patch.budget : l.budget });
    l.version += 1;
    emitHc(campId, w.householdId, "grocery.list.updated", { listId: l.id, status: l.status, staffIds: [...new Set([prevShopper, l.shopperId])] });
    return listDetail(l, w.personId, true);
  },

  async hcPurchase(session, campId, listId, itemId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => purchase(campId, listOf(w.householdId, listId), w.personId, itemId, input));
  },

  async hcCompleteList(session, campId, listId, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => complete(campId, listOf(w.householdId, listId), w.personId));
  },

  async hcAttachReceipt(session, campId, listId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      const l = listOf(w.householdId, listId);
      if (!w.manager && l.shopperId !== w.personId) throw forbidden("Only the shopper or a household manager can attach a receipt.");
      return attachReceipt(campId, l, input, w.today);
    });
  },

  async hcReconcile(session, campId, listId, input, ifMatch, key) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "reconcile purchases");
    return once(key, () => {
      const db = hcDb();
      const l = listOf(w.householdId, listId);
      if (l.status === "reconciled") {
        const exp = l.expenseId ? db.expenses.get(l.expenseId) : undefined;
        throw problem(409, "already_decided", "Already reconciled", "This purchase was already reconciled.", { current: { list: listSummary(l), expense: exp } });
      }
      if (l.status !== "receipt_attached") throw problem(409, "conflict", "No receipt", "Attach a receipt before you reconcile this purchase.");
      if (l.version !== ifMatch) throw stale(listDetail(l, w.personId, true), "This list");
      const errs: { field: string; code: string; message: string }[] = [];
      if (!(input.expense?.amount?.amountMinor > 0)) errs.push({ field: "expense.amount", code: "min", message: "Enter the expense amount." });
      if (!["household_card", "household_cash", "shopper"].includes(input.expense?.paidBy)) errs.push({ field: "expense.paidBy", code: "required", message: "Choose how this was paid." });
      input.items.forEach((it, i) => {
        if (it.toInventory && !it.location) errs.push({ field: `items.${i}.location`, code: "required", message: "Choose where this item is kept." });
      });
      if (errs.length) throw validation(errs);
      for (const it of input.items) {
        if (!it.toInventory) continue;
        const g = db.groceries.get(it.itemId);
        if (!g || !l.itemIds.includes(g.id) || l.purchases[g.id]?.state !== "purchased") continue;
        const existing = [...db.inventory.values()].find((e) => e.householdId === w.householdId && e.name.toLowerCase() === g.name.toLowerCase() && e.unit === g.unit);
        if (existing) {
          existing.quantity = Math.round((existing.quantity + g.quantity) * 100) / 100;
          existing.location = it.location!;
          existing.lastPurchasedAt = nowIso();
          existing.version += 1;
        } else {
          const id = nextId("inv");
          db.inventory.set(id, { id, householdId: w.householdId, name: g.name, quantity: g.quantity, unit: g.unit, location: it.location!, lastPurchasedAt: nowIso(), version: 1 });
        }
      }
      const expId = nextId("exp");
      const expense = { id: expId, householdId: w.householdId, date: l.receipts.at(-1)?.purchasedAt ?? w.today, store: l.store, listId: l.id, listTitle: l.title, paidBy: input.expense.paidBy, amount: input.expense.amount };
      db.expenses.set(expId, expense);
      l.expenseId = expId;
      l.status = "reconciled";
      l.version += 1;
      emitHc(campId, w.householdId, "grocery.list.updated", { listId: l.id, status: l.status, staffIds: [l.shopperId] });
      const { householdId: _h, ...dto } = expense;
      void _h;
      return { list: listSummary(l), expense: dto };
    });
  },

  async hcInventory(session, campId) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "see the inventory");
    return { items: [...hcDb().inventory.values()].filter((e) => e.householdId === w.householdId).sort((a, b) => a.location.localeCompare(b.location) || a.name.localeCompare(b.name)).map(({ householdId: _h, ...e }) => (void _h, e)) };
  },

  async hcAdjustInventory(session, campId, entryId, input, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "change the inventory");
    const e = hcDb().inventory.get(entryId);
    if (!e || e.householdId !== w.householdId) throw notFound();
    const { householdId: _h, ...dto } = e;
    void _h;
    if (e.version !== ifMatch) throw stale(dto, "This item");
    if (!(input.quantity >= 0) || input.quantity > 9999) throw bad("quantity", "Enter a quantity of zero or more.");
    e.quantity = input.quantity;
    if (input.location) e.location = input.location;
    e.version += 1;
    const { householdId: _x, ...out } = e;
    void _x;
    return out as InventoryEntry;
  },

  async hcRequestFromInventory(session, campId, entryId, quantity, key) {
    await delay();
    const w = householdWho(session, campId);
    return once(key, () => {
      const e = hcDb().inventory.get(entryId);
      if (!e || e.householdId !== w.householdId) throw notFound();
      return groceryDto(createItem(campId, w.householdId, w.personId, w.manager, { name: e.name, quantity: quantity ?? 1, unit: e.unit, category: e.location === "freezer" ? "frozen" : "pantry", priority: "normal" }));
    });
  },

  async hcExpenses(session, campId, month) {
    await delay();
    const w = householdWho(session, campId);
    requireManager(w, "see household expenses");
    const all = [...hcDb().expenses.values()].filter((x) => x.householdId === w.householdId);
    const items = all.filter((x) => x.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date)).map(({ householdId: _h, ...x }) => (void _h, x));
    const months = [...new Set([w.today.slice(0, 7), ...all.map((x) => x.date.slice(0, 7))])].sort().reverse();
    return { items, total: money(items.reduce((n, x) => n + x.amount.amountMinor, 0), w.currency), months };
  },

  // ---- Staff side ----
  async staffGroceries(session, campId, householdId) {
    await delay();
    const w = staffWho(session, campId);
    const s = employmentOf(w, householdId);
    const db = hcDb();
    const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
    return {
      lists: [...db.lists.values()].filter((l) => l.householdId === householdId && l.shopperId === w.personId && l.status !== "reconciled").sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map(listSummary),
      requests: [...db.groceries.values()].filter((g) => g.householdId === householdId && g.requestedById === w.personId && g.requestedAt >= cutoff).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)).map(groceryDto),
      canRequest: s.employment.permissions.includes("request_groceries"),
      canShop: s.employment.permissions.includes("shop"),
    };
  },

  async staffRequestItem(session, campId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    const s = employmentOf(w, input.householdId);
    requireStaffPermission(s, "request_groceries", "request groceries");
    const { householdId, budgetLabel: _b, estimatedCost: _e, ...rest } = input;
    void _b;
    void _e;
    return once(key, () => groceryDto(createItem(campId, householdId, w.personId, false, rest)));
  },

  async staffList(session, campId, listId) {
    await delay();
    const w = staffWho(session, campId);
    const l = hcDb().lists.get(listId);
    // A list that isn't mine (or was reassigned while open) reads as not found (STF-03).
    if (!l || l.shopperId !== w.personId || !w.employments.some((e) => e.householdId === l.householdId)) throw notFound();
    return listDetail(l, w.personId, false);
  },

  async staffPurchase(session, campId, listId, itemId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const l = hcDb().lists.get(listId);
      if (!l || !w.employments.some((e) => e.householdId === l.householdId)) throw notFound();
      if (l.shopperId !== w.personId) throw problem(409, "list_locked", "Reassigned", "This list was reassigned. It's no longer on your shopping lists.");
      return purchase(campId, l, w.personId, itemId, input);
    });
  },

  async staffCompleteList(session, campId, listId, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const l = hcDb().lists.get(listId);
      if (!l || !w.employments.some((e) => e.householdId === l.householdId)) throw notFound();
      if (l.shopperId !== w.personId) throw problem(409, "list_locked", "Reassigned", "This list was reassigned. It's no longer on your shopping lists.");
      return complete(campId, l, w.personId);
    });
  },

  async staffAttachReceipt(session, campId, listId, input, key) {
    await delay();
    const w = staffWho(session, campId);
    return once(key, () => {
      const l = hcDb().lists.get(listId);
      if (!l || !w.employments.some((e) => e.householdId === l.householdId)) throw notFound();
      if (l.shopperId !== w.personId) throw problem(409, "list_locked", "Reassigned", "This list was reassigned. It's no longer on your shopping lists.");
      return attachReceipt(campId, l, input, w.today);
    });
  },
};
