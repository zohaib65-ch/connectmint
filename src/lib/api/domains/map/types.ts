// Map domain shapes (docs/api-contract.md § Camp Guide and map, § Admin: camp map).

/** The current published map, as residents get it from GET /camps/{campId}/map (MAP-01, GDE-01, GDE-02). */
export type CampMap = {
  versionId: string;
  type: "pdf" | "image";
  /** Local date, never shifted by time zone. */
  versionDate: string;
  publishedAt: string;
  pageCount: number;
  width?: number;
  height?: number;
  sizeBytes: number;
  sha256: string;
  /** Image maps. */
  imageUrl?: string;
  /** PDF maps: backend-rendered image of page 1. Other pages: `…/image?page=n`. */
  previewImageUrl?: string;
  /** Mock only: one static preview URL per page (the real API serves `…/image?page=n`). */
  pagePreviewUrls?: string[];
  previewStatus: "ready" | "processing" | "failed";
  fileUrl: string;
  description?: string;
  /** Who the residents see as the source, e.g. "Camp office". */
  updatedBy?: string;
  /** Colour key the admin added for this map. Hidden when absent. */
  legend?: MapLegendItem[];
};

export type MapLegendItem = { label: string; color: string };

export type MapVersionStatus = "processing" | "draft" | "published" | "superseded";

/** A stored map version as camp admins see it (ADM-09). */
export type MapVersion = {
  id: string;
  label: string;
  notes?: string;
  fileType: "pdf" | "image";
  pageCount?: number;
  width?: number;
  height?: number;
  /** The original file (camp-scoped, session-authenticated). */
  url: string;
  /** Backend-rendered image of page 1 for PDFs; same as `url` for images. */
  previewImageUrl: string;
  status: MapVersionStatus;
  uploadedBy: { id: string; name: string };
  createdAt: string;
  publishedAt?: string;
  publishedBy?: { id: string; name: string };
  /** Concurrency token, sent back as If-Match `"v{version}"`. */
  version: number;
};

export type CreateMapVersionInput = { uploadId: string; label: string; notes?: string };

export const mapEtag = (version: number) => `"v${version}"`;
