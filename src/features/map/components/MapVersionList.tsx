"use client";

import { FileTextIcon, ImageIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import type { StatusKey } from "@/components/shared/display/status";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { MapVersion, MapVersionStatus } from "@/lib/api/domains/map/types";
import { formatInZone } from "@/lib/format/date";

// The catalogue has no Processing or Superseded keys; map them to keys with the same tone and override the label.
const badge: Record<MapVersionStatus, { status: StatusKey; label: string }> = {
  processing: { status: "scheduled", label: "Processing" },
  draft: { status: "draft", label: "Draft" },
  published: { status: "published", label: "Published" },
  superseded: { status: "archived", label: "Superseded" },
};

export function VersionBadge({ status }: { status: MapVersionStatus }) {
  return <StatusBadge size="sm" {...badge[status]} />;
}

export function versionMeta(v: MapVersion, timeZone: string) {
  const type = v.fileType === "pdf" ? `PDF${v.pageCount ? `, ${v.pageCount} ${v.pageCount === 1 ? "page" : "pages"}` : ""}` : "Image";
  return `${type} · Uploaded by ${v.uploadedBy.name}, ${formatInZone(v.createdAt, "date", timeZone)}`;
}

export function MapVersionList({
  versions,
  timeZone,
  onSelect,
}: {
  versions: MapVersion[];
  timeZone: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ItemGroup className="gap-2">
      {versions.map((v) => (
        <Item key={v.id} variant="outline" className="flex-nowrap">
          <ItemMedia variant="icon">{v.fileType === "pdf" ? <FileTextIcon aria-hidden /> : <ImageIcon aria-hidden />}</ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="flex flex-wrap items-center gap-2">
              <span className="break-words">{v.label}</span>
              <VersionBadge status={v.status} />
            </ItemTitle>
            <ItemDescription>{versionMeta(v, timeZone)}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button variant="outline" className="min-h-11" onClick={() => onSelect(v.id)}>
              Preview<span className="sr-only"> {v.label}</span>
            </Button>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}
