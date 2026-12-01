"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { TextareaField, TextField } from "@/components/forms/fields";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { makeUploader } from "@/lib/uploads/upload";
import { createMapVersionAction } from "../actions";
import { FILE_MESSAGE, MAP_ACCEPT, MAP_MAX_BYTES, mapVersionFields } from "../schemas";

const schema = mapVersionFields.extend({
  file: z.array(z.custom<UploadedFile>()).refine((f) => f.some((x) => x.status === "done" && x.uploadId), FILE_MESSAGE),
});
type Values = z.input<typeof schema>;

export function UploadMapDialog({ campId, open, onOpenChange }: { campId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [uploader] = useState(() => makeUploader(campId, "map"));
  const [messages, setMessages] = useState<string[]>([]);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { file: [], label: "", notes: "" } });
  const uploading = useWatch({ control: form.control, name: "file" }).some((f) => f.status === "uploading");

  const close = (next: boolean, force = false) => {
    if (!force) {
      if (form.formState.isSubmitting) return; // keep open while submitting
    }
    if (!next) {
      form.reset();
      setMessages([]);
    }
    onOpenChange(next);
  };

  const submit = form.handleSubmit(async (values) => {
    setMessages([]);
    const uploadId = values.file.find((f) => f.status === "done")?.uploadId ?? "";
    const out = await createMapVersionAction({ campId, uploadId, label: values.label, notes: values.notes });
    if (!out.ok) {
      const rest = applyServerErrors(form, {
        ...out.problem,
        errors: out.problem.errors?.map((e) => (e.field === "uploadId" ? { ...e, field: "file" } : e)),
      });
      setMessages(out.problem.status === 422 ? rest : [out.problem.detail ?? "The version wasn't saved. Try again."]);
      return;
    }
    toast.add({ title: "Map version uploaded", description: "It shows as Processing until the checks finish.", type: "success" });
    close(false, true);
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => close(o)}
      title="Upload new version"
      description="Upload a PDF or image. Residents only see it after you publish it."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={() => close(false)} disabled={form.formState.isSubmitting}>
            Cancel
          </Button>
          <Button className="min-h-11" type="submit" form="upload-map-form" disabled={form.formState.isSubmitting || uploading}>
            {form.formState.isSubmitting ? <Spinner /> : null}
            Upload version
          </Button>
        </>
      }
    >
      <form id="upload-map-form" onSubmit={submit} noValidate className="space-y-4">
        {messages.length ? (
          <Alert variant="destructive">
            <AlertDescription>{messages.join(" ")}</AlertDescription>
          </Alert>
        ) : null}
        <Controller
          name="file"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FileDropzone
                id="map-file"
                label="Map file"
                description="PDF, PNG, JPG or WebP, up to 20 MB. PDFs up to 10 pages."
                accept={MAP_ACCEPT}
                maxSizeBytes={MAP_MAX_BYTES}
                maxFiles={1}
                value={field.value}
                onChange={field.onChange}
                uploader={uploader}
                invalid={fieldState.invalid}
              />
              {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
            </Field>
          )}
        />
        <TextField name="label" control={form.control} label="Version label" placeholder="Spring 2027 with new pool" />
        <TextareaField name="notes" control={form.control} label="Notes (optional)" rows={3} />
      </form>
    </ResponsiveDialog>
  );
}
