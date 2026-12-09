import type { AccessLevel, ItemStatus } from "@/lib/api/domains/documents/types";
import type { StatusKey } from "@/components/shared/display/status";

export const levelLabel: Record<AccessLevel, string> = { view: "Can view", edit: "Can edit", manage: "Can manage" };
export const levelYou: Record<AccessLevel, string> = { view: "You can view", edit: "You can edit", manage: "You can manage" };
export const levelOptions = (max: AccessLevel = "manage") =>
  (["view", "edit", "manage"] as const).filter((l) => l === "view" || max !== "view").filter((l) => max === "manage" || l !== "manage").map((value) => ({ value, label: levelLabel[value] }));

export const itemStatusBadge: Record<ItemStatus, { status: StatusKey; label: string } | null> = {
  active: null,
  processing: { status: "processing", label: "Processing" },
  archived: { status: "archived", label: "Archived" },
};

export const typeOptions = [
  { value: "pdf", label: "PDF" },
  { value: "office", label: "Office documents" },
  { value: "image", label: "Images" },
  { value: "text", label: "Text and CSV" },
];

export const sortOptions = [
  { value: "name", label: "Name" },
  { value: "updated", label: "Last updated" },
  { value: "size", label: "Size" },
];

/** "PDF", "DOCX", "SVG" for type labels and the version type warning. */
export function typeShort(contentType: string) {
  const map: Record<string, string> = {
    "application/pdf": "PDF",
    "image/svg+xml": "SVG",
    "image/png": "PNG",
    "image/jpeg": "JPG",
    "image/webp": "WebP",
    "text/plain": "TXT",
    "text/csv": "CSV",
    "application/msword": "DOC",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
    "application/vnd.ms-excel": "XLS",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
    "application/vnd.ms-powerpoint": "PPT",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PPTX",
  };
  return map[contentType] ?? contentType.split("/")[1]?.toUpperCase() ?? "file";
}

/** Upload rules for the document vault and committee documents (DOC-02). */
export const DOC_ACCEPT = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/svg+xml",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
];
export const DOC_MAX_BYTES = 50 * 1024 * 1024;
export const DOC_TYPES_TEXT = "PDF, Office, text, CSV or image files, up to 50 MB each.";
