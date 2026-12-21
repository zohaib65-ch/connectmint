// Upload rules and their messages (copy: say what's wrong and what to do).

export type UploadedFile = {
  id: string;
  name: string;
  size: number;
  type: string;
  status: "uploading" | "done" | "failed";
  progress: number;
  /** While status is "uploading": "scanning" once the bytes are sent and the malware scan is running. */
  phase?: "sending" | "scanning";
  uploadId?: string;
  url?: string;
  error?: string;
};

export type Uploader = (file: File, onProgress: (pct: number) => void) => Promise<{ uploadId: string; url?: string }>;

const typeLabels: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "image/heic": "HEIC",
  "text/csv": "CSV",
  "image/*": "images",
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

export function listTypes(accept: string[]): string {
  const labels = accept.map((t) => typeLabels[t] ?? t.split("/")[1]?.toUpperCase() ?? t);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}`;
}

function matches(type: string, accept: string[]): boolean {
  return accept.length === 0 || accept.some((a) => (a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : a === type));
}

/** Splits picked files into those to upload and messages for the rest. */
/** Screen-specific wording for the three rejection reasons; each gets the file name. */
export type FileMessages = { type?: (file: string) => string; size?: (file: string) => string; count?: (file: string) => string };

export function validateFiles(
  files: File[],
  rules: { accept: string[]; maxSizeBytes: number; maxFiles: number; existing: number; messages?: FileMessages },
): { accepted: File[]; errors: string[] } {
  const accepted: File[] = [];
  const errors: string[] = [];
  let room = rules.maxFiles - rules.existing;
  for (const file of files) {
    if (!matches(file.type, rules.accept)) {
      errors.push(rules.messages?.type?.(file.name) ?? `${file.name} isn't a supported file type. Use ${listTypes(rules.accept)}.`);
    } else if (file.size > rules.maxSizeBytes) {
      errors.push(
        rules.messages?.size?.(file.name) ?? `${file.name} is larger than ${formatBytes(rules.maxSizeBytes)}. Choose a smaller file.`,
      );
    } else if (room <= 0) {
      errors.push(
        rules.messages?.count?.(file.name) ??
          `You can add up to ${rules.maxFiles} ${rules.maxFiles === 1 ? "file" : "files"}. Remove one to add ${file.name}.`,
      );
    } else {
      accepted.push(file);
      room -= 1;
    }
  }
  return { accepted, errors };
}
