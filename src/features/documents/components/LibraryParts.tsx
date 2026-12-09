"use client";

// Shared by the document vault (DOC-01…03) and committee documents (COM-12): the folder breadcrumb, file-type icons
// and the upload dialog with per-file names and per-file outcomes (duplicate, name taken, scan rejected).

import Link from "next/link";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ChevronLeftIcon, FileIcon, FileImageIcon, FileSpreadsheetIcon, FileTextIcon } from "lucide-react";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useOnline } from "@/hooks/use-online";
import { makeUploader } from "@/lib/uploads/upload";
import { DialogShell, Unmapped } from "../../common/client";
import { DOC_ACCEPT, DOC_MAX_BYTES, DOC_TYPES_TEXT, typeShort } from "../labels";

export function FileTypeIcon({ contentType, className = "size-4 text-muted-foreground" }: { contentType: string; className?: string }) {
  if (contentType.startsWith("image/")) return <FileImageIcon aria-hidden className={className} />;
  if (contentType.includes("sheet") || contentType.includes("excel") || contentType === "text/csv") return <FileSpreadsheetIcon aria-hidden className={className} />;
  if (contentType === "application/pdf" || contentType.includes("word") || contentType.startsWith("text/")) return <FileTextIcon aria-hidden className={className} />;
  return <FileIcon aria-hidden className={className} />;
}

/** Desktop: the full path. Phones: "Back to {parent}". */
export function FolderBreadcrumb({ path, hrefFor, label = "Folder path" }: { path: { id: string; name: string }[]; hrefFor: (id: string) => string; label?: string }) {
  const parent = path.at(-2);
  return (
    <>
      <Breadcrumb aria-label={label} className="hidden sm:block">
        <BreadcrumbList>
          {path.map((p, i) => (
            <BreadcrumbItem key={p.id}>
              {i < path.length - 1 ? (
                <>
                  <BreadcrumbLink render={<Link href={hrefFor(p.id)} />}>{p.name}</BreadcrumbLink>
                  <BreadcrumbSeparator />
                </>
              ) : (
                <BreadcrumbPage>{p.name}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      {parent ? (
        <Link href={hrefFor(parent.id)} className="flex min-h-11 items-center gap-1 text-sm text-primary sm:hidden">
          <ChevronLeftIcon aria-hidden className="size-4" />
          Back to {parent.name}
        </Link>
      ) : null}
    </>
  );
}

export type SaveOutcome = { ok: true } | { ok: false; message: string; actions?: { label: string; run: () => Promise<SaveOutcome> }[] };

/**
 * Upload up to `maxFiles` files. `save` stores one finished upload under its (optionally edited) name and says what
 * happened; failures stay in the dialog with their message and any follow-up actions ("Upload anyway", "Rename").
 */
export function UploadFilesDialog({
  campId,
  title,
  description,
  maxFiles = 10,
  submitLabel,
  editableNames,
  save,
  onDone,
  onClose,
  extra,
  warnType,
}: {
  campId: string;
  title: string;
  description?: string;
  maxFiles?: number;
  submitLabel: (count: number) => string;
  editableNames?: boolean;
  save: (file: UploadedFile, name: string) => Promise<SaveOutcome>;
  onDone: (count: number) => void;
  onClose: () => void;
  /** Extra fields under the dropzone (the change note for a new version). */
  extra?: ReactNode;
  /** The current version's type: a different type shows a warning, not an error. */
  warnType?: string;
}) {
  const online = useOnline();
  const uploader = useMemo(() => makeUploader(campId, "document"), [campId]);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [outcomes, setOutcomes] = useState<Record<string, SaveOutcome>>({});
  const [nameErrors, setNameErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const formId = "upload-files";
  const ready = files.filter((f) => f.status === "done" && f.uploadId);
  const nameOf = (f: UploadedFile) => names[f.id] ?? f.name;

  const finish = (next: Record<string, SaveOutcome>) => {
    const saved = ready.filter((f) => next[f.id]?.ok).length;
    if (saved === ready.length && saved > 0) onDone(saved);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAlert(null);
    if (files.some((f) => f.status === "uploading")) return setAlert("Wait for the files to finish uploading.");
    if (!ready.length) return setAlert("Choose at least one file to upload.");
    const errs: Record<string, string> = {};
    for (const f of ready) {
      const n = nameOf(f).trim();
      if (!n || n.length > 120) errs[f.id] = "Enter a name up to 120 characters.";
    }
    setNameErrors(errs);
    if (Object.keys(errs).length) return;
    setPending(true);
    const next = { ...outcomes };
    for (const f of ready) {
      if (next[f.id]?.ok) continue;
      next[f.id] = await save(f, nameOf(f).trim()).catch(() => ({ ok: false as const, message: "You're offline or the server didn't answer. Try again." }));
    }
    setOutcomes(next);
    setPending(false);
    finish(next);
  };

  const runAction = async (f: UploadedFile, run: () => Promise<SaveOutcome>) => {
    setPending(true);
    const out = await run().catch(() => ({ ok: false as const, message: "You're offline or the server didn't answer. Try again." }));
    const next = { ...outcomes, [f.id]: out };
    setOutcomes(next);
    setPending(false);
    finish(next);
  };

  const remaining = ready.filter((f) => !outcomes[f.id]?.ok).length;
  return (
    <DialogShell title={title} description={description} onClose={onClose} formId={formId} pending={pending} submitLabel={submitLabel(Math.max(remaining, 1))}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FileDropzone
          id="doc-files"
          label={maxFiles === 1 ? "Choose a file" : "Choose files"}
          description={DOC_TYPES_TEXT}
          accept={DOC_ACCEPT}
          maxSizeBytes={DOC_MAX_BYTES}
          maxFiles={maxFiles}
          value={files}
          onChange={(next) => {
            setFiles(next);
            setOutcomes((o) => Object.fromEntries(Object.entries(o).filter(([id]) => next.some((f) => f.id === id))));
          }}
          uploader={uploader}
          messages={{
            type: (name) => `${name} isn't a supported file. Upload PDF, Office, text, CSV or image files.`,
            size: (name) => `${name} is larger than 50 MB.`,
            count: () => `Upload up to ${maxFiles} files at a time.`,
          }}
        />
        {extra}
        {warnType && ready[0] && ready[0].type !== warnType ? (
          <p className="text-sm text-foreground" role="status">
            The current version is a {typeShort(warnType)}. You&apos;re uploading a {typeShort(ready[0].type)}.
          </p>
        ) : null}
        {ready.length && (editableNames || Object.keys(outcomes).length) ? (
          <ul className="flex flex-col gap-3">
            {ready.map((f) => {
              const out = outcomes[f.id];
              return (
                <li key={f.id} className="flex flex-col gap-2 rounded-control border p-3">
                  {editableNames ? (
                    <Field data-invalid={Boolean(nameErrors[f.id])}>
                      <FieldLabel htmlFor={`name-${f.id}`}>Document name</FieldLabel>
                      <Input id={`name-${f.id}`} value={nameOf(f)} disabled={out?.ok} onChange={(e) => setNames((n) => ({ ...n, [f.id]: e.target.value }))} placeholder="Name shown in the folder" aria-invalid={Boolean(nameErrors[f.id])} />
                      {nameErrors[f.id] ? <FieldError>{nameErrors[f.id]}</FieldError> : null}
                    </Field>
                  ) : (
                    <p className="text-sm font-medium break-all">{f.name}</p>
                  )}
                  {out?.ok ? <p className="text-sm text-success">Saved.</p> : null}
                  {out && !out.ok ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-sm text-destructive" role="alert">
                        {out.message}
                      </p>
                      {out.actions?.length ? (
                        <div className="flex flex-wrap gap-2">
                          {out.actions.map((a) => (
                            <Button key={a.label} type="button" size="sm" variant="outline" disabled={pending} onClick={() => runAction(f, a.run)}>
                              {a.label}
                            </Button>
                          ))}
                          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setFiles((fs) => fs.filter((x) => x.id !== f.id))}>
                            Cancel this file
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {!online ? <p className="text-sm text-muted-foreground">You&apos;re offline. Uploads pause; retry each file when you reconnect.</p> : null}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
