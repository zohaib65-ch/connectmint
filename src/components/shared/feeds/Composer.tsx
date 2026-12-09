"use client";

import { useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { FileIcon, MicIcon, PaperclipIcon, SendIcon, XIcon } from "lucide-react";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmojiPicker } from "./EmojiPicker";
import { MentionPicker } from "./MentionPicker";
import type { FeedPerson } from "./types";
import { VoiceRecorder } from "./VoiceRecorder";

export type ComposerProps = {
  onSend: (text: string, attachments: File[]) => Promise<void>;
  placeholder?: string;
  label?: string;
  allowAttachments?: boolean;
  /** File types for the picker, e.g. "image/*,application/pdf". */
  accept?: string;
  allowVoice?: boolean;
  mentions?: FeedPerson[];
  /** Character limit; shows a counter near the limit and blocks sending over it. */
  maxLength?: number;
  /** Shown above the text box: reply or edit chip. */
  context?: ReactNode;
  /** Extra buttons in the tool row (stickers, poll, schedule…). */
  tools?: ReactNode;
  /** Starting text (edit mode); remount with a new `key` to reset. */
  initialText?: string;
  submitLabel?: string;
  /** Longest voice note in seconds. */
  voiceMaxSeconds?: number;
  /** Shown under the tools when attachments are unavailable (for example offline). */
  note?: string;
  /** Why the user can't send right now (offline, muted). Disables the composer. */
  disabledReason?: string;
};

export function Composer({
  onSend,
  placeholder = "Write a message",
  label = "Message",
  allowAttachments,
  accept,
  allowVoice,
  mentions,
  disabledReason,
  maxLength,
  context,
  tools,
  initialText = "",
  submitLabel = "Send",
  voiceMaxSeconds,
  note,
}: ComposerProps) {
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [recording, setRecording] = useState(false);
  const reasonId = useId();
  const disabled = Boolean(disabledReason);
  const over = maxLength !== undefined && text.length > maxLength;
  const counterId = useId();
  const canSend = !disabled && !pending && !over && (text.trim().length > 0 || files.length > 0);

  async function send(body: string, attachments: File[]) {
    setPending(true);
    try {
      await onSend(body, attachments);
      return true;
    } catch (error) {
      // Callers throw Error("handled") after showing their own message.
      if (!(error instanceof Error && error.message === "handled"))
        toast.add({ title: "Message not sent", description: "Check your connection and try again.", type: "error" });
      return false;
    } finally {
      setPending(false);
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    if (await send(text.trim(), files)) {
      setText("");
      setFiles([]);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  function pickFiles() {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.multiple = true;
    if (accept) picker.accept = accept;
    picker.addEventListener("change", () => {
      const chosen = Array.from(picker.files ?? []);
      if (chosen.length) setFiles((current) => [...current, ...chosen]);
    });
    picker.click();
  }

  const insert = (value: string) => setText((current) => (current && !current.endsWith(" ") ? `${current} ${value}` : current + value));

  if (recording) {
    return (
      <VoiceRecorder
        maxSeconds={voiceMaxSeconds}
        onCancel={() => setRecording(false)}
        onSend={async (blob) => {
          const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
          if (await send("", [file])) setRecording(false);
        }}
      />
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2 border-t border-border bg-card p-3">
      {context}
      {files.length > 0 ? (
        <AttachmentGroup aria-label="Attachments to send">
          {files.map((file, index) => (
            <Attachment key={`${file.name}-${index}`} size="sm">
              <AttachmentMedia>
                <FileIcon aria-hidden />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{file.name}</AttachmentTitle>
              </AttachmentContent>
              <AttachmentActions>
                <AttachmentAction aria-label={`Remove ${file.name}`} onClick={() => setFiles((all) => all.filter((_, i) => i !== index))}>
                  <XIcon aria-hidden />
                </AttachmentAction>
              </AttachmentActions>
            </Attachment>
          ))}
        </AttachmentGroup>
      ) : null}
      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={[disabledReason ? reasonId : "", maxLength ? counterId : ""].filter(Boolean).join(" ") || undefined}
        aria-invalid={over || undefined}
        disabled={disabled}
        rows={2}
        className="max-h-40 min-h-11 resize-none rounded-control text-base md:text-sm"
      />
      {maxLength !== undefined && text.length > maxLength * 0.9 ? (
        <p id={counterId} className={over ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"} aria-live="polite">
          {over ? `Messages can be up to ${maxLength.toLocaleString("en")} characters.` : `${text.length.toLocaleString("en")} of ${maxLength.toLocaleString("en")} characters`}
        </p>
      ) : null}
      <div className="flex items-center gap-1">
        {allowAttachments ? (
          <IconButton label="Attach files" onClick={pickFiles} disabled={disabled}>
            <PaperclipIcon aria-hidden />
          </IconButton>
        ) : null}
        <EmojiPicker onPick={insert} disabled={disabled} />
        {mentions && mentions.length > 0 ? (
          <MentionPicker people={mentions} onPick={(person) => insert(`@${person.name} `)} disabled={disabled} />
        ) : null}
        {allowVoice ? (
          <IconButton label="Record a voice note" onClick={() => setRecording(true)} disabled={disabled}>
            <MicIcon aria-hidden />
          </IconButton>
        ) : null}
        {tools}
        <Button type="submit" className="ms-auto h-11 px-4" disabled={!canSend} aria-busy={pending}>
          {pending ? <Spinner aria-hidden /> : <SendIcon aria-hidden />}
          {submitLabel}
        </Button>
      </div>
      {note ? <p className="text-[13px] text-muted-foreground">{note}</p> : null}
      {disabledReason ? (
        <p id={reasonId} className="text-[13px] text-muted-foreground">
          {disabledReason}
        </p>
      ) : null}
    </form>
  );
}

export function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={label} onClick={onClick} disabled={disabled} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
