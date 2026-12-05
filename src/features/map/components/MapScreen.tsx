"use client";

// MAP-01 client island: the shared MapViewer plus the PDF and page controls, offline and decode states.

import { ChevronLeftIcon, ChevronRightIcon, CloudOffIcon, FileTextIcon, SettingsIcon } from "lucide-react";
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

  const actions = (
    <>
      {pdf ? <OpenPdfButton href={map.fileUrl} online={online} /> : null}
      {manageHref ? (
        online ? (
          <ButtonLink variant="outline" className="min-h-11" href={manageHref}>
            <SettingsIcon aria-hidden />
            Manage map
          </ButtonLink>
        ) : (
          <Button variant="outline" className="min-h-11" disabled title="You're offline. Connect to manage the map.">
            <SettingsIcon aria-hidden />
            Manage map
          </Button>
        )
      ) : null}
    </>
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
        <div role="status" className="flex min-h-80 items-center justify-center gap-2 rounded-card border bg-muted text-sm">
          <Spinner />
          Loading map
        </div>
      ) : (
        <MapViewer
          key={url}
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
