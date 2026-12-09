// Document vault demo data (docs/screens.md § DOC-01…03 mock scenarios). Ages are days before today. Principals:
// role "resident" is "All residents"; committee and person grants name real demo records.
//
// Scenarios: six top-level folders, a resident sees three plus a shared private document; a folder with three
// subfolders and 30 documents (pagination); a PDF with four versions; an image (preview) and a DOCX (no preview);
// a document with custom access; a private document in the admin-only folder shared with Noor; an archived folder
// with an archived document; a document still processing; a concurrent version upload (412 on the next upload).

export type SeedGrant = { type: "everyone" | "role" | "committee" | "person"; id?: string; level: "view" | "edit" | "manage" };

export type FolderSeed = {
  id: string;
  campId: string;
  parentId: string | null;
  name: string;
  description?: string;
  /** No grants = inherit from the parent (the library default at the top: residents view, admins manage). */
  grants?: SeedGrant[];
  archived?: boolean;
  ageDays: number;
};

export type VersionSeed = { by: string; ageDays: number; note: string; size: number; file?: string; contentType?: string; restoredFrom?: number };

export type DocumentSeed = {
  id: string;
  campId: string;
  folderId: string;
  name: string;
  description?: string;
  contentType: string;
  file: string;
  versions: VersionSeed[];
  grants?: SeedGrant[];
  status?: "processing" | "archived";
  /** The next version upload finds a newer version already there (412) once. */
  raceNextVersion?: boolean;
};

export const libraryDefault: SeedGrant[] = [
  { type: "role", id: "resident", level: "view" },
  { type: "role", id: "camp_admin", level: "manage" },
];

export const folderSeeds: FolderSeed[] = [
  { id: "fld_handbook", campId: "camp_alder", parentId: null, name: "Community handbook", description: "Rules, guides and forms for every household.", ageDays: 2 },
  { id: "fld_notices", campId: "camp_alder", parentId: "fld_handbook", name: "Notices archive", description: "Past camp-wide notices.", ageDays: 3 },
  { id: "fld_forms", campId: "camp_alder", parentId: "fld_handbook", name: "Forms", ageDays: 20 },
  { id: "fld_maps", campId: "camp_alder", parentId: "fld_handbook", name: "Maps and plans", ageDays: 45 },
  {
    id: "fld_events",
    campId: "camp_alder",
    parentId: null,
    name: "Events",
    description: "Plans and photos from camp events.",
    grants: [
      { type: "role", id: "resident", level: "view" },
      { type: "committee", id: "cmt_social", level: "edit" },
      { type: "role", id: "camp_admin", level: "manage" },
    ],
    ageDays: 1,
  },
  { id: "fld_social", campId: "camp_alder", parentId: null, name: "Social committee", description: "Working files for the Social committee.", grants: [{ type: "committee", id: "cmt_social", level: "manage" }, { type: "role", id: "camp_admin", level: "manage" }], ageDays: 4 },
  { id: "fld_children", campId: "camp_alder", parentId: null, name: "Children's committee", grants: [{ type: "committee", id: "cmt_children", level: "manage" }, { type: "role", id: "camp_admin", level: "manage" }], ageDays: 9 },
  { id: "fld_admin", campId: "camp_alder", parentId: null, name: "Camp office", description: "Admin only.", grants: [{ type: "role", id: "camp_admin", level: "manage" }], ageDays: 6 },
  { id: "fld_old", campId: "camp_alder", parentId: null, name: "2024 files", description: "Kept for reference.", archived: true, ageDays: 200 },
  { id: "fld_b_docs", campId: "camp_birch", parentId: null, name: "Birch Hollow handbook", ageDays: 10 },
];

const pdf = "application/pdf";
const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const archiveDocs: DocumentSeed[] = Array.from({ length: 27 }, (_, i) => ({
  id: `doc_notice_${i + 1}`,
  campId: "camp_alder",
  folderId: "fld_notices",
  name: `Notice ${String(i + 1).padStart(2, "0")}: ${["Water shut-off", "Gate hours", "Pest control", "Road works", "Power maintenance", "Holiday hours"][i % 6]}.pdf`,
  contentType: pdf,
  file: "/mock/documents/minutes.pdf",
  versions: [{ by: "u_aiko", ageDays: 10 + i * 3, note: "First upload", size: 120_000 + i * 900 }],
}));

export const documentSeeds: DocumentSeed[] = [
  {
    id: "doc_handbook",
    campId: "camp_alder",
    folderId: "fld_handbook",
    name: "Community handbook.pdf",
    description: "Everything new residents need: gates, waste, quiet hours and who to call.",
    contentType: pdf,
    file: "/mock/documents/community-handbook.pdf",
    versions: [
      { by: "u_aiko", ageDays: 120, note: "First edition", size: 1_840_000 },
      { by: "u_aiko", ageDays: 60, note: "Added the waste collection schedule", size: 1_910_000 },
      { by: "u_daniel", ageDays: 21, note: "Updated quiet hours", size: 1_920_000 },
      { by: "u_aiko", ageDays: 2, note: "New gate hours from next month", size: 1_950_000 },
    ],
    raceNextVersion: true,
  },
  { id: "doc_pool", campId: "camp_alder", folderId: "fld_handbook", name: "Pool rules poster.svg", contentType: "image/svg+xml", file: "/mock/documents/pool-rules.svg", versions: [{ by: "u_tariq", ageDays: 15, note: "First upload", size: 640 }] },
  { id: "doc_checklist", campId: "camp_alder", folderId: "fld_forms", name: "Move-in checklist.docx", contentType: docx, file: "/mock/documents/minutes.pdf", versions: [{ by: "u_aiko", ageDays: 30, note: "First upload", size: 48_000 }] },
  { id: "doc_sitemap", campId: "camp_alder", folderId: "fld_maps", name: "Site map.svg", contentType: "image/svg+xml", file: "/mock/documents/site-map.svg", versions: [{ by: "u_aiko", ageDays: 45, note: "First upload", size: 720 }] },
  { id: "doc_fees_old", campId: "camp_alder", folderId: "fld_handbook", name: "2024 fee schedule.pdf", contentType: pdf, file: "/mock/documents/minutes.pdf", versions: [{ by: "u_aiko", ageDays: 300, note: "First upload", size: 90_000 }], status: "archived" },
  ...archiveDocs,
  {
    id: "doc_fair_plan",
    campId: "camp_alder",
    folderId: "fld_events",
    name: "Spring fair plan.pdf",
    contentType: pdf,
    file: "/mock/documents/minutes.pdf",
    versions: [{ by: "u_daniel", ageDays: 1, note: "Draft for the committee", size: 210_000 }],
    // Custom access that differs from its folder: committee only.
    grants: [{ type: "committee", id: "cmt_social", level: "edit" }, { type: "role", id: "camp_admin", level: "manage" }],
  },
  { id: "doc_garden", campId: "camp_alder", folderId: "fld_events", name: "Garden day photos.pdf", contentType: pdf, file: "/mock/documents/minutes.pdf", versions: [{ by: "u_daniel", ageDays: 0, note: "First upload", size: 3_400_000 }], status: "processing" },
  { id: "doc_social_budget", campId: "camp_alder", folderId: "fld_social", name: "Social budget.pdf", contentType: pdf, file: "/mock/documents/minutes.pdf", versions: [{ by: "u_daniel", ageDays: 4, note: "First upload", size: 80_000 }] },
  { id: "doc_children_rota", campId: "camp_alder", folderId: "fld_children", name: "Playgroup rota.pdf", contentType: pdf, file: "/mock/documents/minutes.pdf", versions: [{ by: "u_marta", ageDays: 9, note: "First upload", size: 60_000 }] },
  {
    id: "doc_security",
    campId: "camp_alder",
    folderId: "fld_admin",
    name: "Site security plan.pdf",
    description: "Private. Shared with the bus duty and safety leads only.",
    contentType: pdf,
    file: "/mock/documents/security-plan.pdf",
    versions: [{ by: "u_aiko", ageDays: 6, note: "First upload", size: 320_000 }],
    // The shared private document: an admin-only folder, shared directly with Noor.
    grants: [{ type: "role", id: "camp_admin", level: "manage" }, { type: "person", id: "u_noor", level: "view" }],
  },
  { id: "doc_old_minutes", campId: "camp_alder", folderId: "fld_old", name: "2024 AGM minutes.pdf", contentType: pdf, file: "/mock/documents/minutes.pdf", versions: [{ by: "u_aiko", ageDays: 210, note: "First upload", size: 70_000 }], status: "archived" },
  { id: "doc_b_handbook", campId: "camp_birch", folderId: "fld_b_docs", name: "Welcome pack.pdf", contentType: pdf, file: "/mock/documents/community-handbook.pdf", versions: [{ by: "u_eleanor", ageDays: 10, note: "First upload", size: 500_000 }] },
];
