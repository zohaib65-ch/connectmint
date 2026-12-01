import { z } from "zod";

export const LABEL_MESSAGE = 'Name this version, such as "Spring 2027 with new pool".';
export const FILE_MESSAGE = "Choose a PDF or image of the map.";
export const CONFIRM_MESSAGE = "Confirm the map shows no sensitive details before publishing.";

export const MAP_ACCEPT = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const MAP_MAX_BYTES = 20 * 1024 * 1024;

export const mapVersionFields = z.object({
  label: z.string().trim().min(3, LABEL_MESSAGE).max(60, LABEL_MESSAGE),
  notes: z.string().trim().max(500, "Keep notes under 500 characters.").optional(),
});

export const createMapVersionInput = mapVersionFields.extend({
  campId: z.string().min(1).max(64),
  uploadId: z.string().min(1, FILE_MESSAGE).max(128),
});

export const publishInput = z.object({
  campId: z.string().min(1).max(64),
  versionId: z.string().min(1).max(64),
  etag: z.string().min(1).max(64),
  confirmNoSensitiveDetails: z.literal(true, { error: CONFIRM_MESSAGE }),
});

export const versionInput = z.object({ campId: z.string().min(1).max(64), versionId: z.string().min(1).max(64) });

/** "14 February 2026" from a local date, never shifted by time zone (business rule 9). */
export function formatVersionDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}
