// Offline outbox: queued writes in IndexedDB (native API, no library), each with an idempotency key.
// Only the kinds the brief allows can be queued; approvals, claims, bookings, payments, publishing and live bus
// alerts are never queued (they are disabled offline with OnlineOnly). Manifest statuses queue only for volunteers
// checked in on that run, carry the roster version they were marked against, and fail (never re-apply) on a
// roster change so the volunteer reviews the new roster first.

export type QueueableKind = "message" | "post" | "task_tick" | "checklist_tick" | "not_riding" | "staff_check_in" | "manifest_status" | "purchase_tick";

export const QUEUEABLE: readonly QueueableKind[] = ["message", "post", "task_tick", "checklist_tick", "not_riding", "staff_check_in", "manifest_status", "purchase_tick"];

export type OutboxItem = {
  id: string;
  kind: QueueableKind;
  campId: string;
  idempotencyKey: string;
  payload: unknown;
  createdAt: string;
  state: "queued" | "syncing" | "failed";
  error?: string;
};

const DB = "collabmint";
const STORE = "outbox";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function onOutboxChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function enqueue(kind: QueueableKind, campId: string, payload: unknown): Promise<OutboxItem> {
  if (!QUEUEABLE.includes(kind)) throw new Error(`${kind} can't be queued offline`);
  const item: OutboxItem = {
    id: crypto.randomUUID(),
    kind,
    campId,
    idempotencyKey: crypto.randomUUID(),
    payload,
    createdAt: new Date().toISOString(),
    state: "queued",
  };
  await tx("readwrite", (s) => s.put(item));
  notify();
  return item;
}

export const listOutbox = () => tx<OutboxItem[]>("readonly", (s) => s.getAll() as IDBRequest<OutboxItem[]>);

export async function updateItem(item: OutboxItem): Promise<void> {
  await tx("readwrite", (s) => s.put(item));
  notify();
}

export async function removeItem(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
  notify();
}

export async function clearOutbox(): Promise<void> {
  await tx("readwrite", (s) => s.clear());
  notify();
}

/**
 * Replays queued items FIFO. `send` performs the write with the item's idempotency key, so a replay after a
 * dropped response never applies twice. Conflicts and validation errors mark the item failed with the reason.
 * A sender that returns the error "Skipped" leaves an item that belongs to another screen queued and moves on, so one
 * module's replay never blocks another module's items.
 */
export async function replay(
  send: (item: OutboxItem) => Promise<{ ok: true } | { ok: false; error: string; retryable: boolean }>,
): Promise<void> {
  const items = (await listOutbox()).filter((i) => i.state !== "failed").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const item of items) {
    await updateItem({ ...item, state: "syncing" });
    const result = await send(item).catch(() => ({ ok: false as const, error: "Network error", retryable: true }));
    if (!result.ok && result.error === "Skipped") {
      await updateItem({ ...item, state: "queued" });
      continue;
    }
    if (result.ok) await removeItem(item.id);
    else await updateItem({ ...item, state: result.retryable ? "queued" : "failed", error: result.error });
    if (!result.ok && result.retryable) break;
  }
}
