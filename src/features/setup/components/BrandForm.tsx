"use client";

import { BRAND } from "@/lib/brand-colors";
import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, ImageIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { BrandColorField } from "@/components/forms/fields-advanced";
import { FileField } from "@/components/forms/fields-more";
import { TextareaField, TextField } from "@/components/forms/fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import type { CampProfile, SetupBranding } from "@/lib/api/domains/setup/types";
import { ensureContrast, isHexColor } from "@/lib/format/color";
import { makeUploader } from "@/lib/uploads/upload";
import { saveBrandAction } from "../actions";
import { brandSchema, type BrandValues } from "../schemas";
import { SetupFooter } from "./SetupFooter";
import { useSetupStep } from "./use-setup-step";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** Scoped preview of the camp header and a primary button in the chosen colour (its own container, not the app). */
function BrandPreview({ color, name, tagline }: { color: string; name: string; tagline: string }) {
  const valid = isHexColor(color);
  const fixed = valid ? ensureContrast(color.startsWith("#") ? color : `#${color}`) : null;
  const bg = fixed?.color ?? BRAND.royal;
  return (
    <section aria-label="Preview" className="overflow-hidden rounded-card border bg-card shadow-card">
      <p className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2 text-[13px] text-muted-foreground">
        <EyeIcon aria-hidden className="size-4" />
        Live preview: how residents will see your camp. Not clickable.
      </p>
      <div className="flex items-center gap-3 p-4 text-primary-foreground" style={{ background: bg }}>
        <span className="flex size-10 items-center justify-center overflow-hidden rounded-control bg-foreground/20 font-semibold">
          {initials(name || "Camp")}
        </span>
        <span className="font-heading font-semibold">{name || "Your camp"}</span>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm text-muted-foreground">{tagline || "Your short description shows here."}</p>
        <span
          aria-hidden
          className="pointer-events-none inline-flex min-h-11 select-none items-center rounded-control px-4 text-sm font-medium text-primary-foreground"
          style={{ background: bg }}
        >
          Join the event
        </span>
        {fixed?.adjusted ? (
          <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span aria-hidden className="size-4 rounded-sm border" style={{ background: color.startsWith("#") ? color : `#${color}` }} />
              Yours
            </span>
            <span className="flex items-center gap-1">
              <span aria-hidden className="size-4 rounded-sm border" style={{ background: fixed.color }} />
              Used ({fixed.color})
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** SET-02: logo, brand colour and community profile. */
export function BrandForm({
  campId,
  slug,
  branding,
  profile,
  setupVersion,
}: {
  campId: string;
  slug: string;
  branding: SetupBranding;
  profile: CampProfile;
  setupVersion: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [alert, setAlert] = useState<{ text: string; requestId?: string } | null>(null);
  const step = useSetupStep(campId, slug, "brand", setupVersion, `/c/${slug}/setup/structure`);
  const uploader = useMemo(() => makeUploader(campId, "logo"), [campId]);
  const form = useForm<BrandValues>({
    resolver: zodResolver(brandSchema),
    defaultValues: {
      brandColor: branding.brandColor,
      logo: [],
      displayName: profile.displayName,
      tagline: profile.tagline,
      about: profile.about ?? "",
      welcomeMessage: profile.welcomeMessage ?? "",
      contactEmail: profile.contactEmail,
      contactPhone: profile.contactPhone ?? "",
      address: profile.address ?? "",
    },
    mode: "onTouched",
  });
  const [color, displayName, tagline, logo] = useWatch({ control: form.control, name: ["brandColor", "displayName", "tagline", "logo"] });
  const hasLogo = Boolean(branding.logoUrl) || logo.some((f) => f.status === "done");

  const submit = form.handleSubmit((values) => {
    if (values.logo.some((f) => f.status === "uploading")) {
      setAlert({ text: "Wait for the logo to finish uploading, then save." });
      return;
    }
    startTransition(async () => {
      setAlert(null);
      const result = await saveBrandAction(campId, slug, values, {
        branding: branding.version,
        profile: profile.version,
        setup: setupVersion,
      });
      if (result.ok) {
        toast.add({ title: "Brand and profile saved", type: "success" });
        router.push(`/c/${slug}/setup/structure`);
        return;
      }
      const p = result.problem;
      if (p.status === 412) {
        setAlert({ text: "Another admin changed this while you were editing. Review the latest version and save again." });
        router.refresh();
      } else if (p.status === 422) {
        const rest = applyServerErrors(form, p);
        if (rest.length) setAlert({ text: rest.join(" ") });
      } else setAlert({ text: "We couldn't save your changes. They're still here, so try again.", requestId: p.requestId });
    });
  });

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      {alert ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">
            {alert.text}
            {alert.requestId ? <span className="block tabular text-muted-foreground">Reference {alert.requestId}</span> : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="@container space-y-4 rounded-card border p-4 md:p-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Brand</h2>
          <p className="text-sm text-muted-foreground">How your camp looks to residents.</p>
        </div>
        <BrandPreview color={color ?? ""} name={displayName ?? ""} tagline={tagline ?? ""} />
        {!hasLogo ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ImageIcon aria-hidden className="size-4 shrink-0" />
            No logo yet. Upload your camp&apos;s logo so residents recognise it.
          </p>
        ) : null}
        <FieldGroup className="grid gap-6 @lg:grid-cols-2">
          <FileField
            name="logo"
            control={form.control}
            label="Logo"
            description="At least 256 × 256 pixels."
            accept={["image/png", "image/jpeg", "image/webp"]}
            maxSizeBytes={2 * 1024 * 1024}
            maxFiles={1}
            uploader={uploader}
            dropLabel="Choose a logo"
          />
          <BrandColorField
            name="brandColor"
            control={form.control}
            label="Brand colour"
            description="Used for buttons and your camp's header."
          />
        </FieldGroup>
      </div>
      <FieldSet className="@container rounded-card border p-4 md:p-5">
        <FieldLegend className="text-lg font-semibold">Community profile</FieldLegend>
        <FieldGroup className="grid gap-5 @lg:grid-cols-2">
          <TextField name="displayName" control={form.control} label="Display name" />
          <TextField name="contactEmail" control={form.control} label="Contact email" type="email" autoComplete="email" />
          <div className="@lg:col-span-2">
            <TextareaField name="tagline" control={form.control} label="Short description" rows={2} />
          </div>
          <div className="@lg:col-span-2">
            <TextareaField name="about" control={form.control} label="About the community (optional)" rows={3} />
          </div>
          <div className="@lg:col-span-2">
            <TextareaField name="welcomeMessage" control={form.control} label="Welcome message for new residents (optional)" rows={3} />
          </div>
          <TextField name="contactPhone" control={form.control} label="Contact phone (optional)" type="tel" autoComplete="tel" />
          <TextField name="address" control={form.control} label="Address or location (optional)" />
        </FieldGroup>
      </FieldSet>
      <SetupFooter
        backDisabled
        onSkip={step.skip}
        skipPending={step.skipping}
        primaryLabel="Save and continue"
        primaryPending={pending}
        offlineReason="Connect to save your changes."
      />
    </form>
  );
}
