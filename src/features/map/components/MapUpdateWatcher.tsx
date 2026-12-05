"use client";

// MAP-01 real-time rule: refetch the map record when the tab regains focus (and every minute while visible, every
// 10 seconds while a PDF preview is still processing). A new version shows an inline Alert; a finished preview
// refreshes on its own.

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { currentMapAction } from "../actions";
import { formatVersionDate } from "../schemas";

export function MapUpdateWatcher({
  campId,
  versionId,
  previewStatus,
}: {
  campId: string;
  versionId: string | null;
  previewStatus?: string;
}) {
  const router = useRouter();
  const [newer, setNewer] = useState<string | null>(null);
  const processing = previewStatus !== undefined && previewStatus !== "ready";

  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const out = await currentMapAction({ campId }).catch(() => null);
      if (!live || !out?.ok) return;
      const current = out.data;
      if (!current) return;
      if (current.versionId !== versionId) setNewer(current.versionDate);
      else if (processing && current.previewStatus === "ready") router.refresh();
    };
    const onVisible = () => void check();
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(check, processing ? 10_000 : 60_000);
    return () => {
      live = false;
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [campId, versionId, processing, router]);

  if (!newer) return null;
  return (
    <Alert className="mb-4">
      <RefreshCwIcon aria-hidden />
      <AlertTitle>A newer map was published on {formatVersionDate(newer)}.</AlertTitle>
      <AlertDescription>Show it to see the current camp map.</AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setNewer(null);
            router.refresh();
          }}
        >
          Show new map
        </Button>
      </AlertAction>
    </Alert>
  );
}
