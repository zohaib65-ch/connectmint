"use client";

// FIN-05 Upload receipts: FileDropzone (POST /uploads with the file hash, PUT, complete) and a ReceiptForm per
// file, then POST /finance/receipts per file. A flagged duplicate shows DuplicateReceiptAlert with "Remove" and
// "Keep, it's not a duplicate" (reason required). Never optimistic.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { UploadIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, type Control } from "react-hook-form";
import { FieldIdScope, TextareaField } from "@/components/forms/fields";
import { FileDropzone, type UploadedFile, type Uploader } from "@/components/forms/FileDropzone";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import type { Receipt } from "@/lib/api/domains/finance/types";
import { completeUploadAction, createUploadAction, mockUploadAction } from "@/lib/uploads/actions";
import { createReceiptAction } from "../../actions";
import { RECEIPT_ACCEPT, RECEIPT_FILE_MESSAGES_UPLOAD, RECEIPT_MAX_BYTES, RECEIPTS_PER_REQUEST } from "../../schemas";
import { newKey, OfflineNotice, problemText, useOffline } from "../CShared";
import { DuplicateReceiptAlert, ReceiptBadges } from "./ReceiptBits";
import { emptyReceipt, ReceiptFields, receiptFormSchema, receiptInput, type ReceiptFormValues } from "./ReceiptFields";

type UploadMeta = { duplicateOf?: string; rejected?: boolean };

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function put(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("upload")));
    xhr.onerror = () => reject(new Error("upload"));
    xhr.send(file);
  });
}

/** Like makeUploader, but keeps the ticket's duplicateOf and a failed security scan for the receipt form. */
function receiptUploader(campId: string, onMeta: (uploadId: string, meta: UploadMeta) => void): Uploader {
  return async (file, onProgress) => {
    const ticket = await createUploadAction(campId, {
      purpose: "receipt",
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      sha256: await sha256(file),
    });
    if (!ticket.ok) throw new Error(ticket.message);
    if (ticket.data.putUrl.startsWith("mock-upload:")) {
      const form = new FormData();
      form.set("file", file);
      const sent = await mockUploadAction(ticket.data.uploadId, form);
      if (!sent.ok) throw new Error(sent.message);
      onProgress(100);
    } else {
      await put(ticket.data.putUrl, file, onProgress);
    }
    const done = await completeUploadAction(campId, ticket.data.uploadId);
    if (!done.ok) throw new Error(done.message);
    onMeta(done.data.uploadId, { duplicateOf: ticket.data.duplicateOf, rejected: done.data.status === "rejected" });
    return { uploadId: done.data.uploadId, url: done.data.url };
  };
}

type Saver = () => Promise<boolean>;

export function UploadReceiptsButton(props: Omit<DialogProps, "onClose">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="h-11" onClick={() => setOpen(true)}>
        <UploadIcon aria-hidden />
        Upload receipts
      </Button>
      {open ? <UploadReceiptsDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

type DialogProps = { campId: string; base: string; currencies: string[]; baseCurrency: string; today: string; onClose: () => void };

function UploadReceiptsDialog({ campId, base, currencies, baseCurrency, today, onClose }: DialogProps) {
  const router = useRouter();
  const offline = useOffline();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [meta, setMeta] = useState<Record<string, UploadMeta>>({});
  const [saved, setSaved] = useState<Record<string, Receipt>>({});
  const [pending, setPending] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const savers = useRef(new Map<string, Saver>());
  const uploader = useMemo(() => receiptUploader(campId, (id, m) => setMeta((all) => ({ ...all, [id]: m }))), [campId]);
  const register = useCallback((id: string, fn: Saver | null) => {
    if (fn) savers.current.set(id, fn);
    else savers.current.delete(id);
  }, []);

  const ready = files.filter((f) => f.status === "done" && f.uploadId && !meta[f.uploadId]?.rejected);
  const unsaved = ready.filter((f) => !saved[f.id]);
  const allSaved = ready.length > 0 && unsaved.length === 0;

  const save = async () => {
    setAlert(null);
    if (files.some((f) => f.status === "uploading")) return setAlert("Wait for the files to finish uploading.");
    if (unsaved.length === 0) return setAlert("Add at least one receipt.");
    setPending(true);
    let count = 0;
    for (const f of unsaved) {
      const fn = savers.current.get(f.id);
      if (fn && (await fn())) count += 1;
    }
    setPending(false);
    if (count > 0) {
      toast.add({ title: count === 1 ? "Receipt uploaded" : `${count} receipts uploaded`, type: "success" });
      router.refresh();
    }
  };

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title="Upload receipts"
      description="Add up to 10 receipts at a time, then fill in the details for each."
      footer={
        allSaved ? (
          <Button className="h-11" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <SubmitButton className="h-11" pending={pending} disabled={offline} onClick={() => void save()}>
              {unsaved.length > 1 ? `Save ${unsaved.length} receipts` : "Save receipt"}
            </SubmitButton>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <OfflineNotice message="You're offline. Connect to upload or review receipts." />
        <FileDropzone
          accept={[...RECEIPT_ACCEPT]}
          maxSizeBytes={RECEIPT_MAX_BYTES}
          maxFiles={RECEIPTS_PER_REQUEST}
          messages={RECEIPT_FILE_MESSAGES_UPLOAD}
          value={files}
          onChange={setFiles}
          uploader={uploader}
          label="Choose receipt files"
          description="PDF, JPEG, PNG or HEIC. Drag files here or choose from your device."
        />
        {files.map((f) => {
          if (f.status !== "done" || !f.uploadId) return null;
          const m = meta[f.uploadId];
          if (m?.rejected)
            return (
              <Alert key={f.id} variant="destructive" className="bg-destructive-soft">
                <AlertDescription className="text-foreground">
                  {f.name} failed the security check and wasn&apos;t saved. Upload a clean copy.
                </AlertDescription>
              </Alert>
            );
          return (
            <section key={f.id} aria-label={`Details for ${f.name}`} className="flex flex-col gap-3">
              <Separator />
              <h3 className="font-medium break-all">{f.name}</h3>
              {saved[f.id] ? (
                <SavedRow receipt={saved[f.id]!} base={base} />
              ) : (
                <FileReceiptForm
                  campId={campId}
                  base={base}
                  file={f}
                  duplicateOf={m?.duplicateOf}
                  currencies={currencies}
                  baseCurrency={baseCurrency}
                  today={today}
                  register={register}
                  onSaved={(r) => setSaved((s) => ({ ...s, [f.id]: r }))}
                  onRemove={() => setFiles((all) => all.filter((x) => x.id !== f.id))}
                />
              )}
            </section>
          );
        })}
        {alert ? (
          <Alert variant="destructive" className="bg-destructive-soft">
            <AlertDescription className="text-foreground">{alert}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

function SavedRow({ receipt, base }: { receipt: Receipt & { possibleDuplicates?: { receiptId: string }[] }; base: string }) {
  const dupes = receipt.possibleDuplicates ?? [];
  return (
    <div className="flex flex-col gap-2">
      <ReceiptBadges receipt={receipt} />
      {dupes.length ? (
        <DuplicateReceiptAlert matchedOn="details" earlierHref={`${base}/finance/receipts?tab=all&receipt=${dupes[0]!.receiptId}`} />
      ) : null}
    </div>
  );
}

function FileReceiptForm({
  campId,
  base,
  file,
  duplicateOf: flagged,
  currencies,
  baseCurrency,
  today,
  register,
  onSaved,
  onRemove,
}: {
  campId: string;
  base: string;
  file: UploadedFile;
  duplicateOf?: string;
  currencies: string[];
  baseCurrency: string;
  today: string;
  register: (id: string, fn: Saver | null) => void;
  onSaved: (r: Receipt) => void;
  onRemove: () => void;
}) {
  const [key] = useState(newKey);
  const [duplicateOf, setDuplicateOf] = useState(flagged);
  const [keeping, setKeeping] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const schema = useMemo(() => receiptFormSchema(today, false), [today]);
  const form = useForm<ReceiptFormValues>({ resolver: zodResolver(schema), defaultValues: emptyReceipt(baseCurrency) });

  useEffect(() => {
    const save: Saver = async () => {
      setAlert(null);
      if (duplicateOf && !keeping) {
        setAlert("Remove this file or keep it with a reason.");
        return false;
      }
      let ok = false;
      await form.handleSubmit(async (v) => {
        if (duplicateOf && v.duplicateReason.trim().length < 5) {
          form.setError("duplicateReason", { type: "custom", message: "Say why this isn't a duplicate, or remove the receipt." });
          return;
        }
        const res = await createReceiptAction(campId, { uploadId: file.uploadId!, ...receiptInput(v) }, key);
        if (res.ok) {
          ok = true;
          onSaved(res.data);
          return;
        }
        if (res.problem.code === "duplicate") {
          const current = res.problem.current as { ofReceiptId?: string } | undefined;
          setDuplicateOf(current?.ofReceiptId ?? "unknown");
          return;
        }
        const unmapped = applyServerErrors(form, res.problem);
        setAlert(unmapped.length ? unmapped.join(" ") : problemText(res.problem));
      })();
      return ok;
    };
    register(file.id, save);
    return () => register(file.id, null);
  }, [campId, duplicateOf, file.id, file.uploadId, form, keeping, key, onSaved, register]);

  return (
    <FieldIdScope prefix={`receipt-${file.id}`}>
      <form noValidate onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-4">
        {duplicateOf ? (
          <DuplicateReceiptAlert
            matchedOn="file"
            earlierHref={duplicateOf !== "unknown" ? `${base}/finance/receipts?tab=all&receipt=${duplicateOf}` : undefined}
            actions={
              keeping ? null : (
                <span className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="h-11" onClick={onRemove}>
                    Remove
                  </Button>
                  <Button type="button" variant="outline" className="h-11" onClick={() => setKeeping(true)}>
                    Keep, it&apos;s not a duplicate
                  </Button>
                </span>
              )
            }
          />
        ) : null}
        {duplicateOf && keeping ? (
          <TextareaField
            name="duplicateReason"
            control={form.control as Control<ReceiptFormValues>}
            label="Why isn't this a duplicate?"
            rows={2}
          />
        ) : null}
        <ReceiptFields form={form} currencies={currencies} today={today} prefix={file.id} />
        {alert ? (
          <Alert variant="destructive" className="bg-destructive-soft">
            <AlertDescription className="text-foreground">{alert}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </FieldIdScope>
  );
}
