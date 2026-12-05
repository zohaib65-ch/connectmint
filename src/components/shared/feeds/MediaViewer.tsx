"use client";

import { useRef } from "react";
import Image from "next/image";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { MediaItem } from "./types";

export type MediaViewerProps = {
  items: MediaItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  index: number;
  onIndexChange: (index: number) => void;
  downloadable?: boolean;
};

export function MediaViewer({ items, open, onOpenChange, index, onIndexChange, downloadable }: MediaViewerProps) {
  const touchX = useRef<number | null>(null);
  const item = items[index];
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;
  const go = (delta: number) => {
    const next = index + delta;
    if (next >= 0 && next < items.length) onIndexChange(next);
  };
  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // eslint-disable-next-line no-restricted-syntax -- neutral black backdrop so photos are not tinted
        className="flex h-dvh max-w-none flex-col gap-3 rounded-none bg-black p-4 text-primary-foreground sm:max-w-none"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") go(-1);
          if (event.key === "ArrowRight") go(1);
        }}
        onTouchStart={(event) => {
          touchX.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(event) => {
          const start = touchX.current;
          const end = event.changedTouches[0]?.clientX;
          touchX.current = null;
          if (start == null || end == null || Math.abs(end - start) < 50) return;
          go(end < start ? 1 : -1);
        }}
      >
        <DialogTitle className="sr-only">Media viewer</DialogTitle>
        <DialogDescription className="tabular text-sm text-primary-foreground/80" aria-live="polite">
          {index + 1} of {items.length}
        </DialogDescription>
        <div className="relative min-h-0 flex-1">
          {item.kind === "image" ? (
            <Image src={item.src} alt={item.alt} fill unoptimized sizes="100vw" className="object-contain" />
          ) : (
            <video key={item.id} src={item.src} controls aria-label={item.alt} className="size-full object-contain" />
          )}
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button variant="secondary" size="icon" className="size-11" aria-label="Previous" onClick={() => go(-1)} disabled={!hasPrev}>
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button variant="secondary" size="icon" className="size-11" aria-label="Next" onClick={() => go(1)} disabled={!hasNext}>
            <ChevronRightIcon aria-hidden />
          </Button>
          {downloadable ? (
            <a
              href={item.downloadUrl ?? item.src}
              download
              className="inline-flex h-11 items-center gap-1.5 rounded-control px-3 text-sm underline-offset-4 hover:underline"
            >
              <DownloadIcon aria-hidden className="size-4" />
              Download
            </a>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
