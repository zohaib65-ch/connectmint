"use client";

// Camera QR scanning with the native BarcodeDetector. Manual code entry is always available.

import { CameraOffIcon, ScanLineIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

type ScanState = "requesting" | "scanning" | "denied" | "unsupported";

const noopSubscribe = () => () => {};

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

export type QrScannerProps = { onResult: (text: string) => Promise<void>; manualLabel?: string };

function getDetector(): DetectorCtor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  return ctor && typeof navigator.mediaDevices?.getUserMedia === "function" ? ctor : null;
}

export function QrScanner({ onResult, manualLabel = "Enter the code" }: QrScannerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const busy = useRef(false);
  const onResultRef = useRef(onResult);
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => getDetector() !== null,
    () => true,
  );
  const [cameraState, setState] = useState<Exclude<ScanState, "unsupported">>("requesting");
  const state: ScanState = supported ? cameraState : "unsupported";
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    const Ctor = getDetector();
    if (!Ctor) return;
    let stream: MediaStream | null = null;
    let frame = 0;
    let cancelled = false;
    const detector = new Ctor({ formats: ["qr_code"] });

    const tick = async () => {
      const el = video.current;
      if (cancelled || !el) return;
      if (!busy.current && el.readyState >= 2) {
        try {
          const [hit] = await detector.detect(el);
          if (hit?.rawValue) {
            busy.current = true;
            await onResultRef.current(hit.rawValue).finally(() => {
              busy.current = false;
            });
          }
        } catch {
          // a frame that can't be read is skipped
        }
      }
      frame = window.setTimeout(tick, 250);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => undefined);
        }
        setState("scanning");
        void tick();
      })
      .catch(() => !cancelled && setState("denied"));

    return () => {
      cancelled = true;
      window.clearTimeout(frame);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) return setError("Enter the code to check in.");
    setError(null);
    setSubmitting(true);
    try {
      await onResult(value);
      setCode("");
    } catch {
      setError("That code didn't work. Check it and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {state === "requesting" || state === "scanning" ? (
        <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-card border bg-muted">
          <video ref={video} muted playsInline aria-label="Camera view" className="size-full object-cover" />
          {state === "requesting" ? (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Waiting for camera permission
            </div>
          ) : null}
          <p aria-live="polite" className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-card/90 p-2 text-sm">
            {state === "scanning" ? (
              <>
                <ScanLineIcon aria-hidden className="size-4" /> Point the camera at the QR code
              </>
            ) : null}
          </p>
        </div>
      ) : null}

      {state === "denied" ? (
        <Alert>
          <CameraOffIcon aria-hidden />
          <AlertTitle>Camera access is off</AlertTitle>
          <AlertDescription>
            To scan, allow camera access for this site in your browser settings, then reload the page. You can also type the code below.
          </AlertDescription>
        </Alert>
      ) : null}
      {state === "unsupported" ? (
        <Alert>
          <CameraOffIcon aria-hidden />
          <AlertTitle>Scanning isn&apos;t available on this device</AlertTitle>
          <AlertDescription>Type the code printed under the QR code instead.</AlertDescription>
        </Alert>
      ) : null}

      <form noValidate onSubmit={submit} className="flex flex-col gap-2">
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor="qr-manual-code">{manualLabel}</FieldLabel>
          <div className="flex gap-2">
            <Input placeholder="Enter the code"
              id="qr-manual-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              aria-invalid={Boolean(error)}
              className="min-h-11"
            />
            <Button type="submit" className="min-h-11" disabled={submitting}>
              {submitting ? <Spinner /> : null}
              Check in
            </Button>
          </div>
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
      </form>
    </div>
  );
}
