"use client";

// Camp map image with zoom, pan, reset and full screen. Fullscreen API first, Dialog as fallback.

import Image from "next/image";
import { ExpandIcon, FileTextIcon, RotateCcwIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatInZone } from "@/lib/format/date";
import { IconAction } from "./IconAction";

export type CampMap = { imageUrl: string; width: number; height: number; versionDate: string; pdfUrl?: string; title: string };

const MIN = 1;
const MAX = 5;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

function useZoomPan() {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);

  const zoomBy = useCallback((factor: number) => {
    setView((v) => {
      const scale = clamp(v.scale * factor);
      return scale === 1 ? { scale, x: 0, y: 0 } : { ...v, scale };
    });
  }, []);
  const reset = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), []);

  const handlers = {
    onWheel: (e: WheelEvent) => zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15),
    onPointerDown: (e: PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove: (e: PointerEvent) => {
      const prev = pointers.current.get(e.pointerId);
      if (!prev) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...pointers.current.values()];
      if (pts.length === 2 && pts[0] && pts[1]) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinch.current) zoomBy(dist / pinch.current);
        pinch.current = dist;
        return;
      }
      setView((v) => (v.scale === 1 ? v : { ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
    },
    onPointerUp: (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinch.current = null;
    },
  };
  return { view, zoomBy, reset, handlers };
}

function Viewport({ map, className }: { map: CampMap; className: string }) {
  const { view, zoomBy, reset, handlers } = useZoomPan();
  return (
    <div className="relative">
      <div
        {...handlers}
        onPointerCancel={handlers.onPointerUp}
        className={`${className} touch-none overflow-hidden bg-muted ${view.scale > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
        aria-label={`${map.title}. Use the zoom buttons, scroll or pinch to zoom, and drag to move around.`}
        role="img"
      >
        <div
          className="flex size-full items-center justify-center transition-transform duration-75"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          <Image
            src={map.imageUrl}
            alt=""
            width={map.width}
            height={map.height}
            unoptimized
            draggable={false}
            className="max-h-full w-auto object-contain select-none"
          />
        </div>
      </div>
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <IconAction label="Zoom in" onClick={() => zoomBy(1.4)} disabled={view.scale >= MAX}>
          <ZoomInIcon aria-hidden />
        </IconAction>
        <IconAction label="Zoom out" onClick={() => zoomBy(1 / 1.4)} disabled={view.scale <= MIN}>
          <ZoomOutIcon aria-hidden />
        </IconAction>
        <IconAction label="Reset zoom" onClick={reset} disabled={view.scale === 1}>
          <RotateCcwIcon aria-hidden />
        </IconAction>
      </div>
      <p aria-live="polite" className="sr-only">
        Zoom {Math.round(view.scale * 100)} percent
      </p>
    </div>
  );
}

export function MapViewer({ map, timeZone }: { map: CampMap; timeZone: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isFull, setIsFull] = useState(false);

  useEffect(() => {
    const onChange = () => setIsFull(document.fullscreenElement === container.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const openFull = async () => {
    const el = container.current;
    if (el && document.fullscreenEnabled && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        // fall through to the dialog
      }
    }
    setDialogOpen(true);
  };

  return (
    <section aria-labelledby="map-title" className="rounded-card border bg-card">
      <div className="flex flex-wrap items-center gap-2 p-4">
        <div className="min-w-0 flex-1">
          <h2 id="map-title" className="text-base">
            {map.title}
          </h2>
          <p className="text-sm text-muted-foreground">Map updated {formatInZone(map.versionDate, "date", timeZone)}</p>
        </div>
        {map.pdfUrl ? (
          <ButtonLink variant="outline" className="min-h-11" href={map.pdfUrl} target="_blank" rel="noopener">
            <FileTextIcon aria-hidden />
            Open PDF
          </ButtonLink>
        ) : null}
        <IconAction
          label={isFull ? "Exit full screen" : "Full screen"}
          onClick={() => (isFull ? void document.exitFullscreen() : void openFull())}
        >
          <ExpandIcon aria-hidden />
        </IconAction>
      </div>
      <div ref={container} className="bg-card">
        <Viewport map={map} className={isFull ? "h-screen" : "aspect-[4/3] max-h-[70vh] w-full rounded-b-card"} />
      </div>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="h-[90vh] max-w-[95vw] sm:max-w-[95vw]">
          <DialogTitle>{map.title}</DialogTitle>
          <Viewport map={map} className="h-[calc(90vh-6rem)] w-full rounded-card" />
        </DialogContent>
      </Dialog>
    </section>
  );
}
