"use client";

// Committee Secretary: transcribe a meeting. 1) choose the meeting, 2) consent gate (stored server-side before any
// upload starts), 3) record or upload, 4) transcribe and poll every 5 seconds. When ready, the transcript and a
// "Save draft minutes" confirmation arrive in the conversation.

import { useEffect, useState } from "react";
import { CircleCheckIcon } from "lucide-react";
import { FileDropzone } from "@/components/forms/FileDropzone";
import type { UploadedFile } from "@/components/forms/file-validation";
import { DateText } from "@/components/shared/display/DateText";
import { VoiceRecorder } from "@/components/shared/feeds/VoiceRecorder";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "@/components/ui/toast";
import type { AiConsent, Transcription, TranscriptionMeeting } from "@/lib/api/domains/ai/types";
import { makeUploader } from "@/lib/uploads/upload";
import {
  consentsAction,
  recordConsentAction,
  startTranscriptionAction,
  transcriptionAction,
  transcriptionMeetingsAction,
} from "../actions";
import { newKey } from "../hooks/use-agent-stream";

const AUDIO = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/wav", "audio/webm"];

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  timeZone: string;
  conversationId: string | null;
  onStarted: (conversationId: string) => void;
  onReady: () => void;
};

export function TranscribeMeetingDialog({ open, onOpenChange, campId, timeZone, conversationId, onStarted, onReady }: Props) {
  const [meetings, setMeetings] = useState<TranscriptionMeeting[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [meetingId, setMeetingId] = useState("");
  const [meetingError, setMeetingError] = useState<string | null>(null);
  const [consent, setConsent] = useState<AiConsent | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"upload" | "record">("upload");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [recordedId, setRecordedId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [job, setJob] = useState<Transcription | null>(null);

  useEffect(() => {
    if (!open || meetings) return;
    let cancelled = false;
    void transcriptionMeetingsAction({ campId }).then((r) => {
      if (cancelled) return;
      if (r.ok) setMeetings(r.data.items);
      else setLoadError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [open, meetings, campId]);

  // Poll the transcription every 5 seconds until it's ready or failed.
  useEffect(() => {
    if (!job || job.status === "ready" || job.status === "failed") return;
    const t = setTimeout(async () => {
      const r = await transcriptionAction({ campId, transcriptionId: job.id });
      if (r.ok) {
        setJob(r.data);
        if (r.data.status === "ready") onReady();
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [job, campId, onReady]);

  const meeting = meetings?.find((m) => m.meetingId === meetingId);
  const chooseMeeting = async (id: string) => {
    setMeetingId(id);
    setMeetingError(null);
    setConsent(null);
    setAgreed(false);
    const r = await consentsAction({ campId, meetingId: id });
    if (r.ok) setConsent(r.data.items[0] ?? null);
  };

  const recordConsent = async () => {
    if (!agreed) return setConsentError("Confirm that everyone agreed before you record or upload.");
    setBusy(true);
    const r = await recordConsentAction({ campId, meetingId, everyoneAgreed: true });
    setBusy(false);
    if (r.ok) setConsent(r.data);
    else if (r.problem.code === "duplicate") setConsent(r.problem.current as AiConsent);
    else setConsentError(r.problem.detail ?? "We couldn't record consent. Try again.");
  };

  const uploadId = mode === "upload" ? files.find((f) => f.status === "done")?.uploadId : recordedId;

  const transcribe = async () => {
    if (!meetingId) return setMeetingError("Choose the meeting to transcribe.");
    if (!consent) return setConsentError("Confirm that everyone agreed before you record or upload.");
    if (!uploadId) return setFileError(mode === "upload" ? "Upload the recording first." : "Record the meeting first.");
    setBusy(true);
    const r = await startTranscriptionAction({
      campId,
      meetingId,
      uploadId,
      consentId: consent.id,
      conversationId: conversationId ?? undefined,
      key: newKey(),
    });
    setBusy(false);
    if (!r.ok) {
      if (r.problem.code === "consent_required") {
        setConsent(null);
        setConsentError(r.problem.detail ?? "Confirm that everyone agreed before you record or upload.");
      } else setFileError(r.problem.detail ?? "We couldn't start the transcription. Try again.");
      return;
    }
    toast.add({ title: "Transcription started", type: "success" });
    setJob(r.data);
    if (r.data.conversationId) onStarted(r.data.conversationId);
  };

  const footer = job ? (
    <Button onClick={() => onOpenChange(false)}>{job.status === "ready" ? "Close" : "Close and keep working"}</Button>
  ) : (
    <>
      <Button variant="outline" onClick={() => onOpenChange(false)}>
        Cancel
      </Button>
      <Button onClick={() => void transcribe()} disabled={busy || !consent} aria-busy={busy}>
        {busy ? <Spinner aria-hidden /> : null}
        Transcribe
      </Button>
    </>
  );

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Transcribe a meeting"
      description="Connect AI drafts minutes from the recording. Nothing is saved until you confirm."
      footer={footer}
    >
      {job ? (
        <div className="flex flex-col gap-3" role="status">
          {job.status === "ready" ? (
            <p className="flex items-center gap-2 font-medium text-success">
              <CircleCheckIcon aria-hidden className="size-4" />
              Transcript ready for {meeting?.title}. Check the conversation for the draft minutes.
            </p>
          ) : job.status === "failed" ? (
            <p className="text-destructive">{job.failureReason ?? "The transcription failed. Try uploading the recording again."}</p>
          ) : (
            <>
              <p>{job.status === "queued" ? "Waiting to start" : "Transcribing the recording"}. This usually takes under a minute.</p>
              <Progress value={job.status === "queued" ? 15 : 60} aria-label="Transcription progress" />
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <Field data-invalid={!!meetingError || undefined}>
            <FieldLabel htmlFor="ai-meeting">Meeting</FieldLabel>
            {loadError ? (
              <p className="text-sm text-destructive">We couldn&apos;t load your meetings. Close this and try again.</p>
            ) : !meetings ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner aria-hidden /> Loading meetings
              </p>
            ) : (
              <Select value={meetingId} onValueChange={(v) => void chooseMeeting(String(v))}>
                <SelectTrigger id="ai-meeting" aria-invalid={!!meetingError || undefined}>
                  <SelectValue placeholder="Choose a meeting">{meeting ? `${meeting.committeeName}: ${meeting.title}` : null}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {meetings.map((m) => (
                    <SelectItem key={m.meetingId} value={m.meetingId} disabled={!m.canTranscribe}>
                      {m.committeeName}: {m.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <FieldDescription>Meetings of your committees in the last 14 days, or happening now.</FieldDescription>
            {meetingError ? <FieldError>{meetingError}</FieldError> : null}
            {meeting ? (
              <p className="text-sm text-muted-foreground">
                <DateText value={meeting.startsAt} format="datetime" timeZone={timeZone} />
                {meeting.blockedReason ? ` ${meeting.blockedReason}` : ""}
              </p>
            ) : null}
          </Field>

          {meeting && meeting.canTranscribe ? (
            consent ? (
              <p className="flex items-center gap-2 text-sm">
                <CircleCheckIcon aria-hidden className="size-4 text-success" />
                Consent recorded by {consent.recordedBy.name} on <DateText value={consent.recordedAt} format="date" timeZone={timeZone} />
              </p>
            ) : (
              <div className="flex flex-col gap-3 rounded-card border p-4">
                <Field orientation="horizontal" data-invalid={!!consentError || undefined}>
                  <Checkbox
                    id="ai-consent"
                    checked={agreed}
                    onCheckedChange={(v) => {
                      setAgreed(Boolean(v));
                      setConsentError(null);
                    }}
                    aria-invalid={!!consentError || undefined}
                  />
                  <FieldContent>
                    <FieldLabel htmlFor="ai-consent">
                      Everyone in this meeting agreed to be recorded and transcribed by Connect AI
                    </FieldLabel>
                    <FieldDescription>The recording is used only to draft minutes for this committee.</FieldDescription>
                    {consentError ? <FieldError>{consentError}</FieldError> : null}
                  </FieldContent>
                </Field>
                <Button variant="secondary" className="self-start" disabled={busy} aria-busy={busy} onClick={() => void recordConsent()}>
                  {busy ? <Spinner aria-hidden /> : null}
                  Record consent
                </Button>
              </div>
            )
          ) : null}

          {consent ? (
            <div className="flex flex-col gap-3">
              <ToggleGroup
                variant="outline"
                value={[mode]}
                onValueChange={(v: string[]) => v[0] && setMode(v[0] as "upload" | "record")}
                aria-label="Recording source"
              >
                <ToggleGroupItem value="upload">Upload a recording</ToggleGroupItem>
                <ToggleGroupItem value="record">Record now</ToggleGroupItem>
              </ToggleGroup>
              {mode === "upload" ? (
                <FileDropzone
                  accept={AUDIO}
                  maxSizeBytes={200 * 1024 * 1024}
                  maxFiles={1}
                  value={files}
                  onChange={(f) => {
                    setFiles(f);
                    setFileError(null);
                  }}
                  uploader={makeUploader(campId, "meeting_audio")}
                  label="Meeting recording"
                  description="MP3, M4A, WAV or WebM, up to 200 MB."
                  invalid={!!fileError}
                  messages={{ type: () => "Use an MP3, M4A, WAV or WebM file.", size: () => "Recordings can be up to 200 MB." }}
                />
              ) : recordedId ? (
                <p className="flex items-center gap-2 text-sm">
                  <CircleCheckIcon aria-hidden className="size-4 text-success" /> Recording uploaded.
                </p>
              ) : (
                <VoiceRecorder
                  maxSeconds={120 * 60}
                  onSend={async (blob) => {
                    const file = new File([blob], "meeting.webm", { type: "audio/webm" });
                    try {
                      const r = await makeUploader(campId, "meeting_audio")(file, () => undefined);
                      setRecordedId(r.uploadId);
                      setFileError(null);
                    } catch (e) {
                      setFileError(e instanceof Error ? e.message : "The recording didn't upload. Try again.");
                    }
                  }}
                />
              )}
              {fileError ? <p className="text-sm text-destructive">{fileError}</p> : null}
            </div>
          ) : null}
        </div>
      )}
    </ResponsiveDialog>
  );
}
