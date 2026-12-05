// Map seed (docs/screens.md MAP-01 and ADM-09 mock scenarios). Files are static under public/mock/maps/.

import { BRAND } from "@/lib/brand-colors";
import type { MapLegendItem, MapVersion } from "@/lib/api/domains/map/types";

export type SeedMapVersion = MapVersion & {
  campId: string;
  sizeBytes: number;
  sha256: string;
  /** One preview per page (PDF) or the image itself. */
  pagePreviewUrls: string[];
  /** When processing finishes; null keeps it processing (seeded scenario). */
  readyAt: string | null;
  /** Shown to residents as "About this map". */
  description?: string;
  /** Mock: after publishing, the PDF page previews keep rendering this long (MAP-01 "preview processing" state). */
  previewRenderMs?: number;
  /** When the published PDF's previews are ready; set on publish when previewRenderMs is set. */
  previewReadyAt?: string;
  updatedBy?: string;
  legend?: MapLegendItem[];
};

const aiko = { id: "u_aiko", name: "Aiko Tanaka" };
const eleanor = { id: "u_eleanor", name: "Eleanor Whitfield" };

export const seedMapVersions = (): SeedMapVersion[] => [
  // Alder Grove: published image map, an older superseded image, a draft PDF and one still processing.
  {
    id: "mapv_alder_2025",
    campId: "camp_alder",
    label: "Original site plan 2025",
    notes: "First map from the developer's handover pack, before the pool and Gate 2 were built.",
    fileType: "image",
    width: 640,
    height: 400,
    url: "/mock/maps/alder-2025.svg",
    previewImageUrl: "/mock/maps/alder-2025.svg",
    pagePreviewUrls: ["/mock/maps/alder-2025.svg"],
    status: "superseded",
    uploadedBy: aiko,
    createdAt: "2025-03-01T09:12:00+04:00",
    publishedAt: "2025-03-02T08:30:00+04:00",
    publishedBy: aiko,
    version: 2,
    sizeBytes: 3_900,
    sha256: "5f1c0a9d3e7b2c4a8e6f0d1b3a5c7e9f2b4d6a8c0e1f3a5b7c9d2e4f6a8b0c1d",
    readyAt: "2025-03-01T09:13:00+04:00",
  },
  {
    id: "mapv_alder_2026",
    campId: "camp_alder",
    label: "February 2026 with new pool",
    notes: "Adds the pool and Gate 2 and renames the central park.",
    fileType: "image",
    width: 640,
    height: 400,
    url: "/mock/maps/alder.svg",
    previewImageUrl: "/mock/maps/alder.svg",
    pagePreviewUrls: ["/mock/maps/alder.svg"],
    status: "published",
    uploadedBy: aiko,
    createdAt: "2026-02-13T16:40:00+04:00",
    publishedAt: "2026-02-14T09:05:00+04:00",
    publishedBy: aiko,
    version: 2,
    sizeBytes: 4_100,
    sha256: "a3b9e1c7d5f2048e6b1a9c3d7e5f20a4b6c8d0e2f4a6b8c0d2e4f6a8b0c2d4e6",
    readyAt: "2026-02-13T16:41:00+04:00",
    description: "Blocks, the community hall, the pool and both gates. Not to scale.",
    updatedBy: "Camp office",
    legend: [
      { label: "Blocks", color: BRAND.white },
      { label: "Community hall", color: BRAND.mapHall },
      { label: "Park", color: BRAND.mapPark },
      { label: "Pool", color: BRAND.mapPool },
      { label: "Gates", color: BRAND.gold },
    ],
  },
  {
    id: "mapv_alder_gate2",
    campId: "camp_alder",
    label: "Gate 2 closure for resurfacing",
    notes: "Temporary route while Gate 2 is resurfaced. Publish once the works date is confirmed.",
    fileType: "pdf",
    pageCount: 1,
    width: 640,
    height: 400,
    url: "/mock/maps/alder-gate-2-draft.pdf",
    previewImageUrl: "/mock/maps/alder-gate-2-preview.svg",
    pagePreviewUrls: ["/mock/maps/alder-gate-2-preview.svg"],
    status: "draft",
    uploadedBy: aiko,
    createdAt: "2026-11-20T11:25:00+04:00",
    version: 1,
    sizeBytes: 1_200,
    sha256: "c7d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1",
    readyAt: "2026-11-20T11:26:00+04:00",
  },
  {
    id: "mapv_alder_winter",
    campId: "camp_alder",
    label: "Winter roadworks plan",
    fileType: "pdf",
    pageCount: 1,
    url: "/mock/maps/alder-gate-2-draft.pdf",
    previewImageUrl: "/mock/maps/alder-gate-2-preview.svg",
    pagePreviewUrls: ["/mock/maps/alder-gate-2-preview.svg"],
    status: "processing",
    uploadedBy: aiko,
    createdAt: "2026-11-27T15:02:00+04:00",
    version: 1,
    sizeBytes: 1_300,
    sha256: "e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1b3c5d7e9f1",
    readyAt: null,
  },
  // Birch Hollow: a published 2-page PDF with backend previews.
  {
    id: "mapv_birch_2026",
    campId: "camp_birch",
    label: "Birch Hollow site plan 2026",
    notes: "Page 1 is the whole site, page 2 the parking and bin store detail.",
    fileType: "pdf",
    pageCount: 2,
    width: 640,
    height: 400,
    url: "/mock/maps/birch-site-plan.pdf",
    previewImageUrl: "/mock/maps/birch.svg",
    pagePreviewUrls: ["/mock/maps/birch.svg", "/mock/maps/birch-page-2.svg"],
    status: "published",
    uploadedBy: eleanor,
    createdAt: "2026-01-08T14:10:00Z",
    publishedAt: "2026-01-09T10:00:00Z",
    publishedBy: eleanor,
    version: 2,
    sizeBytes: 1_500,
    sha256: "b2c4d6e8f0a2b4c6d8e0f2a4b6c8d0e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b2c4",
    readyAt: "2026-01-08T14:11:00Z",
  },
  // Cedar Reach: nothing published yet (MAP-01 empty state). Its draft PDF renders previews for 2 minutes after
  // publishing, so residents see "The map preview is still being prepared" before the map itself.
  {
    id: "mapv_cedar_2026",
    campId: "camp_cedar",
    label: "Cedar Reach site plan",
    notes: "Developer's plan with the new access road. Check it before publishing.",
    fileType: "pdf",
    pageCount: 1,
    width: 640,
    height: 400,
    url: "/mock/maps/cedar-site-plan.pdf",
    previewImageUrl: "/mock/maps/cedar.svg",
    pagePreviewUrls: ["/mock/maps/cedar.svg"],
    status: "draft",
    uploadedBy: { id: "u_hamad", name: "Hamad Al Balushi" },
    createdAt: "2026-11-30T10:15:00+04:00",
    version: 1,
    sizeBytes: 1_100,
    sha256: "d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2a4b6c8d0e2f4a6b8c0d2e4f6a8b0c2d4e6",
    readyAt: "2026-11-30T10:16:00+04:00",
    previewRenderMs: 120_000,
  },
];
