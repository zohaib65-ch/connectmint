"use client";

// FIN-04 receipts: upload through the shared uploader, then ReceiptForm per file (vendor, date, amount) creates the
// receipt. A file identical to an earlier receipt (409 duplicate) needs a reason to keep; detail matches
// (possibleDuplicates) are a warning. Saved receipt IDs flow into the request form's `receiptIds`.

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangleIcon, FileTextIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { TextareaField, TextField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Money } from "@/lib/api/domains/finance/types";
import { localDateInZone } from "@/lib/format/date";
import { makeUploader } from "@/lib/uploads/upload";
import { createReceiptAction } from "../../actions";
import { RECEIPT_ACCEPT, RECEIPT_FILE_MESSAGES_REQUEST, RECEIPT_MAX_BYTES, RECEIPTS_PER_REQUEST, receiptSchema, toMoney, type ReceiptValues } from "../../schemas";
import { BMoneyTextField, newKey } from "../BClient";

export type SavedReceipt = { id: string; fileName: string; vendor: string; receiptDate: string; amount: Money; duplicateNote?: string };

function ReceiptDetailsForm({
  campId,
  file,
  currency,
  timeZone,
  disabled,
  onSaved,
}: {
  campId: string;
  file: UploadedFile;
  currency: string;
  timeZone: string;
  disabled: boolean;
  onSaved: (r: SavedReceipt) => void;
}) {
  const today = localDateInZone(new Date(), timeZone);
  const [duplicate, setDuplicate] = useState(false);
  const [key, setKey] = useState(newKey);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<{ saved: SavedReceipt; text: string } | null>(null);
  const schema = useMemo(() => receiptSchema({ today, duplicate }), [today, duplicate]);
  const form = useForm<ReceiptValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      vendor: "",
      receiptDate: today,
      amount: "",
      currency,
      taxAmount: "",
      receiptNumber: "",
      notes: "",
      duplicateReason: "",
    },
  });
  const p = `receipt-${file.id}`;
  const save = form.handleSubmit(async (v) => {
    setError(null);
    const res = await createReceiptAction(
      campId,
      {
        uploadId: file.uploadId!,
        vendor: v.vendor,
        receiptDate: v.receiptDate,
        amount: toMoney(v.amount, v.currency),
        ...(v.duplicateReason ? { duplicateReason: v.duplicateReason } : {}),
      },
      key,
    );
    setKey(newKey());
    if (res.ok) {
      const saved: SavedReceipt = {
        id: res.data.id,
        fileName: res.data.fileName,
        vendor: res.data.vendor,
        receiptDate: res.data.receiptDate,
        amount: res.data.amount,
        ...(res.data.duplicate ? { duplicateNote: res.data.duplicate.reason ?? "Possible duplicate" } : {}),
      };
      const d = res.data.possibleDuplicates[0];
      if (d && !v.duplicateReason)
        setWarning({
          saved,
          text: `${d.vendor} has a receipt for the same amount on the same date${d.linkedReference ? ` (${d.linkedReference})` : ""}. Keep this one only if it's a different purchase.`,
        });
      else onSaved(saved);
      return;
    }
    if (res.problem.code === "duplicate") {
      setDuplicate(true);
      form.setError("duplicateReason", { type: "server", message: "Say why this isn't a duplicate, or remove the receipt." });
      return;
    }
    const errs = res.problem.errors ?? [];
    for (const e of errs) if (e.field in v) form.setError(e.field as keyof ReceiptValues, { type: "server", message: e.message });
    if (!errs.length)
      setError(
        res.problem.code === "upload_not_ready"
          ? "Upload failed. Retry"
          : (res.problem.detail ?? "We couldn't save the receipt. Try again."),
      );
  });

  if (warning)
    return (
      <Alert className="bg-attention-soft">
        <AlertTriangleIcon aria-hidden />
        <AlertTitle>Possible duplicate</AlertTitle>
        <AlertDescription className="space-y-2 text-foreground">
          <p>{warning.text}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => onSaved({ ...warning.saved, duplicateNote: "Possible duplicate (details match)" })}
          >
            Keep receipt
          </Button>
        </AlertDescription>
      </Alert>
    );

  return (
    <div className="space-y-3 rounded-card border p-3" aria-label={`Details for ${file.name}`}>
      <p className="text-sm font-medium">{file.name}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="vendor" control={form.control} label="Vendor" />
        <DateField name="receiptDate" control={form.control} label="Receipt date" disabled={(d) => localDateInZone(d, timeZone) > today} />
        <BMoneyTextField name="amount" control={form.control} label="Receipt amount" currency={currency} />
      </div>
      {duplicate ? (
        <>
          <Alert className="bg-attention-soft">
            <AlertTriangleIcon aria-hidden />
            <AlertDescription className="text-foreground">This file matches a receipt that was already uploaded.</AlertDescription>
          </Alert>
          <TextareaField name="duplicateReason" control={form.control} label="Why this isn't a duplicate" rows={2} />
        </>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button
        type="button"
        variant="secondary"
        className="h-11"
        id={`${p}-save`}
        disabled={disabled || form.formState.isSubmitting}
        onClick={() => void save()}
      >
        {form.formState.isSubmitting ? <Spinner aria-hidden /> : null}
        Save receipt
      </Button>
    </div>
  );
}

export function ReceiptsField({
  campId,
  currency,
  timeZone,
  saved,
  onChange,
  error,
  disabled,
}: {
  campId: string;
  currency: string;
  timeZone: string;
  saved: SavedReceipt[];
  onChange: (next: SavedReceipt[]) => void;
  error?: string;
  disabled: boolean;
}) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const uploader = useMemo(() => makeUploader(campId, "receipt"), [campId]);
  const room = Math.max(0, RECEIPTS_PER_REQUEST - saved.length);
  return (
    <div className="space-y-3" data-invalid={error ? true : undefined}>
      {saved.length ? (
        <AttachmentGroup>
          {saved.map((r) => (
            <Attachment key={r.id}>
              <AttachmentMedia>
                <FileTextIcon aria-hidden />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{r.fileName}</AttachmentTitle>
                <AttachmentDescription>
                  {r.vendor}, <MoneyText value={r.amount} />, <DateText value={r.receiptDate} format="date" timeZone="UTC" />
                  {r.duplicateNote ? `. ${r.duplicateNote}` : ""}
                </AttachmentDescription>
              </AttachmentContent>
              <AttachmentActions>
                <AttachmentAction aria-label={`Remove ${r.fileName}`} onClick={() => onChange(saved.filter((x) => x.id !== r.id))}>
                  <XIcon aria-hidden />
                </AttachmentAction>
              </AttachmentActions>
            </Attachment>
          ))}
        </AttachmentGroup>
      ) : null}
      {room > 0 ? (
        <FileDropzone
          id="receiptIds"
          accept={[...RECEIPT_ACCEPT]}
          maxSizeBytes={RECEIPT_MAX_BYTES}
          maxFiles={room}
          messages={RECEIPT_FILE_MESSAGES_REQUEST}
          value={files}
          onChange={setFiles}
          uploader={uploader}
          label="Add receipts"
          description="PDF, JPEG, PNG or HEIC, up to 10 MB each, up to 10 receipts."
          invalid={!!error}
        />
      ) : (
        <p className="text-sm text-muted-foreground">You can attach up to 10 receipts.</p>
      )}
      {files
        .filter((f) => f.status === "done" && f.uploadId)
        .map((f) => (
          <ReceiptDetailsForm
            key={f.id}
            campId={campId}
            file={f}
            currency={currency}
            timeZone={timeZone}
            disabled={disabled}
            onSaved={(r) => {
              setFiles((all) => all.filter((x) => x.id !== f.id));
              onChange([...saved, r]);
            }}
          />
        ))}
      {files.some((f) => f.status === "done") ? (
        <p className="text-[13px] text-muted-foreground">Save the details of each uploaded receipt before you submit.</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
