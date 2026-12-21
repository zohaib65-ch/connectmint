// BusinessConnect mock, M4 batch 4: inventory and purchasing (Business Pro), documents and compliance, reports and
// analytics (consolidated reporting on Enterprise), the rule-based AI assistant (Business Pro; every action is a
// suggestion a person confirms), recognition and rewards, and the public business directory. Rules are data:
// PURCHASE_FLOW, DOC_ACCESS, the reminder and rota rules below. Money is integer minor units in the business's currency.

import "server-only";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, validation } from "../../errors";
import { delay } from "../../mock/core";
import { mockUploadUrl } from "../../mock/uploads";
import {
  RECOGNITION_ALLOWANCE,
  RECOGNITION_VALUES,
  REPORT_DAYS,
  seedBizDocuments,
  seedCertifications,
  seedDirectoryOnly,
  seedInventory,
  seedListings,
  seedPayRates,
  seedPayRules,
  seedPurchases,
  seedRecognitions,
  seedRedemptions,
  seedReminders,
  seedReportMonth,
  seedRewards,
  seedServices,
  seedStockMoves,
  seedSuppliers,
} from "@/demo-data/businesses";
import { addDaysToLocalDate, zonedToUtc } from "@/lib/format/date";
import type { BusinessesApi } from "./contract";
import { businessesDb, checkVersion, DATE, has, inScope, locationsOf, memberName, moduleOn, need, nextId, once, pausedIds, weekStartOf, who, writableLocation, type Who } from "./mock";
import { businessWorkMock } from "./mock-work";
import type {
  AiSuggestion,
  AiSummary,
  AuditEntry,
  BusinessAlert,
  BusinessAnalytics,
  BusinessDocument,
  BusinessReminder,
  Certification,
  ComplianceItem,
  DirectoryListing,
  DocumentAccess,
  DocumentKind,
  DocumentVersion,
  ExpiryStatus,
  InventoryItem,
  PurchaseRequest,
  PurchaseStatus,
  Recognition,
  StockMovement,
  StockMovementKind,
  Supplier,
} from "./types";

// ---- Store -------------------------------------------------------------------------------------------------------------

type StoredSupplier = { id: string; businessId: string; name: string; contact?: string; email?: string; phone?: string; categories: string[]; leadDays: number; active: boolean; version: number };
type StoredItem = { id: string; businessId: string; locationId: string; sku: string; name: string; category: string; unit: string; onHand: number; reorderLevel: number; reorderQty: number; unitCostMinor: number; supplierId?: string; lastCountedOn?: string; active: boolean; version: number };
type StoredMove = { id: string; businessId: string; itemId: string; kind: StockMovementKind; quantity: number; balance: number; at: string; byId: string; note?: string; purchaseNumber?: string };
type StoredPurchase = { id: string; number: string; businessId: string; supplierId: string; locationId: string; lines: { itemId: string; quantity: number; unitCostMinor: number }[]; status: PurchaseStatus; requestedById: string; requestedOn: string; neededBy?: string; note?: string; decision?: { by: string; on: string; note?: string }; history: AuditEntry[]; version: number };
type StoredDoc = { id: string; businessId: string; title: string; kind: DocumentKind; access: DocumentAccess; locationId?: string; issuer?: string; reference?: string; expiresOn?: string; reminderDays: number; versions: DocumentVersion[]; lastReminder?: string; history: AuditEntry[]; version: number };
type StoredCert = { id: string; businessId: string; memberId: string; name: string; issuer?: string; number?: string; issuedOn?: string; expiresOn?: string; file?: { name: string; url: string }; lastReminder?: string; version: number };
type StoredReminder = { id: string; businessId: string; memberId: string; text: string; dueOn: string; createdBy: string; href?: string; done: boolean; fromAi: boolean; version: number };
type StoredSuggestion = Omit<AiSuggestion, "source"> & { businessId: string; ownerId: string; key: string; source?: { label: string; href: string } };
type StoredRecognition = { id: string; businessId: string; fromId: string; toIds: string[]; value: string; message: string; points: number; at: string };
type StoredRedemption = { id: string; businessId: string; memberId: string; rewardId: string; points: number; status: "requested" | "approved" | "declined"; at: string; decision?: { by: string; on: string }; version: number };
type ReportData = ReturnType<typeof seedReportMonth>;
type StoredListing = { listed: boolean; summary: string; areas: string[]; email?: string; phone?: string; website?: string; version: number };

type OpsCtx = { now: number; dayOf: (businessId: string, d: number) => string; tzOf: (businessId: string) => string };

export function buildOps({ now, dayOf, tzOf, nameOf }: OpsCtx & { nameOf: (id: string | undefined) => string }) {
  const at = (businessId: string, d: number, hour = 10) => zonedToUtc(dayOf(businessId, d), `${String(hour).padStart(2, "0")}:00`, tzOf(businessId));
  const suppliers = new Map(seedSuppliers.map((s) => [s.id, { ...s, version: 1 } as StoredSupplier]));
  const items = new Map<string, StoredItem>();
  for (const [id, businessId, locationId, sku, name, category, unit, onHand, reorderLevel, reorderQty, unitCostMinor, supplierId, counted] of seedInventory)
    items.set(id, { id, businessId, locationId, sku, name, category, unit, onHand, reorderLevel, reorderQty, unitCostMinor, supplierId, lastCountedOn: dayOf(businessId, -counted), active: true, version: 1 });
  const moves: StoredMove[] = [];
  // Balances are worked backwards from today's on-hand so the history adds up.
  for (const item of items.values()) {
    const mine = seedStockMoves.filter((m) => m[0] === item.id).sort((a, b) => a[1] - b[1]);
    let balance = item.onHand;
    for (const [, daysAgo, kind, quantity, by, note] of mine) {
      moves.push({ id: `mv_${moves.length + 1}`, businessId: item.businessId, itemId: item.id, kind, quantity, balance, at: at(item.businessId, -daysAgo, 9 + (moves.length % 6)), byId: by, note: kind === "received" ? undefined : note, purchaseNumber: kind === "received" ? note : undefined });
      balance -= quantity;
    }
    moves.push({ id: `mv_${moves.length + 1}`, businessId: item.businessId, itemId: item.id, kind: "opening", quantity: balance, balance, at: at(item.businessId, -40, 8), byId: "" });
  }
  const purchases = new Map<string, StoredPurchase>();
  for (const [id, number, businessId, supplierId, locationId, lines, status, by, daysAgo, note] of seedPurchases) {
    const on = dayOf(businessId, -daysAgo);
    const history: AuditEntry[] = [{ id: `au_${id}_1`, at: at(businessId, -daysAgo, 9), by: nameOf(by) || "Former member", to: "pending", note: "Requested" }];
    const approver = businessId === "biz_harbor" ? "Priyanka Nair" : "Jonas Berg";
    if (status !== "pending") history.push({ id: `au_${id}_2`, at: at(businessId, -daysAgo, 15), by: approver, from: "pending", to: status === "rejected" ? "rejected" : "approved", note: status === "rejected" ? note : undefined });
    if (status === "ordered" || status === "received") history.push({ id: `au_${id}_3`, at: at(businessId, -daysAgo + 1, 10), by: nameOf(by), from: "approved", to: "ordered" });
    if (status === "received") history.push({ id: `au_${id}_4`, at: at(businessId, -daysAgo + 3, 11), by: nameOf(by), from: "ordered", to: "received" });
    purchases.set(id, {
      id,
      number,
      businessId,
      supplierId,
      locationId,
      lines: lines.map(([itemId, quantity]) => ({ itemId, quantity, unitCostMinor: items.get(itemId)?.unitCostMinor ?? 0 })),
      status,
      requestedById: by,
      requestedOn: on,
      note: status === "rejected" ? undefined : note,
      neededBy: status === "pending" ? dayOf(businessId, 3) : undefined,
      decision: status === "pending" ? undefined : { by: approver, on: dayOf(businessId, -daysAgo), note: status === "rejected" ? note : undefined },
      history,
      version: 1,
    });
  }

  const docs = new Map<string, StoredDoc>();
  for (const [id, businessId, title, kind, access, locationId, issuer, reference, expires, reminderDays, versions] of seedBizDocuments) {
    const vs: DocumentVersion[] = versions.map(([name, daysAgo, by, note], i) => ({ number: i + 1, name, url: "/mock/admin/invoice-sample.pdf", uploadedOn: dayOf(businessId, -daysAgo), by: nameOf(by), note }));
    docs.set(id, {
      id,
      businessId,
      title,
      kind,
      access,
      locationId: locationId ?? undefined,
      issuer: issuer ?? undefined,
      reference: reference ?? undefined,
      expiresOn: expires === null ? undefined : dayOf(businessId, expires),
      reminderDays,
      versions: vs,
      history: vs.map((v, i) => ({ id: `au_${id}_${i}`, at: zonedToUtc(v.uploadedOn, "10:00", tzOf(businessId)), by: v.by, from: i ? `v${i}` : undefined, to: `v${v.number}`, note: v.note ?? (i ? undefined : "Uploaded") })),
      version: 1,
    });
  }
  const certs = new Map<string, StoredCert>();
  for (const [id, memberId, name, issuer, number, issued, expires] of seedCertifications)
    certs.set(id, { id, businessId: "biz_harbor", memberId, name, issuer, number: number ?? undefined, issuedOn: dayOf("biz_harbor", -issued), expiresOn: expires === null ? undefined : dayOf("biz_harbor", expires), file: { name: `${name}.pdf`, url: "/mock/admin/invoice-sample.pdf" }, version: 1 });

  const reminders = new Map<string, StoredReminder>();
  for (const [id, memberId, text, due, by, done] of seedReminders) reminders.set(id, { id, businessId: "biz_harbor", memberId, text, dueOn: dayOf("biz_harbor", due), createdBy: by, done, fromAi: false, version: 1 });

  const recognitions: StoredRecognition[] = seedRecognitions.map(([id, fromId, toIds, value, message, points, daysAgo]) => ({ id, businessId: "biz_harbor", fromId, toIds, value, message, points, at: at("biz_harbor", -daysAgo, 11) }));
  const redemptions = new Map<string, StoredRedemption>();
  for (const [id, memberId, rewardId, status, daysAgo] of seedRedemptions)
    redemptions.set(id, { id, businessId: "biz_harbor", memberId, rewardId, points: seedRewards.find((r) => r.id === rewardId)!.points, status, at: at("biz_harbor", -daysAgo, 12), decision: status === "requested" ? undefined : { by: "Claire Dubois", on: dayOf("biz_harbor", -daysAgo + 1) }, version: 1 });

  const raw = seedReportMonth();
  const report = {
    attendance: raw.attendance.map((a) => ({ ...a, date: dayOf("biz_harbor", a.day) })),
    tasks: raw.tasks.map((t) => ({ ...t, date: dayOf("biz_harbor", t.day), done: t.doneDay === null ? null : dayOf("biz_harbor", t.doneDay), due: dayOf("biz_harbor", t.dueDay) })),
    jobs: raw.jobs.map((j) => ({ ...j, date: dayOf("biz_harbor", j.day) })),
    expenses: raw.expenses.map((x) => ({ ...x, date: dayOf("biz_harbor", x.day) })),
  };

  const listings = new Map<string, StoredListing>(Object.entries(seedListings).map(([k, v]) => [k, { ...v, version: 1 }]));
  void now;
  return {
    suppliers,
    items,
    moves,
    purchases,
    docs,
    certs,
    reminders,
    suggestions: new Map<string, StoredSuggestion>(),
    recognitions,
    redemptions,
    report,
    listings,
    counters: new Map<string, number>([["biz_harbor~pr", 101]]),
  };
}
type Ops = ReturnType<typeof buildOps>;
const ops = (): Ops => businessesDb().ops;
type ReportRow = Ops["report"];
export type { ReportData, ReportRow };

// ---- Helpers ----------------------------------------------------------------------------------------------------------

const money = (w: Who, amountMinor: number) => ({ amountMinor, currency: w.b.currency });
const audit = (w: Who, from: string | undefined, to: string, note?: string): AuditEntry => ({ id: nextId("au"), at: new Date().toISOString(), by: w.m.name, from, to, note });
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const int = (n: unknown) => typeof n === "number" && Number.isInteger(n);
const staff = (w: Who) => w.m.role !== "customer";
const base = (w: Who) => `/business/${w.b.slug}`;
function nextNumber(businessId: string, kind: string, start: number) {
  const k = `${businessId}~${kind}`;
  const n = (ops().counters.get(k) ?? start) + 1;
  ops().counters.set(k, n);
  return n;
}

/** Expiry status from a date and the item's reminder window. */
export function expiryOf(today: string, expiresOn: string | undefined, reminderDays: number): { status: ExpiryStatus; daysLeft?: number } {
  if (!expiresOn) return { status: "no_expiry" };
  const daysLeft = daysBetween(today, expiresOn);
  return { status: daysLeft < 0 ? "expired" : daysLeft <= reminderDays ? "expiring" : "valid", daysLeft };
}
/** Certifications always warn 30 days ahead. */
const CERT_REMINDER_DAYS = 30;

// ---- Inventory and purchasing ------------------------------------------------------------------------------------------

function inventoryOn(w: Who) {
  moduleOn(w, "inventory");
  need(w, "inventory.view");
}
const onOrderOf = (itemId: string) =>
  [...ops().purchases.values()].filter((p) => ["pending", "approved", "ordered"].includes(p.status)).reduce((n, p) => n + p.lines.filter((l) => l.itemId === itemId).reduce((m, l) => m + l.quantity, 0), 0);
function toItem(w: Who, x: StoredItem): InventoryItem {
  const sup = x.supplierId ? ops().suppliers.get(x.supplierId) : undefined;
  return { id: x.id, sku: x.sku, name: x.name, category: x.category, unit: x.unit, locationId: x.locationId, onHand: x.onHand, reorderLevel: x.reorderLevel, reorderQty: x.reorderQty, unitCost: money(w, x.unitCostMinor), value: money(w, x.unitCostMinor * Math.max(0, x.onHand)), supplierId: x.supplierId, supplierName: sup?.name, low: x.active && x.onHand <= x.reorderLevel, onOrder: onOrderOf(x.id), lastCountedOn: x.lastCountedOn, active: x.active, version: x.version };
}
function toMove(x: StoredMove): StockMovement {
  const item = ops().items.get(x.itemId)!;
  return { id: x.id, itemId: x.itemId, itemName: item.name, unit: item.unit, locationId: item.locationId, kind: x.kind, quantity: x.quantity, balance: x.balance, at: x.at, by: x.byId ? memberName(x.byId) : "Opening balance", note: x.note, purchaseNumber: x.purchaseNumber };
}
function toSupplier(x: StoredSupplier): Supplier {
  const open = [...ops().purchases.values()].filter((p) => p.supplierId === x.id && ["approved", "ordered"].includes(p.status)).length;
  return { id: x.id, name: x.name, contact: x.contact, email: x.email, phone: x.phone, categories: [...x.categories], leadDays: x.leadDays, active: x.active, openOrders: open, version: x.version };
}

/**
 * Purchase flow as data: who may take each step, from which statuses, and why it is blocked. Approvers never approve
 * their own request; receiving adds every line to stock as a "received" movement.
 */
const PURCHASE_FLOW: Record<"approve" | "reject" | "order" | "receive" | "cancel", { from: PurchaseStatus[]; to: PurchaseStatus; perm: "purchasing.approve" | "inventory.manage"; ownBlocked?: string; requesterOk?: boolean }> = {
  approve: { from: ["pending"], to: "approved", perm: "purchasing.approve", ownBlocked: "You can't approve your own request. Someone else with approval rights has to." },
  reject: { from: ["pending"], to: "rejected", perm: "purchasing.approve", ownBlocked: "You can't decide your own request." },
  order: { from: ["approved"], to: "ordered", perm: "inventory.manage" },
  receive: { from: ["ordered"], to: "received", perm: "inventory.manage" },
  cancel: { from: ["pending", "approved"], to: "cancelled", perm: "inventory.manage", requesterOk: true },
};
function purchaseNext(w: Who, p: StoredPurchase): PurchaseRequest["next"] {
  return (Object.keys(PURCHASE_FLOW) as (keyof typeof PURCHASE_FLOW)[])
    .filter((a) => PURCHASE_FLOW[a].from.includes(p.status) && (w.perms.includes(PURCHASE_FLOW[a].perm) || (PURCHASE_FLOW[a].requesterOk && p.requestedById === w.m.id)))
    .map((action) => ({ action, blockedBy: PURCHASE_FLOW[action].ownBlocked && p.requestedById === w.m.id ? PURCHASE_FLOW[action].ownBlocked! : pausedIds(w.b).includes(p.locationId) ? "This location is paused on your plan." : null }));
}
function toPurchase(w: Who, p: StoredPurchase): PurchaseRequest {
  const lines = p.lines.map((l) => {
    const item = ops().items.get(l.itemId);
    return { itemId: l.itemId, itemName: item?.name ?? "Removed item", unit: item?.unit ?? "", quantity: l.quantity, unitCost: money(w, l.unitCostMinor), total: money(w, l.unitCostMinor * l.quantity) };
  });
  return {
    id: p.id,
    number: p.number,
    supplierId: p.supplierId,
    supplierName: ops().suppliers.get(p.supplierId)?.name ?? "Removed supplier",
    locationId: p.locationId,
    lines,
    total: money(w, lines.reduce((n, l) => n + l.total.amountMinor, 0)),
    status: p.status,
    requestedBy: { id: p.requestedById, name: memberName(p.requestedById) },
    requestedOn: p.requestedOn,
    neededBy: p.neededBy,
    note: p.note,
    decision: p.decision,
    next: purchaseNext(w, p),
    history: [...p.history].reverse(),
    version: p.version,
  };
}
function itemIn(w: Who, itemId: string) {
  const x = ops().items.get(itemId);
  if (!x || x.businessId !== w.b.id || !w.scope.includes(x.locationId)) throw notFound();
  return x;
}
function validateItem(w: Who, input: { name: string; sku: string; category: string; unit: string; reorderLevel: number; reorderQty: number; unitCostMinor: number; supplierId?: string; onHand?: number }) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter the item's name." });
  if (!has(input.sku)) errors.push({ field: "sku", code: "required", message: "Enter a SKU or short code." });
  if (!has(input.category)) errors.push({ field: "category", code: "required", message: "Enter a category." });
  if (!has(input.unit)) errors.push({ field: "unit", code: "required", message: "Enter the unit, like box or can." });
  if (!int(input.reorderLevel) || input.reorderLevel < 0) errors.push({ field: "reorderLevel", code: "invalid", message: "Enter a whole number, 0 or more." });
  if (!int(input.reorderQty) || input.reorderQty < 1) errors.push({ field: "reorderQty", code: "invalid", message: "Enter how many to order, at least 1." });
  if (!int(input.unitCostMinor) || input.unitCostMinor < 0) errors.push({ field: "unitCostMinor", code: "invalid", message: "Enter the cost per unit." });
  if (input.onHand !== undefined && (!int(input.onHand) || input.onHand < 0)) errors.push({ field: "onHand", code: "invalid", message: "Enter a whole number, 0 or more." });
  if (input.supplierId && ops().suppliers.get(input.supplierId)?.businessId !== w.b.id) errors.push({ field: "supplierId", code: "invalid", message: "Choose a supplier from the list." });
  if (errors.length) throw validation(errors);
}
function addMove(w: Who, item: StoredItem, kind: StockMovementKind, quantity: number, note?: string, purchaseNumber?: string) {
  item.onHand += quantity;
  item.version++;
  ops().moves.push({ id: nextId("mv"), businessId: w.b.id, itemId: item.id, kind, quantity, balance: item.onHand, at: new Date().toISOString(), byId: w.m.id, note, purchaseNumber });
}

// ---- Documents and compliance ------------------------------------------------------------------------------------------

/** Who sees a document, by its access level. Customers never see business documents. */
const DOC_ACCESS: Record<DocumentAccess, (w: Who) => boolean> = {
  everyone: (w) => staff(w),
  managers: (w) => ["owner", "admin", "manager"].includes(w.m.role),
  finance: (w) => ["owner", "admin", "finance"].includes(w.m.role),
  owners: (w) => ["owner", "admin"].includes(w.m.role),
};
const docVisible = (w: Who, d: StoredDoc) => d.businessId === w.b.id && DOC_ACCESS[d.access](w) && (!d.locationId || w.scope.includes(d.locationId));
const certVisible = (w: Who, c: StoredCert) => {
  if (c.businessId !== w.b.id) return false;
  if (c.memberId === w.m.id) return true;
  const m = businessesDb().members.get(c.memberId);
  return w.perms.includes("documents.manage") && Boolean(m && m.locationIds.some((l) => w.scope.includes(l)));
};
function toDoc(w: Who, d: StoredDoc): BusinessDocument {
  const e = expiryOf(w.today, d.expiresOn, d.reminderDays);
  return { id: d.id, title: d.title, kind: d.kind, access: d.access, locationId: d.locationId, issuer: d.issuer, reference: d.reference, expiresOn: d.expiresOn, reminderDays: d.reminderDays, ...e, current: d.versions[d.versions.length - 1]!, versions: [...d.versions].reverse(), lastReminder: d.lastReminder, history: [...d.history].reverse(), version: d.version };
}
function toCert(w: Who, c: StoredCert): Certification {
  return { id: c.id, memberId: c.memberId, memberName: memberName(c.memberId), name: c.name, issuer: c.issuer, number: c.number, issuedOn: c.issuedOn, expiresOn: c.expiresOn, ...expiryOf(w.today, c.expiresOn, CERT_REMINDER_DAYS), file: c.file, lastReminder: c.lastReminder, version: c.version };
}
function complianceItems(w: Who): ComplianceItem[] {
  const out: ComplianceItem[] = [];
  for (const d of ops().docs.values())
    if (docVisible(w, d) && d.expiresOn) {
      const e = expiryOf(w.today, d.expiresOn, d.reminderDays);
      out.push({ kind: "document", id: d.id, title: d.title, expiresOn: d.expiresOn, daysLeft: e.daysLeft!, status: e.status, reminderDays: d.reminderDays, lastReminder: d.lastReminder, version: d.version });
    }
  for (const c of ops().certs.values())
    if (certVisible(w, c) && c.expiresOn) {
      const e = expiryOf(w.today, c.expiresOn, CERT_REMINDER_DAYS);
      out.push({ kind: "certification", id: c.id, title: c.name, who: memberName(c.memberId), expiresOn: c.expiresOn, daysLeft: e.daysLeft!, status: e.status, reminderDays: CERT_REMINDER_DAYS, lastReminder: c.lastReminder, version: c.version });
    }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}
function complianceOn(w: Who) {
  if (!staff(w)) throw notFound();
  need(w, "documents.view");
}
const ownerId = (w: Who) => [...businessesDb().members.values()].find((m) => m.businessId === w.b.id && m.role === "owner")?.id ?? w.m.id;

// ---- Reminders and AI ------------------------------------------------------------------------------------------------

function toReminder(r: StoredReminder): BusinessReminder {
  return { id: r.id, text: r.text, dueOn: r.dueOn, memberId: r.memberId, memberName: memberName(r.memberId), createdBy: r.createdBy, href: r.href, done: r.done, fromAi: r.fromAi, version: r.version };
}
function addReminder(w: Who, memberId: string, text: string, dueOn: string, href: string | undefined, fromAi: boolean) {
  const r: StoredReminder = { id: nextId("rem"), businessId: w.b.id, memberId, text, dueOn, createdBy: fromAi ? `${w.m.name} (from a suggestion)` : w.m.name, href, done: false, fromAi, version: 1 };
  ops().reminders.set(r.id, r);
  return r;
}
function aiOn(w: Who) {
  if (!staff(w)) throw notFound();
  moduleOn(w, "ai");
}
const toSuggestion = (x: StoredSuggestion): AiSuggestion => ({ id: x.id, kind: x.kind, title: x.title, why: x.why, status: x.status, createdAt: x.createdAt, source: x.source, shift: x.shift, task: x.task, reminder: x.reminder, result: x.result, decidedBy: x.decidedBy, version: x.version });
function suggest(w: Who, key: string, s: Omit<StoredSuggestion, "id" | "businessId" | "ownerId" | "key" | "status" | "createdAt" | "version">) {
  const all = ops().suggestions;
  const k = `${w.b.id}~${w.m.id}~${key}`;
  const found = [...all.values()].find((x) => x.key === k);
  if (found) return found;
  const x: StoredSuggestion = { ...s, id: nextId("ai"), businessId: w.b.id, ownerId: w.m.id, key: k, status: "pending", createdAt: new Date().toISOString(), version: 1 };
  all.set(x.id, x);
  return x;
}

/** Rule: a coverage gap in the next 7 days → offer an 08:00–16:00 shift to the first colleague at that location the schedule rules allow. */
async function rotaSuggestions(session: Session, w: Who) {
  if (!w.perms.includes("schedule.manage") || !w.features.includes("scheduling") || !w.b.modules.includes("scheduling")) return;
  const from = addDaysToLocalDate(w.today, 1);
  const to = addDaysToLocalDate(w.today, 7);
  const sched = await businessWorkMock.businessSchedule(session, w.b.id, { from, to }, null);
  const gaps = sched.alerts.filter((a) => a.kind === "coverage" && a.date && a.locationId).slice(0, 3);
  const db = businessesDb();
  for (const g of gaps) {
    const candidates = [...db.members.values()].filter((m) => m.businessId === w.b.id && m.status === "active" && ["employee", "manager"].includes(m.role) && m.locationIds.includes(g.locationId!));
    for (const m of candidates) {
      const conflicts = await businessWorkMock.checkBusinessShift(session, w.b.id, { memberId: m.id, locationId: g.locationId!, date: g.date!, startTime: "08:00", endTime: "16:00" });
      if (conflicts.some((c) => c.blocking)) continue;
      const loc = locationsOf(w.b.id).find((l) => l.id === g.locationId)?.name ?? "";
      suggest(w, `rota:${g.locationId}:${g.date}`, {
        kind: "rota",
        title: `Add ${m.name.split(" ")[0]} at ${loc} on ${g.date}`,
        why: `${g.title}. ${m.name} works at ${loc}, has no clash that day and stays within the rest and hours rules.`,
        source: { label: "Rota", href: `${base(w)}/schedule?date=${g.date}` },
        shift: { memberId: m.id, memberName: m.name, locationId: g.locationId!, date: g.date!, startTime: "08:00", endTime: "16:00" },
      });
      break;
    }
  }
}
/** Rules: expiring compliance, low stock and unanswered purchase requests each become a reminder for the right person. */
function reminderSuggestions(w: Who) {
  if (w.perms.includes("documents.manage")) {
    for (const c of complianceItems(w).filter((x) => x.status !== "valid").slice(0, 3)) {
      const target = c.kind === "certification" ? ops().certs.get(c.id)!.memberId : ownerId(w);
      suggest(w, `rem:${c.kind}:${c.id}`, {
        kind: "reminder",
        title: c.status === "expired" ? `Remind about the expired ${c.title.toLowerCase()}` : `Remind about the ${c.title.toLowerCase()} renewal`,
        why: c.status === "expired" ? `${c.who ? `${c.who}'s ` : ""}${c.title} expired ${-c.daysLeft} day${c.daysLeft === -1 ? "" : "s"} ago.` : `${c.title} expires in ${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"}.`,
        source: { label: "Compliance", href: `${base(w)}/compliance` },
        reminder: { memberId: target, memberName: memberName(target), text: c.status === "expired" ? `Renew ${c.title} (expired ${c.expiresOn})` : `Renew ${c.title} before ${c.expiresOn}`, dueOn: c.status === "expired" ? w.today : addDaysToLocalDate(c.expiresOn, -7) < w.today ? w.today : addDaysToLocalDate(c.expiresOn, -7), href: `${base(w)}/compliance` },
      });
    }
  }
  if (w.perms.includes("inventory.manage") && w.features.includes("inventory") && w.b.modules.includes("inventory")) {
    const low = [...ops().items.values()].filter((x) => x.businessId === w.b.id && w.scope.includes(x.locationId) && x.active && x.onHand <= x.reorderLevel && !onOrderOf(x.id));
    if (low.length)
      suggest(w, `rem:low:${low.map((x) => x.id).join(",")}`, {
        kind: "reminder",
        title: `Reorder ${low.length} low item${low.length === 1 ? "" : "s"}`,
        why: `${low.map((x) => `${x.name} (${x.onHand} left, reorder at ${x.reorderLevel})`).join("; ")}. Nothing is on order for ${low.length === 1 ? "it" : "them"}.`,
        source: { label: "Inventory", href: `${base(w)}/inventory?low=1` },
        reminder: { memberId: w.m.id, memberName: w.m.name, text: `Raise a purchase request for ${low.map((x) => x.name).join(", ")}`, dueOn: w.today, href: `${base(w)}/inventory/purchases?new=1` },
      });
  }
}

const ACTION_PATTERNS = [/\bcan (you|someone)\b/i, /\bplease\b/i, /\bneeds? (approving|to)\b/i, /\b(adding|add) it\b/i, /\bis due\b/i, /\bshould\b/i];
const DUE_WORDS: [RegExp, number][] = [[/\btomorrow\b/i, 1], [/\bmonday\b/i, -1], [/\bfriday\b/i, -5], [/\bnext week\b/i, 7], [/\bthree weeks\b/i, 21]];
const nextWeekday = (today: string, dow: number) => {
  for (let i = 1; i <= 7; i++) {
    const d = addDaysToLocalDate(today, i);
    if (new Date(`${d}T12:00:00Z`).getUTCDay() === dow) return d;
  }
  return today;
};
/** Rule-based summary: who spoke, questions (sentences with "?"), decisions ("booked", "agreed", "yes"), and action lines. */
function summarise(w: Who, title: string, source: AiSummary["source"], lines: { who?: string; whoId?: string; text: string; locationId?: string }[]): AiSummary {
  const sentences = lines.flatMap((l) => l.text.split(/(?<=[.?!])\s+/).filter((s) => s.trim()).map((s) => ({ ...l, text: s.trim() })));
  const questions = sentences.filter((s) => s.text.endsWith("?")).map((s) => (s.who ? `${s.who}: ${s.text}` : s.text));
  const decisions = sentences.filter((s) => /\b(booked|agreed|decided|approved|confirmed|yes|count me in|got it)\b/i.test(s.text)).map((s) => (s.who ? `${s.who}: ${s.text}` : s.text));
  const actions = sentences.filter((s) => ACTION_PATTERNS.some((p) => p.test(s.text)));
  const people = [...new Set(lines.map((l) => l.who).filter(Boolean))];
  const points = [
    `${lines.length} message${lines.length === 1 ? "" : "s"}${people.length ? ` from ${people.join(", ")}` : ""}.`,
    ...sentences.filter((s) => !s.text.endsWith("?")).slice(0, 3).map((s) => s.text),
  ];
  const db = businessesDb();
  const firstLoc = locationsOf(w.b.id).find((l) => w.scope.includes(l.id))!.id;
  const tasks = w.perms.includes("tasks.manage") && w.features.includes("tasks") && w.b.modules.includes("tasks")
    ? actions.slice(0, 4).map((a, i) => {
        const named = [...db.members.values()].find((m) => m.businessId === w.b.id && m.status === "active" && m.role !== "customer" && new RegExp(`\\b${m.name.split(" ")[0]}\\b`).test(a.text) && m.id !== a.whoId);
        const due = DUE_WORDS.find(([re]) => re.test(a.text));
        const dueOn = due ? (due[1] < 0 ? nextWeekday(w.today, -due[1]) : addDaysToLocalDate(w.today, due[1])) : undefined;
        const clean = a.text.replace(/^(also|so),?\s*/i, "").replace(/\b(can you|can someone|please)\b,?\s*/gi, "").replace(/\?$/, "").trim();
        const title = clean.charAt(0).toUpperCase() + clean.slice(1, 90);
        const loc = a.locationId && w.scope.includes(a.locationId) ? a.locationId : (named?.locationIds.find((l) => w.scope.includes(l)) ?? firstLoc);
        return toSuggestion(
          suggest(w, `task:${source.href ?? title}:${i}:${title}`, {
            kind: "tasks",
            title,
            why: `From ${a.who ?? "the notes"}: “${a.text}”`,
            source: source.href ? { label: source.label, href: source.href } : undefined,
            task: { title, assigneeId: named?.id, assigneeName: named?.name, locationId: loc, dueOn, quote: a.text },
          }),
        );
      })
    : [];
  return { title, source, points, decisions, actions: actions.map((s) => (s.who ? `${s.who}: ${s.text}` : s.text)), questions, tasks };
}

// ---- Analytics ------------------------------------------------------------------------------------------------------

function analytics(w: Who, range: { from: string; to: string }, locationId: string | null): BusinessAnalytics {
  const r = ops().report;
  const locs = inScope(w, locationId);
  const inRange = (d: string) => d >= range.from && d <= range.to;
  const db = businessesDb();
  const memberLoc = (id: string) => db.members.get(id)?.locationIds ?? [];
  const onLoc = (id: string) => memberLoc(id).some((l) => locs.includes(l));
  const isHarbor = w.b.id === "biz_harbor";
  const att = isHarbor ? r.attendance.filter((a) => inRange(a.date) && onLoc(a.memberId)) : [];
  const weeks = [...new Set(att.map((a) => weekStartOf(a.date)).concat(isHarbor ? r.tasks.filter((t) => inRange(t.date)).map((t) => weekStartOf(t.date)) : []))].sort();
  const byMember = new Map<string, typeof att>();
  for (const a of att) byMember.set(a.memberId, [...(byMember.get(a.memberId) ?? []), a]);
  const rules = seedPayRules[w.b.id] ?? { overtimeMultiplier: 1.5 };
  const overtimeAfter = (businessesDb().rules.get(w.b.id)?.overtimeAfterHours ?? 40) * 60;
  const overtimeOf = (rows: typeof att) => {
    const perWeek = new Map<string, number>();
    for (const a of rows) perWeek.set(weekStartOf(a.date), (perWeek.get(weekStartOf(a.date)) ?? 0) + a.worked);
    return [...perWeek.values()].reduce((n, m) => n + Math.max(0, m - overtimeAfter), 0);
  };
  const rateOf = (id: string) => seedPayRates[id] ?? 0;
  const costOf = (id: string, rows: typeof att) => {
    const worked = rows.reduce((n, a) => n + a.worked, 0);
    const ot = overtimeOf(rows);
    return Math.round(((worked - ot) / 60) * rateOf(id) + (ot / 60) * rateOf(id) * rules.overtimeMultiplier);
  };
  const attendanceRows = [...byMember.entries()].map(([id, rows]) => {
    const scheduled = rows.reduce((n, a) => n + a.scheduled, 0);
    const worked = rows.reduce((n, a) => n + a.worked, 0);
    return { memberId: id, name: memberName(id), scheduledMinutes: scheduled, workedMinutes: worked, overtimeMinutes: overtimeOf(rows), late: rows.filter((a) => a.lateMinutes).length, missed: rows.filter((a) => a.missed).length, attendancePct: scheduled ? Math.round((rows.filter((a) => !a.missed).length / rows.length) * 100) : 0 };
  });
  const fin = w.perms.includes("finance.view");
  const tasksIn = isHarbor ? r.tasks.filter((t) => inRange(t.date) && locs.includes(t.locationId)) : [];
  const taskPeople = new Map<string, typeof tasksIn>();
  for (const t of tasksIn) taskPeople.set(t.assigneeId, [...(taskPeople.get(t.assigneeId) ?? []), t]);
  const services = (seedServices[w.b.id] ?? []).map((s) => s.name);
  const jobs = isHarbor ? r.jobs.filter((j) => inRange(j.date) && locs.includes(j.locationId)) : [];
  const expenses = isHarbor ? r.expenses.filter((x) => inRange(x.date) && locs.includes(x.locationId)) : [];
  const labourOfJob = (j: (typeof jobs)[number]) => Math.round((j.minutes / 60) * rateOf(j.memberId));
  const profit = (js: typeof jobs, xs: typeof expenses) => {
    const revenue = js.reduce((n, j) => n + j.revenueMinor, 0);
    const labour = js.reduce((n, j) => n + labourOfJob(j), 0);
    const exp = xs.reduce((n, x) => n + x.amountMinor, 0);
    return { revenue, labour, exp, margin: revenue - labour - exp };
  };
  const consolidatedOk = w.features.includes("consolidated_reporting") && fin;
  return {
    range,
    location: locationId,
    attendance: {
      byWeek: weeks.map((wk) => {
        const rows = att.filter((a) => weekStartOf(a.date) === wk);
        return { week: wk, scheduledMinutes: rows.reduce((n, a) => n + a.scheduled, 0), workedMinutes: rows.reduce((n, a) => n + a.worked, 0), late: rows.filter((a) => a.lateMinutes).length };
      }),
      rows: attendanceRows.sort((a, b) => a.name.localeCompare(b.name)),
    },
    labour: fin
      ? {
          byWeek: weeks.map((wk) => {
            const rows = att.filter((a) => weekStartOf(a.date) === wk);
            const ids = [...new Set(rows.map((a) => a.memberId))];
            return { week: wk, minutes: rows.reduce((n, a) => n + a.worked, 0), cost: money(w, ids.reduce((n, id) => n + costOf(id, rows.filter((a) => a.memberId === id)), 0)) };
          }),
          rows: [...byMember.entries()].map(([id, rows]) => ({ memberId: id, name: memberName(id), approvedMinutes: rows.reduce((n, a) => n + a.worked, 0), overtimeMinutes: overtimeOf(rows), rate: money(w, rateOf(id)), cost: money(w, costOf(id, rows)) })).sort((a, b) => b.cost.amountMinor - a.cost.amountMinor),
          total: money(w, [...byMember.entries()].reduce((n, [id, rows]) => n + costOf(id, rows), 0)),
        }
      : null,
    tasks: {
      byWeek: weeks.map((wk) => ({ week: wk, created: tasksIn.filter((t) => weekStartOf(t.date) === wk).length, completed: tasksIn.filter((t) => t.done && weekStartOf(t.done) === wk).length })),
      rows: [...taskPeople.entries()]
        .map(([id, ts]) => {
          const done = ts.filter((t) => t.done);
          return { name: memberName(id), done: done.length, open: ts.length - done.length, overdue: ts.filter((t) => !t.done && t.due < w.today).length, onTimePct: done.length ? Math.round((done.filter((t) => t.done! <= t.due).length / done.length) * 100) : 0 };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
      completionPct: tasksIn.length ? Math.round((tasksIn.filter((t) => t.done).length / tasksIn.length) * 100) : 0,
    },
    profitability: fin
      ? {
          rows: services
            .map((name, i) => {
              const p = profit(jobs.filter((j) => j.service === i), expenses.filter((x) => x.service === i));
              return { service: name, jobs: jobs.filter((j) => j.service === i).length, revenue: money(w, p.revenue), labour: money(w, p.labour), expenses: money(w, p.exp), margin: money(w, p.margin), marginPct: p.revenue ? Math.round((p.margin / p.revenue) * 100) : 0 };
            })
            .filter((x) => x.jobs || x.expenses.amountMinor),
        }
      : null,
    consolidated: consolidatedOk
      ? {
          rows: locationsOf(w.b.id).map((l) => {
            const js = isHarbor ? r.jobs.filter((j) => inRange(j.date) && j.locationId === l.id) : [];
            const xs = isHarbor ? r.expenses.filter((x) => inRange(x.date) && x.locationId === l.id) : [];
            const as = isHarbor ? r.attendance.filter((a) => inRange(a.date) && memberLoc(a.memberId)[0] === l.id) : [];
            const ids = [...new Set(as.map((a) => a.memberId))];
            const labour = ids.reduce((n, id) => n + costOf(id, as.filter((a) => a.memberId === id)), 0);
            const revenue = js.reduce((n, j) => n + j.revenueMinor, 0);
            const exp = xs.reduce((n, x) => n + x.amountMinor, 0);
            return { locationId: l.id, name: l.name, revenue: money(w, revenue), labour: money(w, labour), expenses: money(w, exp), margin: money(w, revenue - labour - exp), workedMinutes: as.reduce((n, a) => n + a.worked, 0), tasksDone: isHarbor ? r.tasks.filter((t) => t.done && inRange(t.date) && t.locationId === l.id).length : 0, jobs: js.length };
          }),
        }
      : null,
  };
}

// ---- Recognition -----------------------------------------------------------------------------------------------------

const toRecognition = (x: StoredRecognition): Recognition => ({ id: x.id, from: { id: x.fromId, name: memberName(x.fromId) }, to: x.toIds.map((id) => ({ id, name: memberName(id) })), value: x.value, message: x.message, points: x.points, at: x.at });
function pointsOf(memberId: string) {
  const o = ops();
  const received = o.recognitions.filter((r) => r.toIds.includes(memberId)).reduce((n, r) => n + r.points, 0);
  const spent = [...o.redemptions.values()].filter((r) => r.memberId === memberId && r.status !== "declined").reduce((n, r) => n + r.points, 0);
  return received - spent;
}
const givenThisMonth = (w: Who) => ops().recognitions.filter((r) => r.fromId === w.m.id && r.at.slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((n, r) => n + r.points * r.toIds.length, 0);

// ---- Directory ---------------------------------------------------------------------------------------------------------

/** Every listed business (the one provider profile: directory and Connect Marketplace both read it). */
export function listingsAll(): DirectoryListing[] {
  const db = businessesDb();
  const own = [...db.businesses.values()]
    .filter((b) => ops().listings.get(b.id)?.listed && b.sub.status !== "cancelled" && b.sub.status !== "suspended")
    .map((b) => {
      const l = ops().listings.get(b.id)!;
      const locs = locationsOf(b.id);
      const services = [...(db.sales.services.values() as Iterable<{ businessId: string; name: string; active: boolean }>)].filter((s) => s.businessId === b.id && s.active).map((s) => s.name);
      return { slug: b.slug, name: b.name, industry: b.industry, summary: l.summary, services, areas: [...l.areas], city: locs[0]?.city ?? "", locations: locs.map((x) => ({ name: x.name, city: x.city })), email: l.email, phone: l.phone, website: l.website, onCollabMint: true };
    });
  return [...own, ...seedDirectoryOnly.map((x) => ({ ...x, onCollabMint: false }))].sort((a, b) => a.name.localeCompare(b.name));
}

// ---- Dashboard ------------------------------------------------------------------------------------------------------------

export function dashboardOps(w: Who, locs: string[]): BusinessAlert[] {
  const alerts: BusinessAlert[] = [];
  const o = ops();
  if (w.features.includes("inventory") && w.b.modules.includes("inventory") && w.perms.includes("inventory.view")) {
    const low = [...o.items.values()].filter((x) => x.businessId === w.b.id && locs.includes(x.locationId) && x.active && x.onHand <= x.reorderLevel);
    if (low.length) alerts.push({ id: "low-stock", tone: "attention", title: `${low.length} item${low.length === 1 ? "" : "s"} below reorder level`, detail: low.map((x) => x.name).join(", "), href: `${base(w)}/inventory?low=1` });
    if (w.perms.includes("purchasing.approve")) {
      const pending = [...o.purchases.values()].filter((p) => p.businessId === w.b.id && p.status === "pending" && locs.includes(p.locationId) && p.requestedById !== w.m.id);
      if (pending.length) alerts.push({ id: "purchases", tone: "info", title: `${pending.length} purchase request${pending.length === 1 ? "" : "s"} to approve`, detail: pending.map((p) => p.number).join(", "), href: `${base(w)}/inventory/purchases` });
    }
  }
  if (staff(w) && w.perms.includes("documents.view")) {
    const items = complianceItems(w).filter((c) => (w.perms.includes("documents.manage") || c.kind === "certification") && c.status !== "valid");
    const expired = items.filter((c) => c.status === "expired");
    if (expired.length) alerts.push({ id: "compliance-expired", tone: "danger", title: `${expired.length} expired`, detail: expired.map((c) => (c.who ? `${c.title} (${c.who})` : c.title)).join(", "), href: `${base(w)}/compliance` });
    const soon = items.filter((c) => c.status === "expiring");
    if (soon.length) alerts.push({ id: "compliance-soon", tone: "attention", title: `${soon.length} expiring soon`, detail: soon.map((c) => `${c.title} in ${c.daysLeft} days`).join(", "), href: `${base(w)}/compliance` });
  }
  const due = [...o.reminders.values()].filter((r) => r.businessId === w.b.id && r.memberId === w.m.id && !r.done && r.dueOn <= w.today);
  if (due.length) alerts.push({ id: "reminders", tone: "info", title: `${due.length} reminder${due.length === 1 ? "" : "s"} due`, detail: due.map((r) => r.text).join("; "), href: w.features.includes("ai") && w.b.modules.includes("ai") ? `${base(w)}/assistant?tab=reminders` : (r0(due)?.href ?? base(w)) });
  return alerts;
}
const r0 = <T>(xs: T[]) => xs[0];

// ---- API --------------------------------------------------------------------------------------------------------------

type OpsKeys =
  | "businessInventory"
  | "createBusinessItem"
  | "updateBusinessItem"
  | "moveBusinessStock"
  | "countBusinessStock"
  | "createBusinessSupplier"
  | "updateBusinessSupplier"
  | "createBusinessPurchase"
  | "businessPurchaseStep"
  | "businessCompliance"
  | "createBusinessDocument"
  | "updateBusinessDocument"
  | "createBusinessCertification"
  | "updateBusinessCertification"
  | "sendBusinessComplianceReminder"
  | "businessAnalytics"
  | "businessAiCenter"
  | "businessAiSummarize"
  | "decideBusinessAiSuggestion"
  | "createBusinessReminder"
  | "setBusinessReminderDone"
  | "businessRecognition"
  | "giveBusinessRecognition"
  | "redeemBusinessReward"
  | "decideBusinessRedemption"
  | "businessDirectory"
  | "businessDirectoryListing"
  | "businessListing"
  | "updateBusinessListing";

export const businessOpsMock: Pick<BusinessesApi, OpsKeys> = {
  // ---- Inventory ----
  async businessInventory(session, businessId, locationId) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    const locs = inScope(w, locationId);
    const o = ops();
    const items = [...o.items.values()].filter((x) => x.businessId === w.b.id && locs.includes(x.locationId)).sort((a, b) => a.name.localeCompare(b.name));
    return {
      items: items.map((x) => toItem(w, x)),
      suppliers: [...o.suppliers.values()].filter((s) => s.businessId === w.b.id).sort((a, b) => a.name.localeCompare(b.name)).map(toSupplier),
      movements: o.moves.filter((m) => items.some((x) => x.id === m.itemId)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200).map(toMove),
      purchases: [...o.purchases.values()]
        .filter((p) => p.businessId === w.b.id && locs.includes(p.locationId) && (w.perms.includes("inventory.manage") || w.perms.includes("purchasing.approve") || p.requestedById === w.m.id))
        .sort((a, b) => b.number.localeCompare(a.number))
        .map((p) => toPurchase(w, p)),
      categories: [...new Set(items.map((x) => x.category))].sort(),
    };
  },
  async createBusinessItem(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    need(w, "inventory.manage");
    writableLocation(w, input.locationId);
    validateItem(w, input);
    if ([...ops().items.values()].some((x) => x.businessId === w.b.id && x.locationId === input.locationId && x.sku.toLowerCase() === input.sku.trim().toLowerCase()))
      throw validation([{ field: "sku", code: "duplicate", message: "This location already has an item with that SKU." }]);
    return once(`inv:${w.b.id}:${key}`, () => {
      const x: StoredItem = { id: nextId("inv"), businessId: w.b.id, locationId: input.locationId, sku: input.sku.trim(), name: input.name.trim(), category: input.category.trim(), unit: input.unit.trim(), onHand: 0, reorderLevel: input.reorderLevel, reorderQty: input.reorderQty, unitCostMinor: input.unitCostMinor, supplierId: input.supplierId || undefined, lastCountedOn: w.today, active: true, version: 1 };
      ops().items.set(x.id, x);
      ops().moves.push({ id: nextId("mv"), businessId: w.b.id, itemId: x.id, kind: "opening", quantity: input.onHand ?? 0, balance: input.onHand ?? 0, at: new Date().toISOString(), byId: w.m.id });
      x.onHand = input.onHand ?? 0;
      return toItem(w, x);
    });
  },
  async updateBusinessItem(session, businessId, itemId, input, version) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    need(w, "inventory.manage");
    const x = itemIn(w, itemId);
    writableLocation(w, x.locationId);
    checkVersion(x.version, version);
    validateItem(w, { ...x, ...input, onHand: undefined });
    Object.assign(x, { name: input.name?.trim() ?? x.name, category: input.category?.trim() ?? x.category, unit: input.unit?.trim() ?? x.unit, sku: input.sku?.trim() ?? x.sku, reorderLevel: input.reorderLevel ?? x.reorderLevel, reorderQty: input.reorderQty ?? x.reorderQty, unitCostMinor: input.unitCostMinor ?? x.unitCostMinor, supplierId: input.supplierId === undefined ? x.supplierId : input.supplierId || undefined, active: input.active ?? x.active, version: x.version + 1 });
    return toItem(w, x);
  },
  async moveBusinessStock(session, businessId, itemId, input, version, key) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    const x = itemIn(w, itemId);
    // Anyone who can see stock records what they used; receiving and corrections need inventory.manage.
    if (input.kind !== "used") need(w, "inventory.manage");
    writableLocation(w, x.locationId);
    checkVersion(x.version, version);
    if (!int(input.quantity) || input.quantity === 0) throw validation([{ field: "quantity", code: "invalid", message: "Enter a whole number other than 0." }]);
    if (input.kind !== "adjusted" && input.quantity < 0) throw validation([{ field: "quantity", code: "invalid", message: "Enter a positive number." }]);
    const delta = input.kind === "used" ? -input.quantity : input.quantity;
    if (x.onHand + delta < 0) throw validation([{ field: "quantity", code: "too_many", message: `Only ${x.onHand} ${x.unit}${x.onHand === 1 ? "" : "s"} in stock. Count the stock if that's wrong.` }]);
    if (input.kind === "adjusted" && !has(input.note)) throw validation([{ field: "note", code: "required", message: "Say why the stock is being corrected." }]);
    return once(`mv:${w.b.id}:${key}`, () => {
      addMove(w, x, input.kind, delta, input.note?.trim() || undefined);
      return toItem(w, x);
    });
  },
  async countBusinessStock(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    need(w, "inventory.manage");
    writableLocation(w, input.locationId);
    const errors = input.counts.flatMap((c, i) => (!int(c.counted) || c.counted < 0 ? [{ field: `counts.${i}`, code: "invalid", message: "Enter a whole number, 0 or more." }] : []));
    if (!input.counts.length) errors.push({ field: "counts", code: "required", message: "Count at least one item." });
    if (errors.length) throw validation(errors);
    return once(`count:${w.b.id}:${key}`, () =>
      input.counts.map((c) => {
        const x = itemIn(w, c.itemId);
        if (x.locationId !== input.locationId) throw validation([{ field: "counts", code: "invalid", message: "Count one location at a time." }]);
        addMove(w, x, "count", c.counted - x.onHand, input.note?.trim() || "Stock count");
        x.lastCountedOn = w.today;
        return toItem(w, x);
      }),
    );
  },
  async createBusinessSupplier(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    need(w, "inventory.manage");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter the supplier's name." });
    if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) errors.push({ field: "email", code: "invalid", message: "Enter an email like orders@example.com." });
    if (!int(input.leadDays) || input.leadDays < 0 || input.leadDays > 90) errors.push({ field: "leadDays", code: "invalid", message: "Enter 0 to 90 days." });
    if ([...ops().suppliers.values()].some((s) => s.businessId === w.b.id && s.name.toLowerCase() === input.name.trim().toLowerCase())) errors.push({ field: "name", code: "duplicate", message: "You already have a supplier with this name." });
    if (errors.length) throw validation(errors);
    return once(`sup:${w.b.id}:${key}`, () => {
      const s: StoredSupplier = { id: nextId("sup"), businessId: w.b.id, name: input.name.trim(), contact: input.contact?.trim() || undefined, email: input.email?.trim() || undefined, phone: input.phone?.trim() || undefined, categories: input.categories.map((c) => c.trim()).filter(Boolean), leadDays: input.leadDays, active: true, version: 1 };
      ops().suppliers.set(s.id, s);
      return toSupplier(s);
    });
  },
  async updateBusinessSupplier(session, businessId, supplierId, input, version) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    need(w, "inventory.manage");
    const s = ops().suppliers.get(supplierId);
    if (!s || s.businessId !== w.b.id) throw notFound();
    checkVersion(s.version, version);
    if (input.active === false && [...ops().purchases.values()].some((p) => p.supplierId === s.id && ["pending", "approved", "ordered"].includes(p.status)))
      throw conflict("supplier_busy", "This supplier has open purchase requests. Receive or cancel them first.");
    Object.assign(s, { name: input.name?.trim() || s.name, contact: input.contact ?? s.contact, email: input.email ?? s.email, phone: input.phone ?? s.phone, categories: input.categories ?? s.categories, leadDays: input.leadDays ?? s.leadDays, active: input.active ?? s.active, version: s.version + 1 });
    return toSupplier(s);
  },
  async createBusinessPurchase(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    need(w, "inventory.manage");
    writableLocation(w, input.locationId);
    const sup = ops().suppliers.get(input.supplierId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!sup || sup.businessId !== w.b.id || !sup.active) errors.push({ field: "supplierId", code: "invalid", message: "Choose an active supplier." });
    if (!input.lines.length) errors.push({ field: "lines", code: "required", message: "Add at least one item." });
    input.lines.forEach((l, i) => {
      const x = ops().items.get(l.itemId);
      if (!x || x.businessId !== w.b.id || x.locationId !== input.locationId) errors.push({ field: `lines.${i}`, code: "invalid", message: "Choose an item at this location." });
      if (!int(l.quantity) || l.quantity < 1) errors.push({ field: `lines.${i}`, code: "invalid", message: "Enter a quantity of at least 1." });
    });
    if (new Set(input.lines.map((l) => l.itemId)).size !== input.lines.length) errors.push({ field: "lines", code: "duplicate", message: "Each item once, please." });
    if (input.neededBy && (!DATE.test(input.neededBy) || input.neededBy < w.today)) errors.push({ field: "neededBy", code: "invalid", message: "Choose today or a later date." });
    if (errors.length) throw validation(errors);
    return once(`pr:${w.b.id}:${key}`, () => {
      const p: StoredPurchase = {
        id: nextId("pr"),
        number: `PR-${nextNumber(w.b.id, "pr", 100)}`,
        businessId: w.b.id,
        supplierId: input.supplierId,
        locationId: input.locationId,
        lines: input.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unitCostMinor: ops().items.get(l.itemId)!.unitCostMinor })),
        status: "pending",
        requestedById: w.m.id,
        requestedOn: w.today,
        neededBy: input.neededBy || undefined,
        note: input.note?.trim() || undefined,
        history: [audit(w, undefined, "pending", "Requested")],
        version: 1,
      };
      ops().purchases.set(p.id, p);
      return toPurchase(w, p);
    });
  },
  async businessPurchaseStep(session, businessId, purchaseId, action, note, version) {
    await delay();
    const w = who(session, businessId);
    inventoryOn(w);
    const p = ops().purchases.get(purchaseId);
    if (!p || p.businessId !== w.b.id || !w.scope.includes(p.locationId)) throw notFound();
    const step = PURCHASE_FLOW[action];
    const allowed = purchaseNext(w, p).find((n) => n.action === action);
    if (!allowed) {
      if (!step.from.includes(p.status)) throw conflict("invalid_transition", `This request is ${p.status}, so it can't be ${action === "receive" ? "received" : `${action}d`} now.`);
      throw forbidden("Your role doesn't include this step.");
    }
    if (allowed.blockedBy) throw forbidden(allowed.blockedBy);
    checkVersion(p.version, version);
    if (action === "reject" && !has(note)) throw validation([{ field: "note", code: "required", message: "Say why, so the requester knows what to change." }]);
    if (action === "receive")
      for (const l of p.lines) {
        const x = ops().items.get(l.itemId);
        if (x) addMove(w, x, "received", l.quantity, undefined, p.number);
      }
    if (action === "approve" || action === "reject") p.decision = { by: w.m.name, on: w.today, note: note?.trim() || undefined };
    p.history.push(audit(w, p.status, step.to, note?.trim() || undefined));
    p.status = step.to;
    p.version++;
    return toPurchase(w, p);
  },

  // ---- Compliance ----
  async businessCompliance(session, businessId) {
    await delay();
    const w = who(session, businessId);
    complianceOn(w);
    const items = complianceItems(w).filter((c) => w.perms.includes("documents.manage") || c.kind === "certification" || ops().docs.get(c.id)?.access === "everyone");
    const docs = [...ops().docs.values()].filter((d) => docVisible(w, d)).map((d) => toDoc(w, d)).sort((a, b) => a.title.localeCompare(b.title));
    const certs = [...ops().certs.values()].filter((c) => certVisible(w, c)).map((c) => toCert(w, c)).sort((a, b) => (a.expiresOn ?? "9999").localeCompare(b.expiresOn ?? "9999"));
    const all = [...docs.map((d) => d.status), ...certs.map((c) => c.status)];
    return {
      expired: items.filter((c) => c.status === "expired"),
      expiring: items.filter((c) => c.status === "expiring"),
      counts: { documents: docs.length, certifications: certs.length, valid: all.filter((s) => s === "valid" || s === "no_expiry").length, expiring: all.filter((s) => s === "expiring").length, expired: all.filter((s) => s === "expired").length },
      documents: docs,
      certifications: certs,
    };
  },
  async createBusinessDocument(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    complianceOn(w);
    need(w, "documents.manage");
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.title)) errors.push({ field: "title", code: "required", message: "Enter a title." });
    if (input.expiresOn && !DATE.test(input.expiresOn)) errors.push({ field: "expiresOn", code: "invalid", message: "Choose a date." });
    if (!int(input.reminderDays) || input.reminderDays < 0 || input.reminderDays > 180) errors.push({ field: "reminderDays", code: "invalid", message: "Enter 0 to 180 days." });
    if (input.locationId && !w.scope.includes(input.locationId)) errors.push({ field: "locationId", code: "invalid", message: "Choose one of your locations." });
    if (!DOC_ACCESS[input.access](w)) errors.push({ field: "access", code: "invalid", message: "Choose an access level that includes you." });
    if (errors.length) throw validation(errors);
    return once(`doc:${w.b.id}:${key}`, () => {
      const v: DocumentVersion = { number: 1, name: input.file.name, url: mockUploadUrl(input.file.uploadId), uploadedOn: w.today, by: w.m.name, note: input.note?.trim() || undefined };
      const d: StoredDoc = { id: nextId("doc"), businessId: w.b.id, title: input.title.trim(), kind: input.kind, access: input.access, locationId: input.locationId || undefined, issuer: input.issuer?.trim() || undefined, reference: input.reference?.trim() || undefined, expiresOn: input.expiresOn || undefined, reminderDays: input.reminderDays, versions: [v], history: [audit(w, undefined, "v1", "Uploaded")], version: 1 };
      ops().docs.set(d.id, d);
      return toDoc(w, d);
    });
  },
  async updateBusinessDocument(session, businessId, documentId, input, version) {
    await delay();
    const w = who(session, businessId);
    complianceOn(w);
    need(w, "documents.manage");
    const d = ops().docs.get(documentId);
    if (!d || !docVisible(w, d)) throw notFound();
    checkVersion(d.version, version);
    if (input.access && !DOC_ACCESS[input.access](w)) throw validation([{ field: "access", code: "invalid", message: "Choose an access level that includes you." }]);
    if (input.expiresOn && !DATE.test(input.expiresOn)) throw validation([{ field: "expiresOn", code: "invalid", message: "Choose a date." }]);
    if (input.file) {
      const n = d.versions.length + 1;
      d.versions.push({ number: n, name: input.file.name, url: mockUploadUrl(input.file.uploadId), uploadedOn: w.today, by: w.m.name, note: input.note?.trim() || undefined });
      d.history.push(audit(w, `v${n - 1}`, `v${n}`, input.note?.trim() || "New version"));
    }
    if (input.access && input.access !== d.access) d.history.push(audit(w, `Access: ${d.access}`, `Access: ${input.access}`));
    if (input.expiresOn !== undefined && input.expiresOn !== (d.expiresOn ?? "")) d.history.push(audit(w, d.expiresOn ? `Expires ${d.expiresOn}` : "No expiry", input.expiresOn ? `Expires ${input.expiresOn}` : "No expiry"));
    Object.assign(d, { access: input.access ?? d.access, expiresOn: input.expiresOn === undefined ? d.expiresOn : input.expiresOn || undefined, reminderDays: input.reminderDays ?? d.reminderDays, version: d.version + 1 });
    return toDoc(w, d);
  },
  async createBusinessCertification(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    complianceOn(w);
    const self = input.memberId === w.m.id;
    if (!self) need(w, "documents.manage");
    const m = businessesDb().members.get(input.memberId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!m || m.businessId !== w.b.id || m.role === "customer" || (!self && !m.locationIds.some((l) => w.scope.includes(l)))) errors.push({ field: "memberId", code: "invalid", message: "Choose someone on your team." });
    if (!has(input.name)) errors.push({ field: "name", code: "required", message: "Enter the certification's name." });
    if (input.expiresOn && !DATE.test(input.expiresOn)) errors.push({ field: "expiresOn", code: "invalid", message: "Choose a date." });
    if (input.issuedOn && input.expiresOn && input.expiresOn <= input.issuedOn) errors.push({ field: "expiresOn", code: "invalid", message: "Expiry must be after the issue date." });
    if (errors.length) throw validation(errors);
    return once(`cert:${w.b.id}:${key}`, () => {
      const c: StoredCert = { id: nextId("cert"), businessId: w.b.id, memberId: input.memberId, name: input.name.trim(), issuer: input.issuer?.trim() || undefined, number: input.number?.trim() || undefined, issuedOn: input.issuedOn || undefined, expiresOn: input.expiresOn || undefined, file: input.file ? { name: input.file.name, url: mockUploadUrl(input.file.uploadId) } : undefined, version: 1 };
      ops().certs.set(c.id, c);
      return toCert(w, c);
    });
  },
  async updateBusinessCertification(session, businessId, certificationId, input, version) {
    await delay();
    const w = who(session, businessId);
    complianceOn(w);
    const c = ops().certs.get(certificationId);
    if (!c || !certVisible(w, c)) throw notFound();
    if (c.memberId !== w.m.id) need(w, "documents.manage");
    checkVersion(c.version, version);
    if (input.expiresOn && !DATE.test(input.expiresOn)) throw validation([{ field: "expiresOn", code: "invalid", message: "Choose a date." }]);
    if (input.issuedOn && input.expiresOn && input.expiresOn <= input.issuedOn) throw validation([{ field: "expiresOn", code: "invalid", message: "Expiry must be after the issue date." }]);
    Object.assign(c, { issuedOn: input.issuedOn || c.issuedOn, expiresOn: input.expiresOn === undefined ? c.expiresOn : input.expiresOn || undefined, number: input.number?.trim() || c.number, file: input.file ? { name: input.file.name, url: mockUploadUrl(input.file.uploadId) } : c.file, lastReminder: undefined, version: c.version + 1 });
    return toCert(w, c);
  },
  async sendBusinessComplianceReminder(session, businessId, kind, itemId) {
    await delay();
    const w = who(session, businessId);
    complianceOn(w);
    need(w, "documents.manage");
    const item = complianceItems(w).find((c) => c.kind === kind && c.id === itemId);
    if (!item) throw notFound();
    if (item.lastReminder === w.today) throw conflict("already_reminded", "A reminder already went out today.");
    const target = kind === "certification" ? ops().certs.get(itemId)!.memberId : ownerId(w);
    addReminder(w, target, item.status === "expired" ? `Renew ${item.title} (expired ${item.expiresOn})` : `Renew ${item.title} before ${item.expiresOn}`, w.today, `${base(w)}/compliance`, false);
    if (kind === "certification") ops().certs.get(itemId)!.lastReminder = w.today;
    else ops().docs.get(itemId)!.lastReminder = w.today;
    return { ...item, lastReminder: w.today };
  },

  // ---- Analytics ----
  async businessAnalytics(session, businessId, range, locationId) {
    await delay();
    const w = who(session, businessId);
    need(w, "reports.view");
    moduleOn(w, "reports");
    const to = range.to && DATE.test(range.to) ? range.to : addDaysToLocalDate(w.today, -1);
    const from = range.from && DATE.test(range.from) ? range.from : addDaysToLocalDate(to, -(REPORT_DAYS - 6));
    if (from > to) throw validation([{ field: "from", code: "invalid", message: "Start on or before the end date." }]);
    if (daysBetween(from, to) > 366) throw validation([{ field: "from", code: "invalid", message: "Choose a range of a year or less." }]);
    return analytics(w, { from, to }, locationId);
  },

  // ---- AI assistant ----
  async businessAiCenter(session, businessId) {
    await delay();
    const w = who(session, businessId);
    aiOn(w);
    await rotaSuggestions(session, w);
    reminderSuggestions(w);
    const db = businessesDb();
    const threads = w.features.includes("messaging") && w.b.modules.includes("messaging") && w.perms.includes("messages.use") ? await businessWorkMock.businessThreads(session, w.b.id).catch(() => []) : [];
    return {
      suggestions: [...ops().suggestions.values()].filter((x) => x.businessId === w.b.id && x.ownerId === w.m.id).sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || b.createdAt.localeCompare(a.createdAt)).map(toSuggestion),
      reminders: [...ops().reminders.values()].filter((r) => r.businessId === w.b.id && (r.memberId === w.m.id || (w.perms.includes("team.manage") && db.members.get(r.memberId)?.locationIds.some((l) => w.scope.includes(l))))).sort((a, b) => Number(a.done) - Number(b.done) || a.dueOn.localeCompare(b.dueOn)).map(toReminder),
      threads: threads.map((t) => ({ id: t.id, title: t.title })),
    };
  },
  async businessAiSummarize(session, businessId, input) {
    await delay();
    const w = who(session, businessId);
    aiOn(w);
    if (input.threadId) {
      need(w, "messages.use");
      const detail = await businessWorkMock.businessThread(session, w.b.id, input.threadId);
      const t = businessesDb().threads.get(input.threadId);
      const msgs = detail.messages.filter((m) => !m.deleted && m.body.trim());
      if (!msgs.length) throw conflict("nothing_to_summarise", "This conversation has no text messages to summarise yet.");
      return summarise(w, `Summary of ${detail.thread.title}`, { label: detail.thread.title, href: `${base(w)}/messages/${input.threadId}` }, msgs.map((m) => ({ who: m.from.name, whoId: m.from.id, text: m.body, locationId: t?.locationId })));
    }
    const notes = (input.notes ?? "").trim();
    if (notes.length < 20) throw validation([{ field: "notes", code: "too_short", message: "Paste the meeting notes: at least a sentence or two." }]);
    const lines = notes.split(/\n+/).map((l) => {
      const m = l.match(/^\s*([A-Z][a-z]+(?: [A-Z][a-z]+)?):\s*(.+)$/);
      return m ? { who: m[1], text: m[2]! } : { text: l.replace(/^[-*•]\s*/, "") };
    });
    return summarise(w, "Meeting summary", { label: "Meeting notes" }, lines.filter((l) => l.text.trim()));
  },
  async decideBusinessAiSuggestion(session, businessId, suggestionId, decision, edits, version) {
    await delay();
    const w = who(session, businessId);
    aiOn(w);
    const x = ops().suggestions.get(suggestionId);
    if (!x || x.businessId !== w.b.id || x.ownerId !== w.m.id) throw notFound();
    checkVersion(x.version, version);
    if (x.status !== "pending") throw conflict("already_decided", "This suggestion was already handled.");
    if (decision === "dismiss") {
      Object.assign(x, { status: "dismissed", decidedBy: w.m.name, version: x.version + 1 });
      return toSuggestion(x);
    }
    // The confirmed action goes through the same API rules as doing it by hand (schedule rules, task permissions).
    if (x.kind === "rota" && x.shift) {
      const s = await businessWorkMock.createBusinessShift(session, w.b.id, { memberId: x.shift.memberId, locationId: x.shift.locationId, date: x.shift.date, startTime: x.shift.startTime, endTime: x.shift.endTime, note: "Added from an AI suggestion" }, `ai-${x.id}`);
      x.result = { label: "Open the rota", href: `${base(w)}/schedule?date=${x.shift.date}` };
      void s;
    } else if (x.kind === "tasks" && x.task) {
      const t = { ...x.task, ...(edits?.task ?? {}) };
      if (!has(t.title)) throw validation([{ field: "title", code: "required", message: "Enter the task's title." }]);
      const task = await businessWorkMock.createBusinessTask(session, w.b.id, { title: t.title.trim().slice(0, 120), locationId: t.locationId, assigneeId: t.assigneeId || undefined, dueOn: t.dueOn || undefined, priority: "normal", description: `From ${x.source?.label ?? "a summary"}: “${x.task.quote}”` }, `ai-${x.id}`);
      x.task = t;
      x.result = { label: "Open the task", href: `${base(w)}/tasks?task=${task.id}` };
    } else if (x.kind === "reminder" && x.reminder) {
      const r = { ...x.reminder, ...(edits?.reminder ?? {}) };
      if (!DATE.test(r.dueOn)) throw validation([{ field: "dueOn", code: "invalid", message: "Choose a date." }]);
      addReminder(w, r.memberId, r.text, r.dueOn, r.href, true);
      x.reminder = r;
      x.result = { label: "See reminders", href: `${base(w)}/assistant?tab=reminders` };
    }
    Object.assign(x, { status: "accepted", decidedBy: w.m.name, version: x.version + 1 });
    return toSuggestion(x);
  },
  async createBusinessReminder(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    if (!staff(w)) throw notFound();
    const m = businessesDb().members.get(input.memberId);
    const errors: { field: string; code: string; message: string }[] = [];
    if (!has(input.text)) errors.push({ field: "text", code: "required", message: "Say what to remember." });
    if (!DATE.test(input.dueOn)) errors.push({ field: "dueOn", code: "invalid", message: "Choose a date." });
    if (!m || m.businessId !== w.b.id || m.role === "customer" || m.status === "ended" || (m.id !== w.m.id && !(w.perms.includes("team.manage") && m.locationIds.some((l) => w.scope.includes(l))))) errors.push({ field: "memberId", code: "invalid", message: "You can set reminders for yourself, or for your team if you manage it." });
    if (errors.length) throw validation(errors);
    return once(`rem:${w.b.id}:${key}`, () => toReminder(addReminder(w, input.memberId, input.text.trim().slice(0, 200), input.dueOn, undefined, false)));
  },
  async setBusinessReminderDone(session, businessId, reminderId, done, version) {
    await delay();
    const w = who(session, businessId);
    const r = ops().reminders.get(reminderId);
    if (!r || r.businessId !== w.b.id || (r.memberId !== w.m.id && !w.perms.includes("team.manage"))) throw notFound();
    checkVersion(r.version, version);
    Object.assign(r, { done, version: r.version + 1 });
    return toReminder(r);
  },

  // ---- Recognition ----
  async businessRecognition(session, businessId) {
    await delay();
    const w = who(session, businessId);
    if (!staff(w)) throw notFound();
    const o = ops();
    const db = businessesDb();
    const people = [...db.members.values()].filter((m) => m.businessId === w.b.id && m.role !== "customer" && (m.status === "active" || m.status === "on_leave"));
    const mine = o.recognitions.filter((r) => r.toIds.includes(w.m.id));
    const rewards = seedRewards.filter((r) => r.businessId === w.b.id);
    const month = new Date().toISOString().slice(0, 7);
    return {
      values: RECOGNITION_VALUES,
      feed: o.recognitions.filter((r) => r.businessId === w.b.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50).map(toRecognition),
      leaderboard: people
        .map((m) => {
          const got = o.recognitions.filter((r) => r.toIds.includes(m.id) && r.at.slice(0, 7) === month);
          return { memberId: m.id, name: m.name, jobTitle: m.jobTitle, received: got.reduce((n, r) => n + r.points, 0), recognitions: got.length };
        })
        .filter((x) => x.recognitions)
        .sort((a, b) => b.received - a.received),
      me: {
        points: pointsOf(w.m.id),
        allowance: RECOGNITION_ALLOWANCE,
        givenThisMonth: givenThisMonth(w),
        history: [
          ...mine.map((r) => ({ at: r.at, points: r.points, label: `${r.value} from ${memberName(r.fromId)}` })),
          ...[...o.redemptions.values()].filter((r) => r.memberId === w.m.id && r.status !== "declined").map((r) => ({ at: r.at, points: -r.points, label: `${seedRewards.find((x) => x.id === r.rewardId)?.name ?? "Reward"}${r.status === "requested" ? " (waiting for approval)" : ""}` })),
        ].sort((a, b) => b.at.localeCompare(a.at)),
      },
      rewards: rewards.map((r) => ({ id: r.id, name: r.name, points: r.points })),
      redemptions: [...o.redemptions.values()]
        .filter((r) => r.businessId === w.b.id && (r.memberId === w.m.id || w.perms.includes("team.manage")))
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((r) => ({ id: r.id, memberId: r.memberId, memberName: memberName(r.memberId), reward: seedRewards.find((x) => x.id === r.rewardId)?.name ?? "Reward", points: r.points, status: r.status, at: r.at, decision: r.decision, version: r.version })),
      people: people.filter((m) => m.id !== w.m.id).map((m) => ({ id: m.id, name: m.name })),
    };
  },
  async giveBusinessRecognition(session, businessId, input, key) {
    await delay();
    const w = who(session, businessId);
    if (!staff(w)) throw notFound();
    const db = businessesDb();
    const errors: { field: string; code: string; message: string }[] = [];
    const ids = [...new Set(input.toIds)];
    if (!ids.length) errors.push({ field: "toIds", code: "required", message: "Choose who you're recognising." });
    if (ids.includes(w.m.id)) errors.push({ field: "toIds", code: "self", message: "You can't recognise yourself." });
    if (ids.some((id) => { const m = db.members.get(id); return !m || m.businessId !== w.b.id || m.role === "customer" || m.status === "ended" || m.status === "invited"; })) errors.push({ field: "toIds", code: "invalid", message: "Choose people on your team." });
    if (!RECOGNITION_VALUES.includes(input.value)) errors.push({ field: "value", code: "invalid", message: "Choose a value." });
    if (!has(input.message) || input.message.trim().length < 10) errors.push({ field: "message", code: "too_short", message: "Say what they did, in a sentence or two." });
    if (!int(input.points) || input.points < 0 || input.points > 50) errors.push({ field: "points", code: "invalid", message: "Give 0 to 50 points each." });
    const left = RECOGNITION_ALLOWANCE - givenThisMonth(w);
    if (!errors.length && input.points * ids.length > left) errors.push({ field: "points", code: "over_allowance", message: `You have ${left} point${left === 1 ? "" : "s"} left to give this month.` });
    if (errors.length) throw validation(errors);
    return once(`rec:${w.b.id}:${key}`, () => {
      const r: StoredRecognition = { id: nextId("rec"), businessId: w.b.id, fromId: w.m.id, toIds: ids, value: input.value, message: input.message.trim().slice(0, 500), points: input.points, at: new Date().toISOString() };
      ops().recognitions.push(r);
      return toRecognition(r);
    });
  },
  async redeemBusinessReward(session, businessId, rewardId, key) {
    await delay();
    const w = who(session, businessId);
    if (!staff(w)) throw notFound();
    const reward = seedRewards.find((r) => r.id === rewardId && r.businessId === w.b.id);
    if (!reward) throw notFound();
    const pts = pointsOf(w.m.id);
    if (pts < reward.points) throw conflict("not_enough_points", `This needs ${reward.points} points. You have ${pts}.`);
    return once(`red:${w.b.id}:${key}`, () => {
      const r: StoredRedemption = { id: nextId("red"), businessId: w.b.id, memberId: w.m.id, rewardId, points: reward.points, status: "requested", at: new Date().toISOString(), version: 1 };
      ops().redemptions.set(r.id, r);
      return { id: r.id, memberId: r.memberId, memberName: w.m.name, reward: reward.name, points: r.points, status: r.status, at: r.at, version: 1 };
    });
  },
  async decideBusinessRedemption(session, businessId, redemptionId, decision, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "team.manage");
    const r = ops().redemptions.get(redemptionId);
    if (!r || r.businessId !== w.b.id) throw notFound();
    if (r.memberId === w.m.id) throw forbidden("You can't approve your own reward.");
    checkVersion(r.version, version);
    if (r.status !== "requested") throw conflict("already_decided", "This request was already answered.");
    Object.assign(r, { status: decision, decision: { by: w.m.name, on: w.today }, version: r.version + 1 });
    return { id: r.id, memberId: r.memberId, memberName: memberName(r.memberId), reward: seedRewards.find((x) => x.id === r.rewardId)?.name ?? "Reward", points: r.points, status: r.status, at: r.at, decision: r.decision, version: r.version };
  },

  // ---- Directory (public) ----
  async businessDirectory(_session, query) {
    await delay();
    const all = listingsAll();
    const q = (query.q ?? "").trim().toLowerCase();
    const results = all.filter(
      (l) =>
        (!q || [l.name, l.industry, l.summary, ...l.services, ...l.areas, l.city].some((x) => x.toLowerCase().includes(q))) &&
        (!query.service || l.services.some((s) => s.toLowerCase() === query.service!.toLowerCase())) &&
        (!query.area || l.areas.includes(query.area)),
    );
    return { results, total: all.length, services: [...new Set(all.flatMap((l) => l.services))].sort(), areas: [...new Set(all.flatMap((l) => l.areas))].sort() };
  },
  async businessDirectoryListing(_session, slug) {
    await delay();
    const l = listingsAll().find((x) => x.slug === slug);
    if (!l) throw notFound();
    return l;
  },
  async businessListing(session, businessId) {
    await delay();
    const w = who(session, businessId);
    need(w, "workspace.manage");
    const l = ops().listings.get(w.b.id) ?? { listed: false, summary: "", areas: [], version: 0 };
    const services = [...(businessesDb().sales.services.values() as Iterable<{ businessId: string; name: string; active: boolean }>)].filter((s) => s.businessId === w.b.id && s.active).map((s) => s.name);
    return { ...l, areas: [...l.areas], services };
  },
  async updateBusinessListing(session, businessId, input, version) {
    await delay();
    const w = who(session, businessId);
    need(w, "workspace.manage");
    const cur = ops().listings.get(w.b.id) ?? { listed: false, summary: "", areas: [], version: 0 };
    checkVersion(cur.version, version);
    const errors: { field: string; code: string; message: string }[] = [];
    if (input.listed && (!has(input.summary) || input.summary.trim().length < 20)) errors.push({ field: "summary", code: "too_short", message: "Write at least a sentence about what you do (20 characters)." });
    if (input.listed && !input.areas.filter((a) => a.trim()).length) errors.push({ field: "areas", code: "required", message: "Add at least one area you serve." });
    if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email)) errors.push({ field: "email", code: "invalid", message: "Enter an email like hello@example.com." });
    if (input.website && !/^https?:\/\/\S+\.\S+$/.test(input.website)) errors.push({ field: "website", code: "invalid", message: "Enter a full address starting with https://" });
    if (errors.length) throw validation(errors);
    const next: StoredListing = { listed: input.listed, summary: input.summary.trim().slice(0, 300), areas: [...new Set(input.areas.map((a) => a.trim()).filter(Boolean))].slice(0, 10), email: input.email?.trim() || undefined, phone: input.phone?.trim() || undefined, website: input.website?.trim() || undefined, version: cur.version + 1 };
    ops().listings.set(w.b.id, next);
    return { ...next, services: [] };
  },
};

