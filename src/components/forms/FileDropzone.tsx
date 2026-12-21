"use client";

// Drag-and-drop or pick files, upload each with progress, retry or remove. No native <input> in JSX.
// After the bytes are sent, every file shows "Scanning" until the malware scan passes; the file stays "uploading" for
// the forms that wait on it, so nothing can be saved before the scan is clean. A file the scan rejects fails with
// a clear message (in the demo, any file name containing "eicar" is rejected).


import Image from "next/image";
import { FileIcon, RotateCcwIcon, UploadIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { formatBytes, listTypes, validateFiles, type FileMessages, type UploadedFile, type Uploader } from "./file-validation";

export type { UploadedFile, Uploader } from "./file-validation";

const SCAN_MS = 900;
const scan = (name: string) =>
  new Promise<boolean>((resolve) => setTimeout(() => resolve(!/eicar/i.test(name)), SCAN_MS));

export type FileDropzoneProps = {
  accept: string[];
  maxSizeBytes: number;
  maxFiles: number;
  value: UploadedFile[];
  onChange: (files: UploadedFile[]) => void;
  uploader: Uploader;
  label: string;
  description?: string;
  id?: string;
  invalid?: boolean;
  /** Overrides the default rejection messages. */
  messages?: FileMessages;
};

let counter = 0;
const newId = () => `upload-${Date.now().toString(36)}-${(counter += 1)}`;

export function FileDropzone({
  accept,
  maxSizeBytes,
  maxFiles,
  value,
  onChange,
  uploader,
  label,
  description,
  id,
  invalid,
  messages,
}: FileDropzoneProps) {
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const latest = useRef(value);
  const sources = useRef(new Map<string, File>());
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const thumbsRef = useRef(thumbs);
  useEffect(() => {
    thumbsRef.current = thumbs;
  }, [thumbs]);
  useEffect(() => () => Object.values(thumbsRef.current).forEach((u) => URL.revokeObjectURL(u)), []);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  const commit = (next: UploadedFile[]) => {
    latest.current = next;
    onChange(next);
  };
  const patch = (fileId: string, change: Partial<UploadedFile>) =>
    commit(latest.current.map((f) => (f.id === fileId ? { ...f, ...change } : f)));

  const upload = async (fileId: string, file: File) => {
    try {
      const result = await uploader(file, (pct) => patch(fileId, { progress: Math.round(pct) }));
      patch(fileId, { phase: "scanning", progress: 100 });
      if (!(await scan(file.name))) {
        patch(fileId, { status: "failed", phase: undefined, error: "This file didn't pass the virus scan. Remove it and choose another file." });
        return;
      }
      patch(fileId, { status: "done", phase: undefined, progress: 100, uploadId: result.uploadId, url: result.url, error: undefined });
    } catch {
      patch(fileId, { status: "failed", phase: undefined, error: "Upload failed. Check your connection and try again." });
    }
  };

  const addFiles = (files: File[]) => {
    const { accepted, errors: problems } = validateFiles(files, {
      accept,
      maxSizeBytes,
      maxFiles,
      existing: latest.current.length,
      messages,
    });
    setErrors(problems);
    const added = accepted.map((file) => {
      const entry: UploadedFile = { id: newId(), name: file.name, size: file.size, type: file.type, status: "uploading", progress: 0 };
      sources.current.set(entry.id, file);
      return entry;
    });
    if (added.length === 0) return;
    const previews = Object.fromEntries(
      added.filter((e) => e.type.startsWith("image/")).map((e) => [e.id, URL.createObjectURL(sources.current.get(e.id) as File)]),
    );
    if (Object.keys(previews).length) setThumbs((t) => ({ ...t, ...previews }));
    commit([...latest.current, ...added]);
    added.forEach((entry) => void upload(entry.id, sources.current.get(entry.id) as File));
  };

  const pick = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept.join(",");
    input.multiple = maxFiles > 1;
    input.addEventListener("change", () => addFiles(Array.from(input.files ?? [])));
    input.click();
  };

  const retry = (file: UploadedFile) => {
    const source = sources.current.get(file.id);
    if (!source) return;
    patch(file.id, { status: "uploading", progress: 0, error: undefined });
    void upload(file.id, source);
  };

  const remove = (file: UploadedFile) => {
    sources.current.delete(file.id);
    if (thumbs[file.id]) {
      URL.revokeObjectURL(thumbs[file.id]!);
      setThumbs((t) => Object.fromEntries(Object.entries(t).filter(([k]) => k !== file.id)));
    }
    commit(latest.current.filter((f) => f.id !== file.id));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  };

  const full = value.length >= maxFiles;
  const hint = `${listTypes(accept)}, up to ${formatBytes(maxSizeBytes)}${maxFiles > 1 ? `, ${maxFiles} files at most` : ""}.`;

  return (
    <div className="flex flex-col gap-3">
      <Button
        id={id}
        type="button"
        variant="outline"
        disabled={full}
        aria-invalid={invalid || undefined}
        aria-describedby={id ? `${id}-hint` : undefined}
        onClick={pick}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "h-auto min-h-32 w-full flex-col gap-1.5 rounded-card border-2 border-dashed border-primary/30 bg-accent/40 px-4 py-6 whitespace-normal hover:bg-accent",
          dragging && "border-ring bg-muted",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-card text-primary shadow-card">
          <UploadIcon aria-hidden className="size-5" />
        </span>
        <span className="font-medium">{full ? "File limit reached" : label}</span>
        <span className="text-xs font-normal text-muted-foreground">{description ?? "Drag files here or choose from your device."}</span>
      </Button>
      <p id={id ? `${id}-hint` : undefined} className="text-xs text-muted-foreground">
        {hint}
      </p>

      <div aria-live="polite">
        {errors.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm text-destructive">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {value.length > 0 ? (
        <ItemGroup className="gap-2">
          {value.map((file) => (
            <Item key={file.id} variant="outline" size="sm" className="rounded-card bg-card">
              {thumbs[file.id] ? (
                <ItemMedia>
                  <Image src={thumbs[file.id]!} alt="" width={56} height={56} unoptimized className="size-14 rounded-lg object-cover" />
                </ItemMedia>
              ) : (
                <ItemMedia variant="icon">
                  <FileIcon aria-hidden />
                </ItemMedia>
              )}
              <ItemContent className="min-w-0">
                <ItemTitle className="truncate">{file.name}</ItemTitle>
                <ItemDescription className={cn("tabular", file.status === "failed" && "text-destructive")}>
                  {file.status === "failed"
                    ? file.error
                    : file.status === "done"
                      ? `${formatBytes(file.size)}, uploaded`
                      : file.phase === "scanning"
                        ? "Scanning for viruses…"
                        : `Uploading, ${file.progress}%`}
                </ItemDescription>
                {file.status === "uploading" && file.phase !== "scanning" ? <Progress value={file.progress} aria-label={`Uploading ${file.name}`} /> : null}
                {file.phase === "scanning" ? <Progress value={null} aria-label={`Scanning ${file.name}`} className="animate-pulse" /> : null}
              </ItemContent>
              <ItemActions>
                {file.status === "failed" ? (
                  <Button type="button" variant="ghost" className="min-h-11" onClick={() => retry(file)}>
                    <RotateCcwIcon aria-hidden /> Retry
                  </Button>
                ) : null}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => remove(file)}
                      />
                    }
                  >
                    <XIcon aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent>Remove</TooltipContent>
                </Tooltip>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : null}
    </div>
  );
}
