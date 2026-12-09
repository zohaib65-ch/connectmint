"use client";

// Camp map image viewer (docs/screens.md MAP-01 "Viewer behaviour"): fit on open, zoom 50%–800% of fit in 1.25×
// steps, pinch and Ctrl/⌘ + wheel (a plain wheel is never captured), double-tap or double-click zooms 2× at the
// point, drag to pan clamped at the image edges, keyboard (+ = - 0, arrows, Shift for big steps, F, Esc) and full
// screen (Fullscreen API, Dialog fallback). The map is a white sheet on a dotted lavender ground; one floating
// ButtonGroup toolbar sits at the bottom centre. Pointer Events and a CSS transform, no library.

import Image from "next/image";
import { ExpandIcon, MinimizeIcon, ScanIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/ui/button-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatInZone } from "@/lib/format/date";

export type CampMap = { imageUrl: string; width: number; height: number; versionDate: string; pdfUrl?: string; title: string };

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 8;
export const ZOOM_STEP = 1.25;
/** The map opens at this zoom (relative to Fit to screen). */
export const DEFAULT_ZOOM = 0.5;
const PAN_STEP = 48;
const PAN_STEP_BIG = 192;
const DOUBLE_TAP_MS = 300;

type View = { scale: number; x: number; y: number };
type Size = { w: number; h: number };

const clampScale = (s: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));

/** Size of the image when fitted inside the box (scale 1). */
/** Breathing room around the fitted map sheet (px per side). */
export const FIT_PADDING = 24;

function fitted(box: Size, image: Size): Size {
  if (!box.w || !box.h || !image.w || !image.h) return { w: box.w, h: box.h };
  const pad = Math.min(FIT_PADDING, box.w / 10, box.h / 10);
  const ratio = Math.min((box.w - pad * 2) / image.w, (box.h - pad * 2) / image.h);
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
  const [view, setView] = useState<View>({ scale: DEFAULT_ZOOM, x: 0, y: 0 });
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
  const setZoom = useCallback((scale: number) => setView((v) => zoomAt(v, scale / v.scale, { x: 0, y: 0 }, box, image)), [box, image]);
  return { surface, view: clampView(view, box, image), sheet: fitted(box, image), zoomBy, setZoom, fit, pan, handlers };
}

const ZOOM_PRESETS = [0.5, 1, 2, 4, 8];

/** Lavender hover, purple icon: the shared look for every toolbar control. */
const toolClass = "size-10 rounded-full border-0 bg-transparent shadow-none hover:bg-secondary hover:text-primary";

function Tool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant="ghost" size="icon" className={toolClass} aria-label={label} onClick={onClick} disabled={disabled} />}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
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
  const { surface, view, sheet, zoomBy, setZoom, fit, pan, handlers } = useViewer(image);
  const percent = Math.round(view.scale * 100);
  const isFitted = view.scale === 1 && view.x === 0 && view.y === 0;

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
    <div className={`relative overflow-hidden ${className}`}>
      <div
        ref={surface}
        {...handlers}
        onPointerCancel={handlers.onPointerUp}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="img"
        aria-label={`${map.title}. Use plus and minus to zoom and arrow keys to move.`}
        className={`size-full touch-none overflow-hidden bg-accent bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset ${
          view.scale > 1 ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        <div
          className="flex size-full items-center justify-center motion-safe:transition-transform motion-safe:duration-75"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          <div className="relative shrink-0 overflow-hidden rounded-control bg-card shadow-popover" style={{ width: sheet.w, height: sheet.h }}>
            <Image
              src={map.imageUrl}
              alt=""
              fill
              sizes="100vw"
              unoptimized
              loading="eager"
              draggable={false}
              className="object-contain select-none"
            />
          </div>
        </div>
      </div>
      <ButtonGroup
        aria-label="Map controls"
        className="absolute inset-x-0 bottom-4 mx-auto items-center gap-0.5 rounded-full border bg-card p-1 shadow-popover"
      >
        <Tool label={view.scale <= MIN_ZOOM ? "Minimum zoom" : "Zoom out"} onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={view.scale <= MIN_ZOOM}>
          <ZoomOutIcon aria-hidden />
        </Tool>
        <Select
          value={ZOOM_PRESETS.includes(view.scale) ? String(view.scale) : null}
          onValueChange={(v) => v && setZoom(Number(v))}
          items={ZOOM_PRESETS.map((z) => ({ value: String(z), label: `${z * 100}%` }))}
        >
          <Tooltip>
            <TooltipTrigger
              render={
                <SelectTrigger
                  aria-label={`Zoom level, ${percent} percent`}
                  className="tabular h-10 w-[4.75rem] justify-center rounded-full border-0 bg-transparent px-2 hover:bg-secondary hover:text-primary"
                />
              }
            >
              <SelectValue>{() => `${percent}%`}</SelectValue>
            </TooltipTrigger>
            <TooltipContent>Zoom level</TooltipContent>
          </Tooltip>
          <SelectContent>
            {ZOOM_PRESETS.map((z) => (
              <SelectItem key={z} value={String(z)}>
                {z * 100}%
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Tool label={view.scale >= MAX_ZOOM ? "Maximum zoom" : "Zoom in"} onClick={() => zoomBy(ZOOM_STEP)} disabled={view.scale >= MAX_ZOOM}>
          <ZoomInIcon aria-hidden />
        </Tool>
        <ButtonGroupSeparator className="mx-1 h-6 self-center" />
        <Tooltip>
          <TooltipTrigger
            render={
              <Toggle
                aria-label="Fit to screen"
                pressed={isFitted}
                onPressedChange={() => fit()}
                className={`${toolClass} aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground`}
              />
            }
          >
            <ScanIcon aria-hidden />
          </TooltipTrigger>
          <TooltipContent>{isFitted ? "Fitted to screen" : "Fit to screen"}</TooltipContent>
        </Tooltip>
        <Tool label={isFull ? "Exit full screen" : "Full screen"} onClick={onToggleFull}>
          {isFull ? <MinimizeIcon aria-hidden /> : <ExpandIcon aria-hidden />}
        </Tool>
      </ButtonGroup>
      <p aria-live="polite" className="sr-only">
        Zoom {percent} percent. Version of {dateText}.
      </p>
    </div>
  );
}

export function MapViewer({ map, timeZone, fill = false }: { map: CampMap; timeZone: string; fill?: boolean }) {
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

  // One surface: a single rounded, overflow-hidden container (no nested card, so no corner slivers).
  // `fill` (MAP-01) takes the rest of the screen height; on mobile it runs edge to edge.
  const size = fill
    ? "-mx-4 h-[calc(100dvh-15rem)] min-h-96 border-y sm:mx-0 sm:rounded-2xl sm:border lg:h-[calc(100dvh-13rem)]"
    : "aspect-[4/3] max-h-[60vh] min-h-72 w-full rounded-2xl border";

  return (
    <section aria-labelledby="map-title">
      <h2 id="map-title" className="sr-only">
        {map.title}
      </h2>
      <div ref={container} className={isFull ? "h-dvh bg-card" : `overflow-hidden bg-card ${size}`}>
        <Viewport
          map={map}
          dateText={dateText}
          isFull={isFull}
          onToggleFull={toggleFull}
          className={isFull ? "h-dvh w-full pb-[env(safe-area-inset-bottom)]" : "size-full"}
        />
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) trigger.current?.focus();
        }}
      >
        <DialogContent className="h-dvh max-w-[100vw] gap-0 rounded-none p-0 sm:max-w-[100vw]">
          <DialogTitle className="sr-only">{map.title}</DialogTitle>
          <Viewport map={map} dateText={dateText} isFull onToggleFull={() => setDialogOpen(false)} className="h-dvh w-full" />
        </DialogContent>
      </Dialog>
    </section>
  );
}
