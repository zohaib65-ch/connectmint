"use client";

// MAP-01 client island: the shared MapViewer plus the PDF and page controls, offline and decode states.

import { ChevronLeftIcon, ChevronRightIcon, CloudOffIcon, DownloadIcon, FileTextIcon, HistoryIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MapViewer } from "@/components/shared/media/MapViewer";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import type { CampMap } from "@/lib/api/domains/map/types";
import { cacheMapImages } from "@/lib/offline/map-cache";
import { formatVersionDate } from "../schemas";
import { MapUpdateWatcher } from "./MapUpdateWatcher";

export function pageImageUrl(map: Pick<CampMap, "type" | "imageUrl" | "previewImageUrl" | "pagePreviewUrls">, page: number) {
  if (map.type === "image") return map.imageUrl ?? "";
  const listed = map.pagePreviewUrls?.[page - 1];
  if (listed) return listed;
  const first = map.previewImageUrl ?? "";
  return page === 1 ? first : `${first}${first.includes("?") ? "&" : "?"}page=${page}`;
}

/** Preloads the image so we can show "Loading map" until it decodes, and the decode error if it fails. */
function useDecoded(url: string) {
  const [state, setState] = useState<{ url: string; status: "loading" | "ready" | "failed" }>({ url, status: "loading" });
  useEffect(() => {
    if (!url) return;
    let live = true;
    const img = new window.Image();
    img.onload = () => live && setState({ url, status: "ready" });
    img.onerror = () => live && setState({ url, status: "failed" });
    img.src = url;
    return () => {
      live = false;
    };
  }, [url]);
  return state.url === url ? state.status : "loading";
}

export function OpenPdfButton({ href, online }: { href: string; online: boolean }) {
  if (online)
    return (
      <ButtonLink variant="outline" className="min-h-11" href={href} target="_blank" rel="noopener">
        <FileTextIcon aria-hidden />
        Open PDF
      </ButtonLink>
    );
  return (
    <div className="flex flex-col gap-1">
      <Button variant="outline" className="min-h-11" disabled aria-describedby="open-pdf-offline">
        <FileTextIcon aria-hidden />
        Open PDF
      </Button>
      <p id="open-pdf-offline" className="text-[13px] text-muted-foreground">
        You&apos;re offline. Connect to open the PDF.
      </p>
    </div>
  );
}

export function MapScreen({
  campId,
  map,
  timeZone,
  manageHref,
  backHref,
}: {
  campId: string;
  map: CampMap;
  timeZone: string;
  manageHref?: string;
  backHref: string;
}) {
  const online = useOnline();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const date = formatVersionDate(map.versionDate);
  const pdf = map.type === "pdf";
  const pages = pdf ? Math.max(1, map.pageCount) : 1;
  const processing = pdf && map.previewStatus !== "ready";
  const url = processing ? "" : pageImageUrl(map, page);
  const status = useDecoded(url);

  // Business rule 11: keep the published map image(s) on this device once they have loaded online.
  useEffect(() => {
    if (status !== "ready" || !navigator.onLine || processing) return;
    cacheMapImages(Array.from({ length: pages }, (_, i) => pageImageUrl(map, i + 1)));
  }, [status, processing, pages, map]);

  const download = online ? (
    <ButtonLink variant="outline" size="sm" className="min-h-9" href={map.fileUrl} target="_blank" rel="noopener" download>
      <DownloadIcon aria-hidden />
      Download
    </ButtonLink>
  ) : (
    <Tooltip>
      <TooltipTrigger render={<Button variant="outline" size="sm" className="min-h-9" disabled aria-label="Download (offline)" />}>
        <DownloadIcon aria-hidden />
        Download
      </TooltipTrigger>
      <TooltipContent>You&apos;re offline. Connect to download the map.</TooltipContent>
    </Tooltip>
  );

  // Version card: beside the title on desktop (PageHeader actions), a row under it on mobile.
  const actions = (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-card border bg-card px-4 py-2.5 shadow-card sm:w-auto">
      <div className="min-w-0 text-sm">
        <p className="font-medium">Version of {date}</p>
        <p className="text-muted-foreground">Updated by {map.updatedBy ?? "Camp office"}</p>
      </div>
      <div className="ml-auto flex items-center gap-2">
        {download}
        {manageHref ? (
          <ButtonLink variant="link" size="sm" className="min-h-9 px-1" href={manageHref}>
            <HistoryIcon aria-hidden />
            Previous versions
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Camp map"
        description={`Version of ${date}`}
        breadcrumbs={[{ label: "Home", href: backHref }, { label: "Camp map" }]}
        actions={actions}
      />
      <MapUpdateWatcher campId={campId} versionId={map.versionId} previewStatus={map.previewStatus} />
      {!online ? (
        <Badge variant="secondary" className="mb-3">
          Saved copy
        </Badge>
      ) : null}
      {processing ? (
        <div className="rounded-card border bg-card p-6 text-sm shadow-card">The map preview is still being prepared. You can open the PDF now.</div>
      ) : status === "failed" && !online ? (
        <EmptyState
          icon={CloudOffIcon}
          title="The map isn't saved on this device yet"
          description="Open the map once while you're online to keep a copy for offline use."
        />
      ) : status === "failed" ? (
        <ErrorState
          title="This map image couldn't be displayed"
          description={pdf ? "Try again later, or open the PDF." : "Try again later."}
          onRetry={() => router.refresh()}
        />
      ) : status === "loading" ? (
        <div role="status" className="-mx-4 flex h-[calc(100dvh-15rem)] min-h-96 items-center justify-center gap-2 border-y bg-card text-sm sm:mx-0 sm:rounded-2xl sm:border lg:h-[calc(100dvh-13rem)]">
          <Spinner />
          Loading map
        </div>
      ) : (
        <MapViewer
          key={url}
          fill
          timeZone={timeZone}
          map={{
            imageUrl: url,
            width: map.width ?? 640,
            height: map.height ?? 400,
            versionDate: map.versionDate,
            title: `Camp map, version of ${date}`,
          }}
        />
      )}
      {pages > 1 && !processing ? (
        <nav aria-label="Map pages" className="mt-3 flex items-center justify-center gap-2">
          <Button variant="outline" className="min-h-11" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeftIcon aria-hidden />
            Previous page
          </Button>
          <span className="tabular text-sm" aria-live="polite">
            Page {page} of {pages}
          </span>
          <Button variant="outline" className="min-h-11" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next page
            <ChevronRightIcon aria-hidden />
          </Button>
        </nav>
      ) : null}
      {map.legend?.length ? (
        <ul aria-label="Map key" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {map.legend.map((item) => (
            <li key={item.label} className="flex items-center gap-2">
              <span aria-hidden className="size-3.5 rounded-sm border border-control-border/50" style={{ background: item.color }} />
              {item.label}
            </li>
          ))}
        </ul>
      ) : null}
      {map.description ? (
        <section aria-labelledby="about-map" className="mt-4 space-y-1">
          <h2 id="about-map" className="text-base">
            About this map
          </h2>
          <p className="text-sm text-muted-foreground">{map.description}</p>
        </section>
      ) : null}
    </>
  );
}
