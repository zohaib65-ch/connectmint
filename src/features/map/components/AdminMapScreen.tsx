"use client";

// ADM-09: current map, version list, preview, upload, publish (with the no-sensitive-details confirmation) and
// delete draft. Polls every 3 seconds while a version is processing.

import { MapIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MapViewer } from "@/components/shared/media/MapViewer";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { MapVersion } from "@/lib/api/domains/map/types";
import { formatInZone } from "@/lib/format/date";
import { deleteMapVersionAction } from "../actions";
import { MapVersionList, VersionBadge, versionMeta } from "./MapVersionList";
import { OpenPdfButton } from "./MapScreen";
import { PublishMapDialog } from "./PublishMapDialog";
import { UploadMapDialog } from "./UploadMapDialog";
import { MetaLine } from "@/components/shared/display/MetaLine";

const OFFLINE = "You're offline. Connect to publish the map.";

function viewerMap(v: MapVersion, timeZone: string) {
  const date = formatInZone(v.publishedAt ?? v.createdAt, "date", timeZone);
  return {
    imageUrl: v.previewImageUrl,
    width: v.width ?? 640,
    height: v.height ?? 400,
    versionDate: v.publishedAt ?? v.createdAt,
    title: `${v.label}, version of ${date}`,
  };
}

export function AdminMapScreen({
  campId,
  base,
  timeZone,
  versions,
}: {
  campId: string;
  base: string;
  timeZone: string;
  versions: MapVersion[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const current = versions.find((v) => v.status === "published");
  const preview = versions.find((v) => v.id === previewId) ?? null;
  const processing = versions.some((v) => v.status === "processing");

  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [processing, router]);

  const uploadButton = (
    <Button className="min-h-11" onClick={() => setUploadOpen(true)} disabled={!online} title={online ? undefined : OFFLINE}>
      <UploadIcon aria-hidden />
      Upload new version
    </Button>
  );

  const deleteDraft = async (v: MapVersion) => {
    const out = await deleteMapVersionAction({ campId, versionId: v.id });
    if (!out.ok) {
      toast.add({ title: "The draft wasn't deleted", description: out.problem.detail, type: "error" });
      return false;
    }
    toast.add({ title: "Draft deleted", type: "success" });
    setPreviewId(null);
    router.refresh();
  };

  return (
    <>
      <PageHeader
        title="Camp map"
        description="Upload, preview and publish the camp map. Every version is kept."
        breadcrumbs={[{ label: "Camp admin", href: `${base}/admin` }, { label: "Camp map" }]}
        actions={uploadButton}
      />
      {!online ? <p className="mb-4 text-sm text-muted-foreground">{OFFLINE}</p> : null}
      {versions.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title="Your camp map shows here"
          description="No map has been uploaded yet. Upload a PDF or image so residents can find their way."
          action={uploadButton}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            {current ? (
              <SectionCard title="Current map">
                <div className="space-y-3">
                  <MapViewer key={current.id} map={viewerMap(current, timeZone)} timeZone={timeZone} />
                  <p className="text-sm">
                    <MetaLine>
                      <span className="font-medium">{current.label}</span>
                      <span className="text-muted-foreground">
                        Published {formatInZone(current.publishedAt ?? current.createdAt, "date", timeZone)}
                        {current.publishedBy ? ` by ${current.publishedBy.name}` : ""}
                      </span>
                    </MetaLine>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink variant="outline" className="min-h-11" href={`${base}/map`}>
                      Open as residents see it
                    </ButtonLink>
                    {current.fileType === "pdf" ? <OpenPdfButton href={current.url} online={online} /> : null}
                  </div>
                </div>
              </SectionCard>
            ) : (
              <SectionCard title="Current map">
                <EmptyState
                  icon={MapIcon}
                  title="No published map"
                  description="Residents see no map until you publish a version. Preview a version below to publish it."
                />
              </SectionCard>
            )}
          </div>
          <SectionCard title="Versions">
            <MapVersionList versions={versions} timeZone={timeZone} onSelect={setPreviewId} />
          </SectionCard>
        </div>
      )}

      <UploadMapDialog campId={campId} open={uploadOpen} onOpenChange={setUploadOpen} />

      {preview ? (
        <ResponsiveDialog
          open={previewId !== null && !publishOpen}
          onOpenChange={(o) => !o && setPreviewId(null)}
          title={preview.label}
          description={versionMeta(preview, timeZone)}
          footer={
            <>
              {preview.status === "draft" ? (
                <ConfirmDialog
                  tone="destructive"
                  title="Delete this draft?"
                  description={`"${preview.label}" will be removed. Published and earlier published versions are kept.`}
                  confirmLabel="Delete draft"
                  onConfirm={() => deleteDraft(preview)}
                  trigger={
                    <Button variant="outline" className="min-h-11" disabled={!online}>
                      <Trash2Icon aria-hidden />
                      Delete draft
                    </Button>
                  }
                />
              ) : null}
              {preview.status === "draft" || preview.status === "superseded" ? (
                <Button className="min-h-11" disabled={!online} onClick={() => setPublishOpen(true)}>
                  Publish this version
                </Button>
              ) : null}
            </>
          }
        >
          <div className="space-y-3">
            <VersionBadge status={preview.status} />
            {preview.status === "processing" ? (
              <p className="text-sm text-muted-foreground">
                This version is still being processed. The preview shows once the checks finish.
              </p>
            ) : (
              <MapViewer key={preview.id} map={viewerMap(preview, timeZone)} timeZone={timeZone} />
            )}
            {preview.fileType === "pdf" && preview.status !== "processing" ? <OpenPdfButton href={preview.url} online={online} /> : null}
            {preview.notes ? <p className="text-sm">{preview.notes}</p> : null}
            {!online ? <p className="text-sm text-muted-foreground">{OFFLINE}</p> : null}
          </div>
        </ResponsiveDialog>
      ) : null}

      {preview && (preview.status === "draft" || preview.status === "superseded") ? (
        <PublishMapDialog
          campId={campId}
          version={preview}
          open={publishOpen}
          onOpenChange={setPublishOpen}
          onPublished={() => {
            setPreviewId(null);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
