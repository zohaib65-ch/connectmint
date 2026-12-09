import "server-only";
import { mockUploadUrl } from "../../mock/uploads";
import { can } from "@/lib/permissions/access";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { MapApi } from "./contract";
import { seedMapVersions, type SeedMapVersion } from "@/demo-data/map";
import { mapEtag, type CampMap, type MapVersion } from "./types";

/** How long a new upload stays "processing" in the mock (ADM-09 polls every 3 seconds). */
const PROCESSING_MS = 6_000;

const mapDb = defineDomainStore("map", () => ({ versions: structuredClone(seedMapVersions) }));

const ADMIN_ONLY = "Only camp admins can manage the camp map.";

function settle(v: SeedMapVersion): SeedMapVersion {
  if (v.status === "processing" && v.readyAt && Date.parse(v.readyAt) <= Date.now()) {
    v.status = "draft";
    v.version += 1;
  }
  return v;
}

function toVersion(v: SeedMapVersion): MapVersion {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { campId, sizeBytes, sha256, pagePreviewUrls, readyAt, description, previewRenderMs, previewReadyAt, ...rest } = settle(v);
  return structuredClone(rest);
}

/** Local date of an instant in the camp's time zone (YYYY-MM-DD). */
function localDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

function campVersions(campId: string): SeedMapVersion[] {
  return mapDb()
    .versions.filter((v) => v.campId === campId)
    .map(settle)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * The camp's current published map, or null. Exported so other mocks (home summary, guide map entry) can read
 * the map domain as the source of truth.
 */
export function publishedMapOf(campId: string): CampMap | null {
  const v = campVersions(campId).find((x) => x.status === "published");
  const camp = store().camps.find((c) => c.id === campId);
  if (!v || !v.publishedAt || !camp) return null;
  const pdf = v.fileType === "pdf";
  const previewPending = pdf && !!v.previewReadyAt && Date.parse(v.previewReadyAt) > Date.now();
  return {
    versionId: v.id,
    type: v.fileType,
    versionDate: localDate(v.publishedAt, camp.timeZone),
    publishedAt: v.publishedAt,
    pageCount: v.pageCount ?? 1,
    width: v.width,
    height: v.height,
    sizeBytes: v.sizeBytes,
    sha256: v.sha256,
    imageUrl: pdf ? undefined : v.url,
    previewImageUrl: pdf && !previewPending ? v.previewImageUrl : undefined,
    pagePreviewUrls: pdf && !previewPending ? [...v.pagePreviewUrls] : undefined,
    previewStatus: previewPending ? "processing" : "ready",
    fileUrl: v.url,
    description: v.description,
    updatedBy: v.updatedBy,
    legend: v.legend ? [...v.legend] : undefined,
  };
}

function adminIn(session: Parameters<MapApi["campMap"]>[0], campId: string) {
  const ctx = accessIn(session, campId);
  if (!can(ctx.access, "admin.access")) throw forbidden(ADMIN_ONLY);
  return ctx;
}

function find(campId: string, versionId: string): SeedMapVersion {
  // Another camp's version is a 404, the same as a missing one (tenant isolation, test 38).
  const v = mapDb().versions.find((x) => x.id === versionId && x.campId === campId);
  if (!v) throw notFound();
  return settle(v);
}

const MAP_TYPES: Record<string, "pdf" | "image"> = {
  "application/pdf": "pdf",
  "image/png": "image",
  "image/jpeg": "image",
  "image/webp": "image",
};

export const mapMock: MapApi = {
  async campMap(session, campId) {
    await delay();
    accessIn(session, campId);
    return { map: publishedMapOf(campId) };
  },

  async mapVersions(session, campId) {
    await delay();
    adminIn(session, campId);
    return { items: campVersions(campId).map(toVersion) };
  },

  async mapVersion(session, campId, versionId) {
    await delay();
    adminIn(session, campId);
    return toVersion(find(campId, versionId));
  },

  async createMapVersion(session, campId, input) {
    await delay();
    const { person } = adminIn(session, campId);
    const label = input.label.trim();
    const notes = input.notes?.trim() || undefined;
    const errors: { field: string; code: string; message: string }[] = [];
    if (label.length < 3 || label.length > 60)
      errors.push({ field: "label", code: "invalid", message: 'Name this version, such as "Spring 2027 with new pool".' });
    if (notes && notes.length > 500) errors.push({ field: "notes", code: "too_long", message: "Keep notes under 500 characters." });
    const upload = store().uploads.get(input.uploadId);
    if (!upload || upload.campId !== campId || upload.status !== "ready")
      errors.push({ field: "file", code: "upload_missing", message: "Choose a PDF or image of the map." });
    else if (!MAP_TYPES[upload.contentType])
      errors.push({ field: "file", code: "type_not_allowed", message: "Choose a PDF or image of the map." });
    else if (upload.size > 20 * 1024 * 1024) errors.push({ field: "file", code: "too_large", message: "Map files can be up to 20 MB." });
    if (errors.length || !upload) throw validation(errors);

    const db = mapDb();
    if (db.versions.some((v) => v.campId === campId && v.sha256 === `upload:${input.uploadId}`))
      throw conflict("duplicate", "This file is already uploaded as another version.");
    const fileType = MAP_TYPES[upload.contentType] ?? "image";
    // Uploaded images come back as their data URL (D-053). PDFs have no rendered preview in demo mode, so a labelled
    // placeholder stands in for the backend's page image.
    const kept = mockUploadUrl(input.uploadId);
    const image = fileType === "image" && kept.startsWith("data:image/") ? kept : null;
    const preview = image ?? "/mock/maps/uploaded-preview.svg";
    const now = new Date();
    const created: SeedMapVersion = {
      id: `mapv_${crypto.randomUUID().slice(0, 10)}`,
      campId,
      label,
      notes,
      fileType,
      pageCount: fileType === "pdf" ? 1 : undefined,
      width: 640,
      height: 400,
      url: fileType === "pdf" ? (kept.startsWith("data:application/pdf") ? kept : "/mock/maps/uploaded-map.pdf") : preview,
      previewImageUrl: preview,
      pagePreviewUrls: [preview],
      status: "processing",
      uploadedBy: { id: person.id, name: person.name },
      createdAt: now.toISOString(),
      version: 1,
      sizeBytes: upload.size,
      sha256: `upload:${input.uploadId}`,
      readyAt: new Date(now.getTime() + PROCESSING_MS).toISOString(),
    };
    db.versions.push(created);
    return toVersion(created);
  },

  async publishMapVersion(session, campId, versionId, input, ifMatch) {
    await delay();
    const { person } = adminIn(session, campId);
    const v = find(campId, versionId);
    if (input.confirmNoSensitiveDetails !== true)
      throw validation([
        {
          field: "confirmNoSensitiveDetails",
          code: "confirmation_required",
          message: "Confirm the map shows no sensitive details before publishing.",
        },
      ]);
    if (v.status === "processing") throw conflict("version_processing", "This version is still being processed. Try again in a minute.");
    if (v.status === "published") throw conflict("already_published", "This version is already the published map.");
    if (ifMatch !== mapEtag(v.version))
      throw problem(412, "precondition_failed", "Map changed", "This version changed since you opened it. Review it and publish again.");
    const now = new Date().toISOString();
    for (const other of mapDb().versions) {
      if (other.campId === campId && other.status === "published") {
        other.status = "superseded";
        other.version += 1;
      }
    }
    v.status = "published";
    v.publishedAt = now;
    v.publishedBy = { id: person.id, name: person.name };
    if (v.previewRenderMs) v.previewReadyAt = new Date(Date.now() + v.previewRenderMs).toISOString();
    v.version += 1;
    return toVersion(v);
  },

  async deleteMapVersion(session, campId, versionId) {
    await delay();
    adminIn(session, campId);
    const v = find(campId, versionId);
    if (v.status === "published" || v.status === "superseded")
      throw conflict("published_version", "Published and earlier published versions are kept. Only drafts can be deleted.");
    if (v.status === "processing") throw conflict("version_processing", "This version is still being processed. Try again in a minute.");
    const db = mapDb();
    db.versions = db.versions.filter((x) => x !== v);
  },
};
