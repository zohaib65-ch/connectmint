"use client";

// Camp map image viewer (docs/screens.md MAP-01 "Viewer behaviour"): fit on open, zoom 50%–800% of fit in 1.25×
// steps, pinch and Ctrl/⌘ + wheel (a plain wheel is never captured), double-tap or double-click zooms 2× at the
// point, drag to pan clamped at the image edges, keyboard (+ = - 0, arrows, Shift for big steps, F, Esc) and full
// screen (Fullscreen API, Dialog fallback). Pointer Events and a CSS transform, no library.

import Image from "next/image";
import { ExpandIcon, MinimizeIcon, ScanIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatInZone } from "@/lib/format/date";
import { IconAction } from "./IconAction";

export type CampMap = { imageUrl: string; width: number; height: number; versionDate: string; pdfUrl?: string; title: string };

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 8;
export const ZOOM_STEP = 1.25;
const PAN_STEP = 48;
const PAN_STEP_BIG = 192;
const DOUBLE_TAP_MS = 300;

type View = { scale: number; x: number; y: number };
type Size = { w: number; h: number };

const clampScale = (s: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));

/** Size of the image when fitted inside the box (scale 1). */
function fitted(box: Size, image: Size): Size {
  if (!box.w || !box.h || !image.w || !image.h) return { w: box.w, h: box.h };
  const ratio = Math.min(box.w / image.w, box.h / image.h);
  return { w: image.w * ratio, h: image.h * ratio };
}

/** Keeps the image edges from moving past the viewer edges; a smaller-than-viewer image stays centred. */
export function clampView(view: View, box: Size, image: Size): View {
  const fit = fitted(box, image);
  const maxX = Math.max(0, (fit.w * view.scale - box.w) / 2);
  const maxY = Math.max(0, (fit.h * view.scale - box.h) / 2);
  return { scale: view.scale, x: Math.min(maxX, Math.max(-maxX, view.x)), y: Math.min(maxY, Math.max(-maxY, view.y)) };
}

/** Zoom by `factor` keeping the point (relative to the viewer centre) under the pointer. */
export function zoomAt(view: View, factor: number, point: { x: number; y: number }, box: Size, image: Size): View {
  const scale = clampScale(view.scale * factor);
  const k = scale / view.scale;
  return clampView({ scale, x: point.x - (point.x - view.x) * k, y: point.y - (point.y - view.y) * k }, box, image);
}

function useViewer(image: Size) {
  const surface = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Size>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const local = useCallback((clientX: number, clientY: number) => {
    const r = surface.current?.getBoundingClientRect();
    return r ? { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 } : { x: 0, y: 0 };
  }, []);

  const zoomBy = useCallback(
    (factor: number, point = { x: 0, y: 0 }) => setView((v) => zoomAt(v, factor, point, box, image)),
    [box, image],
  );
  const fit = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), []);
  const pan = useCallback(
    (dx: number, dy: number) => setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }, box, image)),
    [box, image],
  );

  // Ctrl/⌘ + wheel and trackpad pinch (which browsers report as ctrl + wheel). A plain wheel scrolls the page.
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const point = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
      setView((v) => zoomAt(v, Math.exp(-e.deltaY * 0.01), point, box, image));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [box, image]);

  const toggleDouble = (point: { x: number; y: number }) =>
    setView((v) => (v.scale >= MAX_ZOOM ? { scale: 1, x: 0, y: 0 } : zoomAt(v, 2, point, box, image)));

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const prev = pointers.current.get(e.pointerId);
      if (!prev) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...pointers.current.values()];
      if (pts.length >= 2 && pts[0] && pts[1]) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mid = local((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
        if (pinch.current) {
          const factor = dist / pinch.current;
          setView((v) => zoomAt(v, factor, mid, box, image));
        }
        pinch.current = dist;
        return;
      }
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      setView((v) => (v.scale <= 1 ? v : clampView({ ...v, x: v.x + dx, y: v.y + dy }, box, image)));
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinch.current = null;
      if (e.pointerType !== "touch" || e.type !== "pointerup") return;
      const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      const last = lastTap.current;
      if (last && tap.t - last.t < DOUBLE_TAP_MS && Math.hypot(tap.x - last.x, tap.y - last.y) < 24) {
        toggleDouble(local(tap.x, tap.y));
        lastTap.current = null;
      } else {
        lastTap.current = tap;
      }
    },
    onDoubleClick: (e: MouseEvent<HTMLDivElement>) => toggleDouble(local(e.clientX, e.clientY)),
  };

  // Clamped at render too, so a resize (rotation, full screen) never leaves the image off screen.
  return { surface, view: clampView(view, box, image), zoomBy, fit, pan, handlers };
}

function Viewport({
  map,
  dateText,
  className,
  isFull,
  onToggleFull,
}: {
  map: CampMap;
  dateText: string;
  className: string;
  isFull: boolean;
  onToggleFull: () => void;
}) {
  const [image] = useState<Size>(() => ({ w: map.width, h: map.height }));
  const { surface, view, zoomBy, fit, pan, handlers } = useViewer(image);
  const percent = Math.round(view.scale * 100);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? PAN_STEP_BIG : PAN_STEP;
    const keys: Record<string, () => void> = {
      "+": () => zoomBy(ZOOM_STEP),
      "=": () => zoomBy(ZOOM_STEP),
      "-": () => zoomBy(1 / ZOOM_STEP),
      _: () => zoomBy(1 / ZOOM_STEP),
      "0": fit,
      // Arrow keys move the view: the image moves the opposite way.
      ArrowLeft: () => pan(step, 0),
      ArrowRight: () => pan(-step, 0),
      ArrowUp: () => pan(0, step),
      ArrowDown: () => pan(0, -step),
      f: onToggleFull,
      F: onToggleFull,
    };
    const run = keys[e.key];
    if (!run || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    run();
  };

  return (
    <div className="relative">
      <div
        ref={surface}
        {...handlers}
        onPointerCancel={handlers.onPointerUp}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="img"
        aria-label={`${map.title}. Use plus and minus to zoom and arrow keys to move.`}
        className={`${className} touch-none overflow-hidden bg-muted outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
          view.scale > 1 ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        <div
          className="flex size-full items-center justify-center motion-safe:transition-transform motion-safe:duration-75"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          <Image
            src={map.imageUrl}
            alt=""
            width={map.width}
            height={map.height}
            unoptimized
            draggable={false}
            className="max-h-full max-w-full object-contain select-none"
          />
        </div>
      </div>
      <div className="absolute right-4 bottom-4 flex items-center gap-1 rounded-control bg-card p-1 shadow-[var(--shadow-popover)]">
        <IconAction
          label={view.scale <= MIN_ZOOM ? "Minimum zoom" : "Zoom out"}
          onClick={() => zoomBy(1 / ZOOM_STEP)}
          disabled={view.scale <= MIN_ZOOM}
        >
          <ZoomOutIcon aria-hidden />
        </IconAction>
        <span className="tabular w-12 text-center text-sm max-[389px]:hidden" aria-hidden>
          {percent}%
        </span>
        <IconAction
          label={view.scale >= MAX_ZOOM ? "Maximum zoom" : "Zoom in"}
          onClick={() => zoomBy(ZOOM_STEP)}
          disabled={view.scale >= MAX_ZOOM}
        >
          <ZoomInIcon aria-hidden />
        </IconAction>
        <IconAction label="Fit to screen" onClick={fit} disabled={view.scale === 1 && view.x === 0 && view.y === 0}>
          <ScanIcon aria-hidden />
        </IconAction>
        <IconAction label={isFull ? "Exit full screen" : "Full screen"} onClick={onToggleFull}>
          {isFull ? <MinimizeIcon aria-hidden /> : <ExpandIcon aria-hidden />}
        </IconAction>
      </div>
      <p aria-live="polite" className="sr-only">
        Zoom {percent} percent. Version of {dateText}.
      </p>
    </div>
  );
}

export function MapViewer({ map, timeZone }: { map: CampMap; timeZone: string }) {
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const dateText = formatInZone(map.versionDate, "date", timeZone);

  useEffect(() => {
    const onChange = () => {
      const full = document.fullscreenElement === container.current;
      setIsFull(full);
      if (!full) trigger.current?.focus();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const openFull = async () => {
    trigger.current = document.activeElement as HTMLElement | null;
    const el = container.current;
    if (el && document.fullscreenEnabled && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        // fall through to the dialog (iOS Safari)
      }
    }
    setDialogOpen(true);
  };
  const toggleFull = () => {
    if (isFull) void document.exitFullscreen();
    else if (dialogOpen) setDialogOpen(false);
    else void openFull();
  };

  return (
    <section aria-labelledby="map-title" className="rounded-card border bg-card shadow-card">
      <div ref={container} className={isFull ? "flex h-screen flex-col bg-card pt-[env(safe-area-inset-top)]" : "bg-card"}>
        <div className="flex flex-wrap items-center gap-2 p-4">
          <div className="min-w-0 flex-1">
            <h2 id="map-title" className="text-base">
              {map.title}
            </h2>
            <p className="text-sm text-muted-foreground">Version of {dateText}</p>
          </div>
        </div>
        <Viewport
          map={map}
          dateText={dateText}
          isFull={isFull}
          onToggleFull={toggleFull}
          className={isFull ? "h-[calc(100dvh-5rem)] w-full" : "aspect-[4/3] max-h-[70vh] min-h-80 w-full rounded-b-card"}
        />
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) trigger.current?.focus();
        }}
      >
        <DialogContent className="h-[100dvh] max-w-[100vw] rounded-none p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:max-w-[100vw]">
          <DialogTitle>{map.title}</DialogTitle>
          <p className="-mt-2 text-sm text-muted-foreground">Version of {dateText}</p>
          <Viewport
            map={map}
            dateText={dateText}
            isFull
            onToggleFull={() => setDialogOpen(false)}
            className="h-[calc(100dvh-7rem)] w-full rounded-card"
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}
