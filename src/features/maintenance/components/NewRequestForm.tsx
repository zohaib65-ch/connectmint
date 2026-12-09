"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AirVentIcon,
  AlertTriangleIcon,
  BugIcon,
  CheckCircle2Icon,
  DoorOpenIcon,
  DropletsIcon,
  LeafIcon,
  PaintRollerIcon,
  RefrigeratorIcon,
  WifiOffIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm, useWatch, type Control, type FieldValues } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { ComboboxField, RadioCardField } from "@/components/forms/fields-choice";
import { FileField } from "@/components/forms/fields-more";
import type { UploadedFile } from "@/components/forms/file-validation";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmergencyContactsNote } from "@/components/shared/safety/EmergencyContactsNote";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import type { MaintenanceCategory, MaintenanceLocation, StaffHousehold, Urgency } from "@/lib/api/domains/maintenance/types";
import { makeUploader } from "@/lib/uploads/upload";
import { createRequestAction } from "../actions";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_TYPES, urgencyOptions } from "../labels";
import { newRequestSchema, type NewRequestValues } from "../schemas";
import { AccessTimesField, remapProblem, toAccessTimes } from "./AccessTimesField";
import { HIGHLIGHT_KEY } from "./MyRequests";

const categoryIcons: [RegExp, LucideIcon][] = [
  [/plumb|water|leak/i, DropletsIcon],
  [/electr|light|power/i, ZapIcon],
  [/air|ac\b|cool|hvac/i, AirVentIcon],
  [/applian|fridge|oven|wash/i, RefrigeratorIcon],
  [/door|lock|window/i, DoorOpenIcon],
  [/pest|insect/i, BugIcon],
  [/landscap|garden|tree/i, LeafIcon],
  [/paint|wall|decor/i, PaintRollerIcon],
];
const categoryIcon = (name: string) => categoryIcons.find(([re]) => re.test(name))?.[1] ?? WrenchIcon;

type Props = {
  campId: string;
  base: string;
  isStaff: boolean;
  houseNumber?: string;
  categories: MaintenanceCategory[];
  locations: MaintenanceLocation[];
  households: StaffHousehold[];
  emergencyContacts: EmergencyContact[];
};

const defaults: NewRequestValues = {
  householdId: "",
  categoryId: "",
  description: "",
  locationType: "",
  areaId: "",
  locationDetails: "",
  urgency: "",
  photos: [],
  anyTime: false,
  slots: [{ weekdays: [], window: "" }],
  someoneHome: true,
  accessNotes: "",
};

/** MNT-02 form: What's wrong, Where, How urgent, Photos, Access. Never optimistic, never queued. */
export function NewRequestForm({ campId, base, isStaff, houseNumber, categories, locations, households, emergencyContacts }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [alert, setAlert] = useState<string | null>(null);
  const [sent, setSent] = useState<{ reference: string; houseNumber: string } | null>(null);
  const [idemKey, setIdemKey] = useState<string | null>(null);
  const uploader = useMemo(() => makeUploader(campId, "maintenance_photo"), [campId]);
  const form = useForm<NewRequestValues>({ resolver: zodResolver(newRequestSchema(isStaff)), defaultValues: defaults });
  const c = form.control as unknown as Control<FieldValues>;
  const [locationType, urgency, description, photos] = useWatch({
    control: form.control,
    name: ["locationType", "urgency", "description", "photos"],
  });
  const backHref = isStaff ? `${base}/staff` : `${base}/maintenance`;

  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    const files = v.photos as UploadedFile[];
    if (files.some((f) => f.status === "uploading")) {
      setAlert("Wait for photos to finish uploading.");
      return;
    }
    const k = idemKey ?? crypto.randomUUID();
    setIdemKey(k);
    const res = await createRequestAction(
      campId,
      {
        ...(isStaff ? { householdId: v.householdId } : {}),
        categoryId: v.categoryId,
        description: v.description.trim(),
        location: {
          type: v.locationType as "house" | "common",
          ...(v.locationType === "common" ? { areaId: v.areaId } : {}),
          details: v.locationDetails.trim() || undefined,
        },
        urgency: v.urgency as Urgency,
        photoUploadIds: files.filter((f) => f.status === "done" && f.uploadId).map((f) => f.uploadId!),
        accessTimes: toAccessTimes(v),
        someoneHome: v.locationType === "house" ? v.someoneHome : false,
        accessNotes: v.accessNotes.trim() || undefined,
      },
      k,
    );
    if (res.ok) {
      setIdemKey(null);
      const data = res.data as { id: string; reference: string; houseNumber?: string };
      if (isStaff) {
        setSent({ reference: data.reference, houseNumber: data.houseNumber ?? "" });
        return;
      }
      toast.add({ title: `Request sent. Reference ${data.reference}.`, type: "success" });
      try {
        sessionStorage.setItem(HIGHLIGHT_KEY, data.reference);
      } catch {
        // storage unavailable
      }
      router.push(`${base}/maintenance/${data.id}`);
      return;
    }
    const p = res.problem;
    if (p.status === 429) setAlert("You've sent several requests in a few minutes. Try again in 2 minutes.");
    else if (p.status === 422) {
      const unmapped = applyServerErrors(form, remapProblem(p));
      if (unmapped.length) setAlert(unmapped.join(" "));
    } else if (p.code === "upload_not_ready") setAlert("Wait for photos to finish uploading.");
    else if (p.status >= 500) setAlert("We couldn't send your request. Your details are still here. Try again.");
    else setAlert(p.detail ?? "We couldn't send your request. Your details are still here. Try again.");
  });

  if (sent) {
    return (
      <Alert>
        <CheckCircle2Icon aria-hidden />
        <AlertTitle>Request sent for House {sent.houseNumber}</AlertTitle>
        <AlertDescription className="space-y-3">
          <p className="text-foreground">Reference {sent.reference}. The household can follow it in CollabMint.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="h-11"
              onClick={() => {
                form.reset(defaults);
                setSent(null);
              }}
            >
              Send another request
            </Button>
            <ButtonLink href={`${base}/staff`} variant="outline" className="h-11">
              Back to my checklist
            </ButtonLink>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  const cancel = form.formState.isDirty ? (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="outline" className="h-11">
          Cancel
        </Button>
      }
      title="Discard this request?"
      description="Your description and photos will be lost."
      confirmLabel="Discard request"
      tone="destructive"
      onConfirm={() => router.push(backHref)}
    />
  ) : (
    <ButtonLink href={backHref} variant="outline" className="h-11">
      Cancel
    </ButtonLink>
  );

  return (
    <form noValidate onSubmit={submit} className="flex w-full flex-col gap-6">
      {!online ? (
        <Alert>
          <WifiOffIcon aria-hidden />
          <AlertDescription className="text-foreground">
            You&apos;re offline. Connect to send a request. What you&apos;ve typed stays here.
          </AlertDescription>
        </Alert>
      ) : null}
      <fieldset disabled={!online} className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <section
          aria-labelledby="sec-what"
          className="xl:col-span-2 flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card sm:p-6"
        >
          <h2 id="sec-what" className="text-lg font-semibold text-primary">
            What&apos;s wrong
          </h2>
          {isStaff ? (
            households.length > 7 ? (
              <ComboboxField
                name="householdId"
                control={c}
                label="Household"
                options={households.map((h) => ({ value: h.householdId, label: `House ${h.houseNumber}` }))}
              />
            ) : (
              <SelectField
                name="householdId"
                control={c}
                label="Household"
                options={households.map((h) => ({ value: h.householdId, label: `House ${h.houseNumber}` }))}
              />
            )
          ) : null}
          <RadioCardField
            name="categoryId"
            control={c}
            label="Category"
            layout="tiles"
            columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6"
            options={categories.map((x) => ({ value: x.id, title: x.name, icon: categoryIcon(x.name) }))}
          />
          <TextareaField
            name="description"
            control={c}
            label="Description"
            rows={5}
            description={<span className="tabular">{(description ?? "").trim().length} of 2000 characters</span>}
          />
        </section>
        <section aria-labelledby="sec-where" className="flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card sm:p-6">
          <h2 id="sec-where" className="text-lg font-semibold text-primary">
            Where
          </h2>
          <RadioCardField
            name="locationType"
            control={c}
            label="Location"
            options={[
              {
                value: "house",
                title: isStaff ? "The household's house" : "My house",
                description: houseNumber ? `House ${houseNumber}` : undefined,
              },
              { value: "common", title: "Common area", description: "Pool, gates, gym and other shared places" },
            ]}
          />
          {locationType === "house" && houseNumber ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              Request for <HouseChip number={houseNumber} />
            </p>
          ) : null}
          {locationType === "common" ? (
            <ComboboxField
              name="areaId"
              control={c}
              label="Common area"
              options={locations.map((l) => ({ value: l.id, label: l.name }))}
              placeholder="Search areas"
            />
          ) : null}
          <TextField name="locationDetails" control={c} label="Location details (optional)" placeholder="Kitchen sink, near bench 3" />
        </section>
        <section aria-labelledby="sec-urgency" className="flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card sm:p-6">
          <h2 id="sec-urgency" className="text-lg font-semibold text-primary">
            How urgent
          </h2>
          <RadioCardField name="urgency" control={c} label="Urgency" columns="sm:grid-cols-2" options={urgencyOptions} />
          {urgency === "emergency" ? (
            <Alert variant="destructive" className="bg-destructive-soft">
              <AlertTriangleIcon aria-hidden />
              <AlertTitle>For a safety risk, phone the camp emergency contact now</AlertTitle>
              <AlertDescription className="space-y-2">
                <p className="text-foreground">This request is still sent to the maintenance team.</p>
                <EmergencyContactsNote contacts={emergencyContacts} className="text-foreground" />
              </AlertDescription>
            </Alert>
          ) : null}
        </section>
        <section aria-labelledby="sec-photos" className="flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card sm:p-6">
          <h2 id="sec-photos" className="text-lg font-semibold text-primary">
            Photos
          </h2>
          <FileField
            name="photos"
            control={c}
            label="Photos (optional)"
            description="Location data is removed from photos. Up to 6 images, 10 MB each."
            accept={PHOTO_TYPES}
            maxFiles={MAX_PHOTOS}
            maxSizeBytes={MAX_PHOTO_BYTES}
            uploader={uploader}
            dropLabel="Add photos"
          />
          {(photos as UploadedFile[] | undefined)?.some((f) => f.status === "uploading") ? (
            <p className="text-[13px] text-muted-foreground" aria-live="polite">
              Wait for photos to finish uploading.
            </p>
          ) : null}
        </section>
        <section aria-labelledby="sec-access" className="flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card sm:p-6">
          <h2 id="sec-access" className="text-lg font-semibold text-primary">
            Access
          </h2>
          <AccessTimesField control={form.control as never} />
          {locationType !== "common" ? <SwitchField name="someoneHome" control={c} label="Someone must be home" /> : null}
          <TextareaField
            name="accessNotes"
            control={c}
            label="Access notes (optional)"
            rows={3}
            description="Don't include door, gate or alarm codes. The crew will arrange access in the thread."
          />
        </section>
      </fieldset>
      {alert ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      <div className="sticky bottom-20 z-20 flex gap-2 rounded-card border bg-card p-3 shadow-card lg:static lg:justify-end lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none [&>span]:flex-1 lg:[&>span]:flex-none">
        {cancel}
        <SubmitButton pending={form.formState.isSubmitting} disabled={!online} className="h-11 flex-1 lg:flex-none">
          Submit request
        </SubmitButton>
      </div>
    </form>
  );
}
