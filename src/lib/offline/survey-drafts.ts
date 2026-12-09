"use client";

// Survey drafts on this device only (FBK-03 rule 11): IndexedDB, keyed by user, camp and survey. Answers are never
// sent before submit. Cleared on submit, on discard and on sign-out (clear-local-data).

export type SurveyDraft = { key: string; answers: Record<string, string | string[]>; item?: string; startedAt: string; updatedAt: string };

const DB = "collabmint-surveys";
const STORE = "drafts";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export const draftKey = (userId: string, campId: string, surveyId: string) => `${userId}:${campId}:${surveyId}`;
export const getDraft = (key: string) => run<SurveyDraft | undefined>("readonly", (s) => s.get(key)).catch(() => undefined);
export const saveDraft = (d: SurveyDraft) => run("readwrite", (s) => s.put(d)).then(() => undefined).catch(() => undefined);
export const deleteDraft = (key: string) => run("readwrite", (s) => s.delete(key)).then(() => undefined).catch(() => undefined);
export const draftKeys = () => run<IDBValidKey[]>("readonly", (s) => s.getAllKeys()).then((k) => k.map(String)).catch(() => [] as string[]);
export const clearSurveyDrafts = () => run("readwrite", (s) => s.clear()).then(() => undefined).catch(() => undefined);
