// ADM-17 AI knowledge sources and retention settings (mock). Camp admins only. Unpublishing a source removes it from
// Camp Guide Assistant answers at once; re-indexing moves it through queued → processing → ready on a timer.

import "server-only";
import { guideSeed } from "@/demo-data/guide";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, delay } from "../../mock/core";
import { store } from "../../mock/store";
import { featuresForPlan } from "@/lib/entitlements/plans";
import type { Session } from "../../contract";
import type { AiApi } from "./contract";
import { aiDb, nextAiId } from "./mock-shared";
import type { AiRetention, AiSource } from "./types";

type SourcesApi = Pick<
  AiApi,
  | "aiSources"
  | "aiSourceCandidates"
  | "aiAddSource"
  | "aiUpdateSource"
  | "aiReindexSource"
  | "aiDeleteSource"
  | "aiRetention"
  | "aiSaveRetention"
>;
type Stored = AiSource & { campId?: string; queuedAt?: number };

function admin(s: Session, campId: string) {
  const { camp, access } = accessIn(s, campId);
  if (!(featuresForPlan(camp.plan) as string[]).includes("ai"))
    throw problem(423, "plan_locked", "Premium feature", "AI knowledge sources are part of the Premium plan.", {
      current: { feature: "ai" },
    });
  if (!access.permissions.some((p) => p.key === "admin.access")) throw forbidden("Only camp admins can manage AI knowledge sources.");
  return camp;
}

/** Ingestion advances on read: queued for 2 s, processing for 6 s, then ready. */
function tick(x: Stored): Stored {
  if (x.queuedAt !== undefined) {
    const age = Date.now() - x.queuedAt;
    x.ingestion =
      age > 8_000
        ? { status: "ready", chunkCount: x.ingestion.chunkCount ?? 9, lastIndexedAt: new Date().toISOString() }
        : { status: age > 2_000 ? "processing" : "queued" };
    if (x.ingestion.status === "ready") x.queuedAt = undefined;
  }
  return x;
}

const own = (campId: string, id: string): Stored => {
  const x = aiDb().sources.get(id) as Stored | undefined;
  if (!x || x.campId !== campId) throw notFound();
  return tick(x);
};

const strip = (x: Stored): AiSource => {
  const rest = { ...x };
  delete rest.campId;
  delete rest.queuedAt;
  return rest;
};

const defaults: Omit<AiRetention, "version"> = { conversationDays: 90, meetingAudioDays: 7, transcriptDays: 90, allowTranscription: true };

export const aiSourcesMock: SourcesApi = {
  async aiSources(s, campId, q = {}) {
    await delay();
    admin(s, campId);
    const items = [...aiDb().sources.values()]
      .filter(
        (x: Stored) => x.campId === campId && (!q.kind || x.kind === q.kind) && (!q.q || x.title.toLowerCase().includes(q.q.toLowerCase())),
      )
      .map((x) => strip(tick(x)))
      .sort((a, b) => a.title.localeCompare(b.title));
    return { items, total: items.length };
  },
  async aiSourceCandidates(s, campId) {
    await delay();
    admin(s, campId);
    const added = new Set([...aiDb().sources.values()].map((x) => x.origin?.id).filter(Boolean));
    return {
      items: guideSeed
        .filter((a) => a.campId === campId && a.published && !added.has(a.id))
        .map((a) => ({
          type: "guide_article" as const,
          id: a.id,
          title: a.title,
          revisionDate: a.revisedOn ?? a.updatedAt.slice(0, 10),
          audience: a.audience ? { type: "roles" as const, roleKeys: a.audience } : { type: "camp" as const },
        })),
    };
  },
  async aiAddSource(s, campId, input) {
    await delay();
    admin(s, campId);
    const db = aiDb();
    let src: Stored;
    if ("origin" in input) {
      const a = guideSeed.find((x) => x.id === input.origin.id && x.campId === campId);
      if (!a) throw notFound();
      if (!a.published)
        throw validation([{ field: "origin", code: "not_published", message: "Publish this page in the Camp Guide before adding it." }]);
      if ([...db.sources.values()].some((x) => x.origin?.id === a.id)) throw conflict("duplicate", "This page is already a source.");
      src = {
        id: `src_${a.id}`,
        campId,
        title: a.title,
        kind: a.category === "policies" ? "policy" : "guide_article",
        origin: { type: "guide_article", id: a.id, href: `/guide/${a.slug}` },
        revisionDate: a.revisedOn ?? a.updatedAt.slice(0, 10),
        audience: a.audience ? { type: "roles", roleKeys: a.audience } : { type: "camp" },
        published: true,
        ingestion: { status: "queued" },
        version: 1,
        queuedAt: Date.now(),
      };
    } else {
      const upload = store().uploads.get(input.uploadId);
      if (!upload || upload.campId !== campId || upload.status !== "ready")
        throw conflict("conflict", "The file didn't finish uploading. Try again.");
      if (upload.contentType !== "application/pdf")
        throw validation([{ field: "uploadId", code: "type_not_allowed", message: "Upload a PDF." }]);
      src = {
        id: nextAiId("src_up"),
        campId,
        title: input.title,
        kind: "upload",
        revisionDate: input.revisionDate,
        audience: input.audience,
        published: true,
        ingestion: { status: "queued" },
        version: 1,
        queuedAt: Date.now(),
      };
    }
    db.sources.set(src.id, src);
    return strip(src);
  },
  async aiUpdateSource(s, campId, id, input, version) {
    await delay();
    admin(s, campId);
    const x = own(campId, id);
    if (x.version !== version)
      throw problem(412, "version_mismatch", "Changed by someone else", "Someone changed this source. We've loaded the latest version.", {
        current: strip(x),
      });
    if (x.kind !== "upload" && (input.title !== undefined || input.revisionDate !== undefined || input.audience !== undefined))
      throw conflict("conflict", "Title, revision date and audience come from the Camp Guide page. Change them there.");
    Object.assign(x, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
    x.version += 1;
    return strip(x);
  },
  async aiReindexSource(s, campId, id) {
    await delay();
    admin(s, campId);
    const x = own(campId, id);
    if (x.ingestion.status === "queued" || x.ingestion.status === "processing")
      throw conflict("conflict", "This source is already being indexed.");
    if (x.id === "src_up_elm_clubhouse") {
      x.ingestion = { status: "failed", error: "The PDF is still password-protected. Upload a copy without a password." };
      return strip(x);
    }
    x.queuedAt = Date.now();
    tick(x);
    return strip(x);
  },
  async aiDeleteSource(s, campId, id) {
    await delay();
    admin(s, campId);
    own(campId, id);
    aiDb().sources.delete(id);
  },
  async aiRetention(s, campId) {
    await delay();
    admin(s, campId);
    return aiDb().retention.get(campId) ?? { ...defaults, version: 1 };
  },
  async aiSaveRetention(s, campId, input, version) {
    await delay();
    admin(s, campId);
    const current = aiDb().retention.get(campId) ?? { ...defaults, version: 1 };
    if (current.version !== version)
      throw problem(
        412,
        "version_mismatch",
        "Changed by someone else",
        "Someone changed these settings. We've loaded the latest version.",
        { current },
      );
    const next = { ...input, version: current.version + 1 };
    aiDb().retention.set(campId, next);
    return next;
  },
};
