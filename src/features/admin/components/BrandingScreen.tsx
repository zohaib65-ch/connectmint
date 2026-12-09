"use client";

import { Input } from "@/components/ui/input";
import { CheckIcon } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { Branding } from "@/lib/api/domains/admin/types";
import { BRAND, BRAND_PRESETS } from "@/lib/brand-colors";
import { contrastRatio, ensureContrast, isHexColor } from "@/lib/format/color";
import { makeUploader } from "@/lib/uploads/upload";
import { cn } from "@/lib/utils";
import { adminAction } from "../actions";
import { TextInput, useAdminWrite } from "./kit";

/** ADM-07: colour and logo with a live preview. Colours under 4.5:1 with white text are darkened before saving. */
export function BrandingScreen({ campId, data }: { campId: string; data: Branding }) {
  const { run, pending, online, errors } = useAdminWrite();
  const [color, setColor] = useState(data.brandColor ?? BRAND.royal);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [uploader] = useState(() => makeUploader(campId, "logo"));

  const valid = isHexColor(color);
  const guard = valid ? ensureContrast(color) : null;
  const ratio = valid ? contrastRatio(color, BRAND.white) : 0;
  const upload = files.find((f) => f.status === "done");
  const logo = removeLogo ? undefined : (upload?.url ?? data.logoUrl);
  const dirty = color.toLowerCase() !== (data.brandColor ?? BRAND.royal).toLowerCase() || !!upload || removeLogo;

  const save = () =>
    run(() => adminAction("saveBranding", campId, { brandColor: valid ? color : null, logoUploadId: upload?.uploadId ?? undefined, removeLogo }, data.version), {
      onDone: (r) => {
        setFiles([]);
        setRemoveLogo(false);
        if (r.adjustedBrandColor) {
          setColor(r.adjustedBrandColor);
          toast.add({ title: "Branding saved with a darker shade", description: `${color} didn't have enough contrast, so we saved ${r.adjustedBrandColor}.`, type: "success" });
        } else toast.add({ title: "Branding saved", description: "Everyone sees it after their next page load.", type: "success" });
      },
    });

  const preview = { "--brand": guard?.color ?? BRAND.royal, "--brand-foreground": BRAND.white } as CSSProperties;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,420px)]">
      <div className="space-y-6">
        <SectionCard title="Brand colour">
          <div className="space-y-4">
            <ul className="flex flex-wrap gap-2" aria-label="Suggested colours">
              {BRAND_PRESETS.map((p) => (
                <li key={p}>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Use ${p}`}
                    aria-pressed={color.toLowerCase() === p.toLowerCase()}
                    onClick={() => setColor(p)}
                    className="size-11 border-2 border-transparent aria-pressed:border-foreground"
                    style={{ backgroundColor: p }}
                  >
                    {color.toLowerCase() === p.toLowerCase() ? <CheckIcon aria-hidden className="size-4 text-primary-foreground" /> : null}
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <TextInput id="brand-hex" label="Hex colour" value={color} onChange={setColor} error={errors.brandColor ?? (!valid ? `Enter a colour like ${BRAND.royal}.` : undefined)} maxLength={7} />
              </div>
              <Input aria-label="Pick a colour" type="color" value={valid ? color : BRAND.royal} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded-control border" />
            </div>
            {valid && guard ? (
              guard.adjusted ? (
                <Alert>
                  <AlertTitle>Not enough contrast ({ratio.toFixed(1)}:1)</AlertTitle>
                  <AlertDescription>
                    White text needs at least 4.5:1. We’ll save the darker shade {guard.color} ({guard.ratio.toFixed(1)}:1) so buttons stay readable. The preview shows it.
                  </AlertDescription>
                </Alert>
              ) : (
                <p className="text-[13px] text-muted-foreground">Contrast with white text: {ratio.toFixed(1)}:1. Passes.</p>
              )
            ) : null}
          </div>
        </SectionCard>
        <SectionCard title="Logo">
          <div className="space-y-3">
            <FileDropzone accept={["image/png", "image/jpeg", "image/svg+xml", "image/webp"]} maxSizeBytes={2 * 1024 * 1024} maxFiles={1} value={files} onChange={(f) => { setFiles(f); setRemoveLogo(false); }} uploader={uploader} label="Logo" description="Square PNG, JPG, SVG or WebP, up to 2 MB. Without a logo we show the camp's initials." />
            {data.logoUrl && !removeLogo && !upload ? (
              <Button variant="outline" size="sm" onClick={() => setRemoveLogo(true)}>
                Remove logo
              </Button>
            ) : null}
          </div>
        </SectionCard>
        <div className="flex gap-2">
          <Button onClick={save} disabled={!online || pending || !dirty || !valid} aria-busy={pending}>
            Save branding
          </Button>
          <Button variant="outline" disabled={pending || !dirty} onClick={() => { setColor(data.brandColor ?? BRAND.royal); setFiles([]); setRemoveLogo(false); }}>
            Reset
          </Button>
        </div>
      </div>

      <section aria-labelledby="preview-title" className="space-y-2 lg:sticky lg:top-4 lg:self-start">
        <h2 id="preview-title" className="text-base">Preview</h2>
        <div style={preview} className="overflow-hidden rounded-card border bg-background shadow-card">
          <div className="flex items-center gap-3 border-b bg-card px-4 py-3">
            <Avatar className="size-9 rounded-control">
              {logo ? <AvatarImage src={logo} alt="" /> : null}
              <AvatarFallback className="rounded-control bg-brand text-brand-foreground">{data.initials}</AvatarFallback>
            </Avatar>
            <span className="font-heading font-semibold">{data.campName}</span>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-sm text-muted-foreground">Buttons, links and highlights use your colour.</p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex h-9 items-center rounded-control bg-brand px-3 text-sm font-medium text-brand-foreground">RSVP</span>
              <span className={cn("inline-flex h-9 items-center rounded-control border px-3 text-sm font-medium text-brand")}>See all</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-2/3 bg-brand" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
