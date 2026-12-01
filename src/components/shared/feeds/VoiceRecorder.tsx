"use client";

import { useEffect, useRef, useState } from "react";
import { MicIcon, MicOffIcon, SendIcon, SquareIcon, Trash2Icon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type VoiceRecorderState = "idle" | "recording" | "recorded" | "denied" | "unsupported";

export type VoiceRecorderProps = {
  onSend: (audio: Blob, durationSeconds: number) => Promise<void>;
  onCancel?: () => void;
  maxSeconds?: number;
};

export function formatElapsed(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function VoiceRecorder({ onSend, onCancel, maxSeconds = 120 }: VoiceRecorderProps) {
  const [state, setState] = useState<VoiceRecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [audio, setAudio] = useState<{ blob: Blob; url: string } | null>(null);
  const [sending, setSending] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopTracks() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }

  useEffect(() => () => stopTracks(), []);
  useEffect(
    () => () => {
      if (audio) URL.revokeObjectURL(audio.url);
    },
    [audio],
  );

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function start() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("unsupported");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState("denied");
      return;
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream.current);
    rec.ondataavailable = (event) => chunks.push(event.data);
    rec.onstop = () => {
      stopTracks();
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      setAudio({ blob, url: URL.createObjectURL(blob) });
      setState("recorded");
    };
    recorder.current = rec;
    rec.start();
    setElapsed(0);
    setState("recording");
    timer.current = setInterval(() => {
      setElapsed((value) => {
        const next = value + 1;
        if (next >= maxSeconds) stop();
        return Math.min(next, maxSeconds);
      });
    }, 1000);
  }

  function discard() {
    setAudio(null);
    setElapsed(0);
    setState("idle");
  }

  async function send() {
    if (!audio) return;
    setSending(true);
    try {
      await onSend(audio.blob, elapsed);
      discard();
    } finally {
      setSending(false);
    }
  }

  if (state === "denied" || state === "unsupported") {
    return (
      <div className="flex flex-col gap-2 p-3">
        <Alert>
          <MicOffIcon aria-hidden />
          <AlertTitle>{state === "denied" ? "Microphone access is off" : "Voice notes aren't available here"}</AlertTitle>
          <AlertDescription>
            {state === "denied"
              ? "To record a voice note, allow microphone access for this site in your browser settings (usually the lock icon next to the address), then try again."
              : "This browser can't record audio. Try the latest Chrome, Safari or Firefox, or type your message instead."}
          </AlertDescription>
        </Alert>
        <div className="flex gap-2">
          {state === "denied" ? (
            <Button onClick={start} className="h-11">
              Try again
            </Button>
          ) : null}
          {onCancel ? (
            <Button variant="outline" className="h-11" onClick={onCancel}>
              Back to typing
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card p-3" data-state={state}>
      <span role="timer" aria-live="off" className="tabular min-w-20 text-sm">
        {formatElapsed(elapsed)} / {formatElapsed(maxSeconds)}
      </span>
      <span className="sr-only" aria-live="polite">
        {state === "recording" ? "Recording" : state === "recorded" ? "Recording stopped" : ""}
      </span>
      {state === "idle" ? (
        <Button className="h-11" onClick={start}>
          <MicIcon aria-hidden />
          Start recording
        </Button>
      ) : null}
      {state === "recording" ? (
        <Button variant="destructive" className="h-11" onClick={stop}>
          <SquareIcon aria-hidden />
          Stop recording
        </Button>
      ) : null}
      {state === "recorded" && audio ? (
        <>
          <audio controls src={audio.url} className="h-11 max-w-full" aria-label="Voice note preview" />
          <Button variant="outline" className="h-11" onClick={discard} disabled={sending}>
            <Trash2Icon aria-hidden />
            Discard
          </Button>
          <Button className="h-11" onClick={send} disabled={sending} aria-busy={sending}>
            {sending ? <Spinner aria-hidden /> : <SendIcon aria-hidden />}
            Send voice note
          </Button>
        </>
      ) : null}
      {onCancel && state !== "recording" ? (
        <Button variant="ghost" className="ms-auto h-11" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
    </div>
  );
}
