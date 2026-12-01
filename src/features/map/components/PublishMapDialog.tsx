"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { CheckboxField } from "@/components/forms/fields";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { MapVersion } from "@/lib/api/domains/map/types";
import { mapEtag } from "@/lib/api/domains/map/types";
import { publishMapVersionAction } from "../actions";
import { CONFIRM_MESSAGE } from "../schemas";

const schema = z.object({ confirmNoSensitiveDetails: z.boolean().refine((v) => v, CONFIRM_MESSAGE) });
type Values = z.infer<typeof schema>;

export const CONFIRM_LABEL =
  "I've checked this map. It shows no sensitive details, such as security codes, camera positions, residents' names or where children are.";

/** Required confirmation before publishing (business rule 10). Never optimistic. */
export function PublishMapDialog({
  campId,
  version,
  open,
  onOpenChange,
  onPublished,
}: {
  campId: string;
  version: MapVersion;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPublished: () => void;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { confirmNoSensitiveDetails: false } });
  const checked = useWatch({ control: form.control, name: "confirmNoSensitiveDetails" });
  const pending = form.formState.isSubmitting;

  const close = (next: boolean, force = false) => {
    if (!force) {
      if (pending) return; // keep open while submitting
    }
    if (!next) {
      form.reset();
      setMessage(null);
    }
    onOpenChange(next);
  };

  const submit = form.handleSubmit(async () => {
    setMessage(null);
    const out = await publishMapVersionAction({
      campId,
      versionId: version.id,
      etag: mapEtag(version.version),
      confirmNoSensitiveDetails: true,
    });
    if (out.ok) {
      toast.add({ title: "Map published", type: "success" });
      close(false, true);
      onPublished();
      return;
    }
    const { problem } = out;
    if (problem.code === "already_published") {
      router.refresh();
      close(false, true);
      onPublished();
      return;
    }
    if (problem.status === 412) router.refresh();
    if (problem.status === 422) {
      form.setError("confirmNoSensitiveDetails", { type: "server", message: CONFIRM_MESSAGE });
      return;
    }
    setMessage(
      problem.code === "version_processing"
        ? "This version is still being processed. Try again in a minute."
        : (problem.detail ?? "The map wasn't published. Try again."),
    );
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => close(o)}
      title="Publish this version"
      description={`"${version.label}" replaces the current map for everyone in the camp.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={() => close(false)} disabled={pending}>
            Cancel
          </Button>
          <Button className="min-h-11" type="submit" form="publish-map-form" disabled={pending || !checked}>
            {pending ? <Spinner /> : null}
            Publish map
          </Button>
        </>
      }
    >
      <form id="publish-map-form" onSubmit={submit} noValidate className="space-y-4">
        <Image
          src={version.previewImageUrl}
          alt={`Preview of ${version.label}`}
          width={version.width ?? 640}
          height={version.height ?? 400}
          unoptimized
          className="aspect-[4/3] w-full rounded-card border bg-muted object-contain"
        />
        {message ? (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : null}
        <CheckboxField name="confirmNoSensitiveDetails" control={form.control} label={CONFIRM_LABEL} />
      </form>
    </ResponsiveDialog>
  );
}
